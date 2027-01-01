import { Context } from 'hono';
import path from 'node:path';
import { readVaultEnvMap } from './envVault';
import { readInstalledSkill } from './skills';

interface LapiHealthResponse {
  status?: string;
  protocol?: string;
  agent?: string;
  uptime?: string | number;
  [key: string]: unknown;
}

const DEFAULT_LAPI_URL = process.env.LIATE_RUNTIME_URL || 'http://127.0.0.1:7071';

export function getLiateRuntimeUrl(overrideUrl?: string): string {
  const trimmed = overrideUrl?.trim();
  if (trimmed && (trimmed.startsWith('http://') || trimmed.startsWith('https://'))) {
    return trimmed.replace(/\/+$/, '');
  }
  return (process.env.LIATE_RUNTIME_URL || DEFAULT_LAPI_URL).replace(/\/+$/, '');
}

async function probeHealth(runtimeUrl: string, timeoutMs: number): Promise<{
  res: Response;
  kind: 'liate-cpp' | 'lapi-v1';
} | null> {
  // 1. Native liate.cpp runtime (/health)
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${runtimeUrl}/health`, {
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));
    if (res.ok) return { res, kind: 'liate-cpp' };
  } catch {
    // Try legacy LAPI/v1 path next
  }

  // 2. Legacy LAPI/v1 server (/lapi/v1/health)
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${runtimeUrl}/lapi/v1/health`, {
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));
    if (res.ok) return { res, kind: 'lapi-v1' };
  } catch {
    // Unreachable
  }

  return null;
}

export async function checkLapiHealth(overrideUrl?: string): Promise<{
  connected: boolean;
  runtimeUrl: string;
  latencyMs?: number;
  isEmbedded?: boolean;
  data?: LapiHealthResponse;
}> {
  const runtimeUrl = getLiateRuntimeUrl(overrideUrl);
  const start = performance.now();

  const probe = await probeHealth(runtimeUrl, 1500);
  const latencyMs = Math.round(performance.now() - start);

  if (probe) {
    const data = (await probe.res.json().catch(() => ({}))) as LapiHealthResponse;
    return { connected: true, runtimeUrl, latencyMs: Math.max(1, latencyMs), isEmbedded: false, data };
  }

  return {
    connected: false,
    runtimeUrl,
    latencyMs: Math.max(1, latencyMs),
    isEmbedded: false,
  };
}

export async function proxyToLapi(c: Context, targetPath: string): Promise<Response> {
  const runtimeUrl = getLiateRuntimeUrl(c.req.header('x-liate-runtime-url'));
  const incomingUrl = new URL(c.req.url);
  const method = c.req.method;
  let rawBody = ['GET', 'HEAD'].includes(method) ? undefined : await c.req.raw.arrayBuffer();

  // Helper: inject attached .liate/skills/*.md into prompt using agent.cpp format
  let requestedEndpoint = '';
  let wantsStream = targetPath === '/stream' || targetPath === '/v1/agent/stream';
  let parsedBody: Record<string, unknown> | null = null;
  if (
    (targetPath === '/lapi/v1/run' ||
      targetPath === '/run' ||
      targetPath === '/stream' ||
      targetPath === '/v1/agent/run' ||
      targetPath === '/v1/agent/stream' ||
      targetPath === '/v1/agent/chat') &&
    rawBody
  ) {
    try {
      parsedBody = JSON.parse(new TextDecoder().decode(rawBody)) as Record<string, unknown>;
      if (parsedBody.method === 'STREAM') wantsStream = true;
      if (typeof parsedBody.endpoint === 'string') requestedEndpoint = parsedBody.endpoint.trim();

      if (Array.isArray(parsedBody.skills) && parsedBody.skills.length > 0) {
        const skillBlocks: string[] = [];
        for (const rawSkill of parsedBody.skills) {
          if (typeof rawSkill !== 'string' || !rawSkill.trim()) continue;
          const skillId = path.basename(rawSkill.trim());
          const loaded = readInstalledSkill(skillId);
          if (loaded.ok && loaded.content) {
            skillBlocks.push(`[Skill: ${rawSkill.trim()}]\n${loaded.content}`);
          }
        }
        if (skillBlocks.length > 0) {
          const basePrompt =
            typeof parsedBody.prompt === 'string'
              ? parsedBody.prompt
              : typeof parsedBody.input === 'string'
              ? parsedBody.input
              : '';
          parsedBody.prompt = `${skillBlocks.join('\n\n')}\n\n---\n\nUser Request:\n${basePrompt}`;
        }
        delete parsedBody.skills;
        const encoded = new TextEncoder().encode(JSON.stringify(parsedBody));
        rawBody = encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength);
      }
    } catch {
      // Keep original body
    }
  }

  // 0. Full production/remote URL pasted directly in endpoint bar (e.g. https://agent.openliate.tech/run)
  if (/^https?:\/\//i.test(requestedEndpoint)) {
    try {
      const url = new URL(requestedEndpoint);
      incomingUrl.searchParams.forEach((val, key) => {
        url.searchParams.set(key, val);
      });

      const headers = new Headers();
      for (const [key, val] of c.req.raw.headers.entries()) {
        const lower = key.toLowerCase();
        if (lower !== 'host' && lower !== 'content-length' && lower !== 'x-liate-runtime-url') {
          headers.set(key, val);
        }
      }

      const response = await fetch(url.toString(), {
        method,
        headers,
        body: rawBody,
      });

      const responseHeaders = new Headers();
      response.headers.forEach((val, key) => {
        const lower = key.toLowerCase();
        if (lower !== 'content-encoding' && lower !== 'content-length') {
          responseHeaders.set(key, val);
        }
      });

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    } catch (err) {
      return c.json(
        {
          ok: false,
          error: 'Remote Endpoint Error',
          message: err instanceof Error ? err.message : String(err),
        },
        502
      );
    }
  }

  // 1. Check active runtime (native liate.cpp /health first, legacy /lapi/v1/health fallback)
  const probe = await probeHealth(runtimeUrl, 1200);
  if (probe) {
    let resolvedPath = targetPath;
    if (probe.kind === 'liate-cpp') {
      if (targetPath === '/lapi/v1/run' || targetPath === '/run' || targetPath === '/stream') {
        if (
          requestedEndpoint.startsWith('/agents/') ||
          requestedEndpoint === '/run' ||
          requestedEndpoint === '/stream' ||
          requestedEndpoint === '/a2a' ||
          requestedEndpoint === '/resume'
        ) {
          resolvedPath =
            wantsStream && requestedEndpoint.endsWith('/run')
              ? `${requestedEndpoint.slice(0, -4)}/stream`
              : requestedEndpoint;
        } else {
          resolvedPath = wantsStream ? '/stream' : '/run';
        }
      } else if (targetPath === '/lapi/v1/skills') {
        resolvedPath = '/agents';
      } else if (targetPath === '/lapi/v1/spec') {
        resolvedPath = '/.well-known/agent-card.json';
      } else if (targetPath.startsWith('/lapi/v1/')) {
        resolvedPath = targetPath.slice('/lapi/v1'.length) || '/';
      }
    }

    const isLoopbackRuntime = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(runtimeUrl);
    if (
      isLoopbackRuntime &&
      (targetPath === '/lapi/v1/run' ||
        targetPath === '/run' ||
        targetPath === '/stream' ||
        targetPath === '/v1/agent/run' ||
        targetPath === '/v1/agent/stream' ||
        targetPath === '/v1/agent/chat') &&
      rawBody
    ) {
      try {
        const bodyObj = JSON.parse(new TextDecoder().decode(rawBody)) as Record<string, unknown>;
        const vaultKeys = readVaultEnvMap();
        const existingKeys =
          bodyObj.keys && typeof bodyObj.keys === 'object' && !Array.isArray(bodyObj.keys)
            ? (bodyObj.keys as Record<string, unknown>)
            : {};
        if (Object.keys(vaultKeys).length > 0) {
          bodyObj.keys = { ...vaultKeys, ...existingKeys };
          const encoded = new TextEncoder().encode(JSON.stringify(bodyObj));
          rawBody = encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength);
        }
      } catch {
        // Keep original body
      }
    }

    const url = new URL(resolvedPath, runtimeUrl);
    incomingUrl.searchParams.forEach((val, key) => {
      url.searchParams.set(key, val);
    });

    const headers = new Headers();
    for (const [key, val] of c.req.raw.headers.entries()) {
      const lower = key.toLowerCase();
      if (lower !== 'host' && lower !== 'content-length' && lower !== 'x-liate-runtime-url') {
        headers.set(key, val);
      }
    }

    const response = await fetch(url.toString(), {
      method,
      headers,
      body: rawBody,
    });

    const responseHeaders = new Headers();
    response.headers.forEach((val, key) => {
      responseHeaders.set(key, val);
    });

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  }

  // 2. External runtime not reachable (old @openliate/liate package removed)
  return c.json(
    {
      error: 'Liate Runtime Offline',
      message: `Could not reach Liate runtime at ${runtimeUrl}. Start your Liate server or set LIATE_RUNTIME_URL.`,
    },
    503
  );
}

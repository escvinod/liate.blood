// server/a2a.ts
// Strict A2A v1.0 discovery & SendMessage proxy (zero CORS issues, transport-layer auth)

import { randomUUID } from 'node:crypto';

export interface A2AInterface {
  url: string;
  protocolBinding: string;
  protocolVersion: string;
}

export interface A2ASkill {
  id: string;
  name: string;
  description?: string;
  tags?: string[];
}

export interface A2AAgentCard {
  name: string;
  description: string;
  version: string;
  cardUrl: string;
  originUrl: string;
  endpointUrl: string;
  protocolBinding: 'JSONRPC' | 'HTTP+JSON' | string;
  protocolVersion: string;
  supportedInterfaces: A2AInterface[];
  capabilities: {
    streaming: boolean;
    pushNotifications: boolean;
    extendedAgentCard: boolean;
  };
  defaultInputModes: string[];
  defaultOutputModes: string[];
  skills: A2ASkill[];
  securitySchemes: Record<string, unknown>;
  securityRequirements: unknown[];
  requiredEnvKeys: string[];
}

function normalizeOrigin(rawUrl: string): { origin: string; cardUrl: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) throw new Error('Enter an A2A agent URL.');
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  const parsed = new URL(withScheme);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs are supported.');
  }
  const origin = `${parsed.protocol}//${parsed.host}`;
  if (parsed.pathname.endsWith('.json')) {
    return { origin, cardUrl: parsed.toString() };
  }
  return { origin, cardUrl: `${origin}/.well-known/agent-card.json` };
}

function envKeyNameFromScheme(schemeName: string): string {
  const clean = schemeName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean ? `${clean}_TOKEN` : 'A2A_API_KEY';
}

function extractRequiredEnvKeys(securitySchemes: Record<string, unknown>): string[] {
  const keys = new Set<string>();
  for (const [name, raw] of Object.entries(securitySchemes)) {
    const scheme = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    if ('apiKeySecurityScheme' in scheme || scheme.type === 'apiKey') {
      const api = (scheme.apiKeySecurityScheme as Record<string, unknown>) || scheme;
      const hdr = typeof api.name === 'string' ? api.name : name;
      keys.add(hdr.toUpperCase().replace(/[^A-Z0-9]+/g, '_'));
    } else if ('httpAuthSecurityScheme' in scheme || 'oauth2SecurityScheme' in scheme || scheme.type === 'http') {
      keys.add(envKeyNameFromScheme(name));
    } else {
      keys.add(envKeyNameFromScheme(name));
    }
  }
  return Array.from(keys);
}

export async function discoverA2AAgent(
  rawUrl: string
): Promise<{ ok: true; card: A2AAgentCard } | { ok: false; error: string }> {
  try {
    const { origin, cardUrl } = normalizeOrigin(rawUrl);
    const res = await fetch(cardUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      return {
        ok: false,
        error: `No A2A v1.0 Agent Card at ${cardUrl} (HTTP ${res.status}).`,
      };
    }
    const raw = (await res.json()) as Record<string, unknown>;
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: 'Agent Card response is not a JSON object.' };
    }

    const rawIfaces = Array.isArray(raw.supportedInterfaces)
      ? (raw.supportedInterfaces as Array<Record<string, unknown>>)
      : [];
    const supportedInterfaces: A2AInterface[] = rawIfaces
      .filter((i) => i && typeof i.url === 'string')
      .map((i) => ({
        url: String(i.url),
        protocolBinding: String(i.protocolBinding || 'JSONRPC'),
        protocolVersion: String(i.protocolVersion || '1.0'),
      }));

    // Prefer A2A v1.0 JSONRPC binding, then HTTP+JSON
    const preferred =
      supportedInterfaces.find((i) => i.protocolBinding === 'JSONRPC') ||
      supportedInterfaces.find((i) => i.protocolBinding === 'HTTP+JSON') ||
      supportedInterfaces[0];

    const fallbackEndpoint = typeof raw.url === 'string' && raw.url ? raw.url : `${origin}/a2a`;
    const endpointUrl = preferred?.url || fallbackEndpoint;
    const protocolBinding = preferred?.protocolBinding || 'JSONRPC';
    const protocolVersion = preferred?.protocolVersion || String(raw.protocolVersion || '1.0');

    const rawCaps =
      raw.capabilities && typeof raw.capabilities === 'object'
        ? (raw.capabilities as Record<string, unknown>)
        : {};
    const rawSkills = Array.isArray(raw.skills) ? (raw.skills as Array<Record<string, unknown>>) : [];
    const skills: A2ASkill[] = rawSkills
      .filter((s) => s && (typeof s.id === 'string' || typeof s.name === 'string'))
      .map((s) => ({
        id: String(s.id || s.name),
        name: String(s.name || s.id),
        description: typeof s.description === 'string' ? s.description : undefined,
        tags: Array.isArray(s.tags) ? s.tags.map(String) : undefined,
      }));

    const securitySchemes =
      raw.securitySchemes && typeof raw.securitySchemes === 'object'
        ? (raw.securitySchemes as Record<string, unknown>)
        : {};
    const securityRequirements = Array.isArray(raw.securityRequirements)
      ? raw.securityRequirements
      : [];

    return {
      ok: true,
      card: {
        name: String(raw.name || new URL(origin).hostname),
        description: typeof raw.description === 'string' ? raw.description : 'External A2A v1.0 agent',
        version: String(raw.version || '1.0.0'),
        cardUrl,
        originUrl: origin,
        endpointUrl,
        protocolBinding,
        protocolVersion,
        supportedInterfaces,
        capabilities: {
          streaming: Boolean(rawCaps.streaming),
          pushNotifications: Boolean(rawCaps.pushNotifications),
          extendedAgentCard: Boolean(rawCaps.extendedAgentCard ?? rawCaps.supportsAuthenticatedExtendedCard),
        },
        defaultInputModes: Array.isArray(raw.defaultInputModes)
          ? raw.defaultInputModes.map(String)
          : ['text/plain'],
        defaultOutputModes: Array.isArray(raw.defaultOutputModes)
          ? raw.defaultOutputModes.map(String)
          : ['text/plain'],
        skills,
        securitySchemes,
        securityRequirements,
        requiredEnvKeys: extractRequiredEnvKeys(securitySchemes),
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function extractPartsText(parts: unknown): string {
  if (!Array.isArray(parts)) return '';
  const chunks: string[] = [];
  for (const p of parts) {
    if (!p || typeof p !== 'object') continue;
    const obj = p as Record<string, unknown>;
    if (typeof obj.text === 'string' && obj.text.trim()) {
      chunks.push(obj.text);
    } else if (obj.data !== undefined) {
      chunks.push(JSON.stringify(obj.data, null, 2));
    }
  }
  return chunks.join('\n\n');
}

function parseA2AResponse(payload: Record<string, unknown>): {
  text: string;
  state: string;
  taskId?: string;
  contextId?: string;
} {
  const result =
    payload.result && typeof payload.result === 'object'
      ? (payload.result as Record<string, unknown>)
      : payload;

  // Direct Message response
  if (result.message && typeof result.message === 'object') {
    const msg = result.message as Record<string, unknown>;
    return {
      text: extractPartsText(msg.parts),
      state: 'TASK_STATE_COMPLETED',
      contextId: typeof msg.contextId === 'string' ? msg.contextId : undefined,
    };
  }

  // Task response (A2A v1.0 SendMessageResponse.task)
  const task =
    result.task && typeof result.task === 'object'
      ? (result.task as Record<string, unknown>)
      : result;
  const status =
    task.status && typeof task.status === 'object'
      ? (task.status as Record<string, unknown>)
      : {};
  const state = typeof status.state === 'string' ? status.state : 'TASK_STATE_UNKNOWN';
  const taskId = typeof task.id === 'string' ? task.id : undefined;
  const contextId = typeof task.contextId === 'string' ? task.contextId : undefined;

  // 1) Prefer completed artifact parts (eve A2A v1.0 puts replies in task.artifacts)
  if (Array.isArray(task.artifacts) && task.artifacts.length > 0) {
    const artTexts = task.artifacts
      .map((a) => (a && typeof a === 'object' ? extractPartsText((a as Record<string, unknown>).parts) : ''))
      .filter(Boolean);
    if (artTexts.length > 0) {
      return { text: artTexts.join('\n\n'), state, taskId, contextId };
    }
  }

  // 2) Fallback: last ROLE_AGENT message in task.history (liate.cpp A2A v1.0)
  if (Array.isArray(task.history)) {
    for (let i = task.history.length - 1; i >= 0; i--) {
      const m = task.history[i] as Record<string, unknown>;
      if (m?.role === 'ROLE_AGENT') {
        const txt = extractPartsText(m.parts);
        if (txt) return { text: txt, state, taskId, contextId };
      }
    }
  }

  // 3) Fallback: status.message (e.g. INPUT_REQUIRED / AUTH_REQUIRED / FAILED)
  if (status.message && typeof status.message === 'object') {
    const txt = extractPartsText((status.message as Record<string, unknown>).parts);
    if (txt) return { text: txt, state, taskId, contextId };
  }

  return { text: '', state, taskId, contextId };
}

export async function sendA2AMessage(params: {
  endpointUrl: string;
  protocolBinding?: string;
  text: string;
  contextId?: string;
  taskId?: string;
  headers?: Record<string, string>;
}): Promise<{
  ok: boolean;
  output: string;
  state?: string;
  taskId?: string;
  contextId?: string;
  latencyMs: number;
  raw?: unknown;
  error?: string;
}> {
  const startedAt = Date.now();
  try {
    const binding = (params.protocolBinding || 'JSONRPC').toUpperCase();
    const message: Record<string, unknown> = {
      messageId: randomUUID(),
      role: 'ROLE_USER',
      parts: [{ text: params.text, mediaType: 'text/plain' }],
    };
    if (params.contextId) message.contextId = params.contextId;
    if (params.taskId) message.taskId = params.taskId;

    const isRest = binding === 'HTTP+JSON' || params.endpointUrl.endsWith('/v1/message:send');
    const body = isRest
      ? { message }
      : {
          jsonrpc: '2.0',
          id: randomUUID(),
          method: 'SendMessage',
          params: { message },
        };

    const reqHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'A2A-Version': '1.0',
      ...(params.headers || {}),
    };

    const res = await fetch(params.endpointUrl, {
      method: 'POST',
      headers: reqHeaders,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });

    const latencyMs = Date.now() - startedAt;
    const rawText = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return {
        ok: false,
        output: '',
        latencyMs,
        error: `Non-JSON response (HTTP ${res.status}): ${rawText.slice(0, 300)}`,
      };
    }

    if (!res.ok) {
      const errObj = parsed.error as Record<string, unknown> | undefined;
      return {
        ok: false,
        output: '',
        latencyMs,
        raw: parsed,
        error:
          (typeof errObj?.message === 'string' ? errObj.message : '') ||
          `A2A HTTP ${res.status}`,
      };
    }

    if (parsed.error && typeof parsed.error === 'object') {
      const errObj = parsed.error as Record<string, unknown>;
      return {
        ok: false,
        output: '',
        latencyMs,
        raw: parsed,
        error: String(errObj.message || 'A2A JSON-RPC error'),
      };
    }

    const out = parseA2AResponse(parsed);
    return {
      ok: true,
      output: out.text || (out.state ? `Status: ${out.state}` : JSON.stringify(parsed, null, 2)),
      state: out.state,
      taskId: out.taskId,
      contextId: out.contextId,
      latencyMs,
      raw: parsed,
    };
  } catch (err) {
    return {
      ok: false,
      output: '',
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

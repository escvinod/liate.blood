// server/mcp.ts
// Real MCP Server Manager & Tool Discovery (HTTP, SSE, stdio via uvx/npx)
// Backed by liate.cpp/.liate/mcp.json (+ read-merge from ~/.liate/liate_mcp.json)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

export const LIATE_ROOT = process.env.LIATE_ROOT
  ? path.resolve(process.env.LIATE_ROOT)
  : path.resolve(import.meta.dirname, '../..');

export const WORKSPACE_MCP_PATH = path.join(LIATE_ROOT, '.liate', 'mcp.json');
export const GLOBAL_MCP_PATH = path.join(os.homedir(), '.liate', 'liate_mcp.json');
const LIATE_ENV_PATH = path.join(LIATE_ROOT, '.env');

export type McpTransport = 'http' | 'sse' | 'stdio';

export interface WorkspaceMcpServer {
  name: string;
  transport: McpTransport;
  url?: string;
  command?: string;
  args?: string[];
  headerKeys?: string[];
  envKeys?: string[];
  source: 'workspace' | 'global' | 'inline';
}

interface StoredMcpServer extends WorkspaceMcpServer {
  headers?: Record<string, string>;
  env?: Record<string, string>;
}

export interface DiscoveredMcpTool {
  name: string;
  description: string;
}

export interface McpDiscoverResult {
  ok: boolean;
  server: string;
  transport: McpTransport;
  tools: DiscoveredMcpTool[];
  error?: string;
}

const mcpToolsCache = new Map<string, { ts: number; result: McpDiscoverResult }>();
const MCP_CACHE_TTL_MS = 5 * 60_000;

function loadLiateDotEnv(): Record<string, string> {
  if (!existsSync(LIATE_ENV_PATH)) return {};
  const result: Record<string, string> = {};
  const lines = readFileSync(LIATE_ENV_PATH, 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && val) result[key] = val;
  }
  return result;
}

function expandEnvPlaceholders(value: string, env: Record<string, string>): string {
  return value.replace(/\$\{?([A-Z0-9_]+)\}?/gi, (match, key: string) => {
    return env[key] ?? process.env[key] ?? match;
  });
}

function parseMcpFile(filePath: string, source: 'workspace' | 'global'): StoredMcpServer[] {
  if (!existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf-8'));
    const mapObj =
      parsed && typeof parsed === 'object' && parsed.mcpServers && typeof parsed.mcpServers === 'object'
        ? parsed.mcpServers
        : parsed;
    if (!mapObj || typeof mapObj !== 'object') return [];

    const out: StoredMcpServer[] = [];
    for (const [name, rawCfg] of Object.entries(mapObj as Record<string, unknown>)) {
      if (name.startsWith('$') || !rawCfg || typeof rawCfg !== 'object') continue;
      const cfg = rawCfg as Record<string, unknown>;
      const url = typeof cfg.url === 'string' && cfg.url.trim() ? cfg.url.trim() : undefined;
      const command =
        typeof cfg.command === 'string' && cfg.command.trim() ? cfg.command.trim() : undefined;
      const args = Array.isArray(cfg.args)
        ? cfg.args.filter((a): a is string => typeof a === 'string')
        : undefined;
      const headers =
        cfg.headers && typeof cfg.headers === 'object' && !Array.isArray(cfg.headers)
          ? Object.fromEntries(
              Object.entries(cfg.headers as Record<string, unknown>).map(([k, v]) => [k, String(v)])
            )
          : undefined;
      const env =
        cfg.env && typeof cfg.env === 'object' && !Array.isArray(cfg.env)
          ? Object.fromEntries(
              Object.entries(cfg.env as Record<string, unknown>).map(([k, v]) => [k, String(v)])
            )
          : undefined;

      const transport: McpTransport =
        cfg.transport === 'stdio' || (!url && Boolean(command))
          ? 'stdio'
          : cfg.transport === 'sse' || (url && /\/sse(\?|$)/i.test(url))
          ? 'sse'
          : 'http';

      out.push({
        name,
        transport,
        url,
        command,
        args,
        headers,
        env,
        headerKeys: headers ? Object.keys(headers) : undefined,
        envKeys: env ? Object.keys(env) : undefined,
        source,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function toPublicServer(srv: StoredMcpServer): WorkspaceMcpServer {
  return {
    name: srv.name,
    transport: srv.transport,
    url: srv.url,
    command: srv.command,
    args: srv.args,
    headerKeys: srv.headerKeys,
    envKeys: srv.envKeys,
    source: srv.source,
  };
}

function listStoredMcpServers(): StoredMcpServer[] {
  const workspace = parseMcpFile(WORKSPACE_MCP_PATH, 'workspace');
  const global = parseMcpFile(GLOBAL_MCP_PATH, 'global');
  const seen = new Set(workspace.map((s) => s.name));
  return [...workspace, ...global.filter((g) => !seen.has(g.name))];
}

export function listWorkspaceMcpServers(): WorkspaceMcpServer[] {
  return listStoredMcpServers().map(toPublicServer);
}

export function saveWorkspaceMcpServer(input: {
  name: string;
  transport?: McpTransport;
  url?: string;
  command?: string;
  args?: string[];
  headers?: Record<string, string>;
  env?: Record<string, string>;
}): WorkspaceMcpServer[] {
  const dir = path.dirname(WORKSPACE_MCP_PATH);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  let root: { mcpServers: Record<string, unknown> } = { mcpServers: {} };
  if (existsSync(WORKSPACE_MCP_PATH)) {
    try {
      const parsed = JSON.parse(readFileSync(WORKSPACE_MCP_PATH, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        root =
          parsed.mcpServers && typeof parsed.mcpServers === 'object'
            ? parsed
            : { mcpServers: parsed };
      }
    } catch {
      root = { mcpServers: {} };
    }
  }

  const cleanName = input.name.trim();
  const urlVal = (input.url || '').trim();
  const cmdVal = (input.command || '').trim();
  const isStdio = input.transport === 'stdio' || (!urlVal && Boolean(cmdVal));
  const resolvedTransport: McpTransport = isStdio
    ? 'stdio'
    : input.transport === 'sse' || /\/sse(\?|$)/i.test(urlVal)
    ? 'sse'
    : 'http';

  const cleanHeaders =
    input.headers && Object.keys(input.headers).length > 0 ? input.headers : undefined;
  const cleanEnv = input.env && Object.keys(input.env).length > 0 ? input.env : undefined;

  root.mcpServers[cleanName] = isStdio
    ? {
        transport: 'stdio',
        command: cmdVal,
        ...(input.args?.length ? { args: input.args } : {}),
        ...(cleanEnv ? { env: cleanEnv } : {}),
      }
    : {
        transport: resolvedTransport,
        url: urlVal,
        ...(cleanHeaders ? { headers: cleanHeaders } : {}),
      };

  writeFileSync(WORKSPACE_MCP_PATH, JSON.stringify(root, null, 2), 'utf-8');
  mcpToolsCache.delete(cleanName);
  return listWorkspaceMcpServers();
}

export function deleteWorkspaceMcpServer(name: string): WorkspaceMcpServer[] {
  if (!existsSync(WORKSPACE_MCP_PATH)) return listWorkspaceMcpServers();
  try {
    const parsed = JSON.parse(readFileSync(WORKSPACE_MCP_PATH, 'utf-8'));
    const root =
      parsed && typeof parsed === 'object' && parsed.mcpServers && typeof parsed.mcpServers === 'object'
        ? parsed
        : { mcpServers: parsed && typeof parsed === 'object' ? parsed : {} };
    delete root.mcpServers[name];
    writeFileSync(WORKSPACE_MCP_PATH, JSON.stringify(root, null, 2), 'utf-8');
  } catch {
    // ignore invalid file
  }
  mcpToolsCache.delete(name);
  return listWorkspaceMcpServers();
}

function extractJsonRpcPayload(raw: string): Record<string, any> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  for (const line of trimmed.split(/\r?\n/)) {
    if (line.startsWith('data:')) {
      const payload = line.slice(5).trim();
      if (payload.startsWith('{')) {
        try {
          return JSON.parse(payload);
        } catch {
          // continue scanning
        }
      }
    }
  }
  return null;
}

function parseCommandArgs(command: string, args?: string[]): { cmd: string; resolvedArgs: string[] } {
  let cmd = command.trim();
  let resolvedArgs = Array.isArray(args) ? args.slice() : [];

  // Allow users to paste a full command string like "npx -y @pkg/server" or "uvx mcp-server-time"
  if (resolvedArgs.length === 0 && /\s/.test(cmd)) {
    const parts = cmd.match(/(?:[^\s"]+|"[^"]*")+/g)?.map((p) => p.replace(/^"|"$/g, '')) || [];
    if (parts.length > 0) {
      cmd = parts[0];
      resolvedArgs = parts.slice(1);
    }
  }

  // On Windows, npx/npm are .cmd shims and fail spawn ENOENT without .cmd extension
  if (process.platform === 'win32' && !/\.(exe|cmd|bat)$/i.test(cmd)) {
    if (cmd === 'npx' || cmd === 'npm' || cmd === 'pnpm' || cmd === 'yarn') {
      cmd = `${cmd}.cmd`;
    }
  }

  return { cmd, resolvedArgs };
}

function findUnresolvedEnvVars(value: string): string[] {
  const matches = value.match(/\$\{?([A-Z][A-Z0-9_]+)\}?/g);
  return matches ? Array.from(new Set(matches)) : [];
}

function mapTools(raw: unknown): DiscoveredMcpTool[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object' && typeof (t as any).name === 'string'))
    .map((t) => ({
      name: String(t.name),
      description: typeof t.description === 'string' ? t.description : '',
    }));
}

async function discoverStdioMcpTools(server: StoredMcpServer, timeoutMs = 20_000): Promise<McpDiscoverResult> {
  if (!server.command) {
    return { ok: false, server: server.name, transport: 'stdio', tools: [], error: 'Missing stdio command' };
  }

  const dotEnv = loadLiateDotEnv();
  const mergedEnv: Record<string, string> = {
    ...(process.env as Record<string, string>),
    ...dotEnv,
  };
  if (server.env) {
    for (const [k, v] of Object.entries(server.env)) {
      mergedEnv[k] = expandEnvPlaceholders(v, mergedEnv);
    }
  }

  const { cmd, resolvedArgs } = parseCommandArgs(server.command, server.args);
  const expandedArgs = resolvedArgs.map((a) => expandEnvPlaceholders(a, mergedEnv));

  return new Promise<McpDiscoverResult>((resolve) => {
    let settled = false;
    let buf = '';
    let stderrBuf = '';
    let initialized = false;

    const child = spawn(cmd, expandedArgs, {
      cwd: LIATE_ROOT,
      env: mergedEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      shell: process.platform === 'win32' && /\.cmd$/i.test(cmd),
    });

    const finish = (res: McpDiscoverResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.kill();
      } catch {
        // ignore
      }
      resolve(res);
    };

    const timer = setTimeout(() => {
      finish({
        ok: false,
        server: server.name,
        transport: 'stdio',
        tools: [],
        error: stderrBuf.trim().slice(0, 260) || `Timed out waiting for tools/list (${timeoutMs / 1000}s)`,
      });
    }, timeoutMs);

    const sendMsg = (obj: Record<string, unknown>) => {
      try {
        child.stdin?.write(JSON.stringify(obj) + '\n');
      } catch {
        // ignore write errors
      }
    };

    child.stdout?.on('data', (chunk) => {
      buf += chunk.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || '';
      for (const line of lines) {
        const msg = extractJsonRpcPayload(line);
        if (!msg) continue;
        if (msg.id === 1 && !initialized) {
          initialized = true;
          sendMsg({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
          sendMsg({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
        } else if (msg.id === 2) {
          finish({
            ok: true,
            server: server.name,
            transport: 'stdio',
            tools: mapTools(msg.result?.tools),
          });
          return;
        }
      }
    });

    child.stderr?.on('data', (chunk) => {
      stderrBuf += chunk.toString();
    });

    child.on('error', (err) => {
      finish({ ok: false, server: server.name, transport: 'stdio', tools: [], error: err.message });
    });

    child.on('close', (code) => {
      if (!settled) {
        finish({
          ok: false,
          server: server.name,
          transport: 'stdio',
          tools: [],
          error: stderrBuf.trim().slice(0, 260) || `Process exited with code ${code}`,
        });
      }
    });

    sendMsg({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'liate-studio', version: '0.2.0' },
      },
    });
  });
}

async function discoverHttpMcpTools(server: StoredMcpServer, timeoutMs = 10_000): Promise<McpDiscoverResult> {
  if (!server.url) {
    return { ok: false, server: server.name, transport: server.transport, tools: [], error: 'Missing server URL' };
  }

  const dotEnv = loadLiateDotEnv();
  const mergedEnv: Record<string, string> = { ...(process.env as Record<string, string>), ...dotEnv };
  const targetUrl = expandEnvPlaceholders(server.url, mergedEnv);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (server.headers) {
      for (const [k, v] of Object.entries(server.headers)) {
        const expanded = expandEnvPlaceholders(v, mergedEnv);
        const missing = findUnresolvedEnvVars(expanded);
        if (missing.length > 0) {
          return {
            ok: false,
            server: server.name,
            transport: server.transport,
            tools: [],
            error: `Missing env var(s) in Liate/.env: ${missing.join(', ')}`,
          };
        }
        headers[k] = expanded;
      }
    }

    const initRes = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'liate-studio', version: '0.2.0' },
        },
      }),
      signal: controller.signal,
    });

    if (!initRes.ok) {
      const errBody = (await initRes.text().catch(() => '')).trim().slice(0, 180);
      return {
        ok: false,
        server: server.name,
        transport: server.transport,
        tools: [],
        error: `HTTP ${initRes.status} on initialize${errBody ? `: ${errBody}` : ''}`,
      };
    }

    const sessionId = initRes.headers.get('mcp-session-id');
    if (sessionId) headers['mcp-session-id'] = sessionId;

    // Best-effort initialized notification
    await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }),
      signal: controller.signal,
    }).catch(() => {});

    const listRes = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
      signal: controller.signal,
    });

    if (!listRes.ok) {
      return {
        ok: false,
        server: server.name,
        transport: server.transport,
        tools: [],
        error: `HTTP ${listRes.status} on tools/list`,
      };
    }

    const text = await listRes.text();
    const msg = extractJsonRpcPayload(text);
    if (msg?.error?.message) {
      return {
        ok: false,
        server: server.name,
        transport: server.transport,
        tools: [],
        error: String(msg.error.message),
      };
    }

    return {
      ok: true,
      server: server.name,
      transport: server.transport,
      tools: mapTools(msg?.result?.tools),
    };
  } catch (err) {
    return {
      ok: false,
      server: server.name,
      transport: server.transport,
      tools: [],
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function discoverSseMcpTools(server: StoredMcpServer, timeoutMs = 12_000): Promise<McpDiscoverResult> {
  if (!server.url) {
    return { ok: false, server: server.name, transport: 'sse', tools: [], error: 'Missing SSE URL' };
  }

  const dotEnv = loadLiateDotEnv();
  const mergedEnv: Record<string, string> = { ...(process.env as Record<string, string>), ...dotEnv };
  const targetUrl = expandEnvPlaceholders(server.url, mergedEnv);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const baseHeaders: Record<string, string> = {
    Accept: 'text/event-stream',
  };
  if (server.headers) {
    for (const [k, v] of Object.entries(server.headers)) {
      baseHeaders[k] = expandEnvPlaceholders(v, mergedEnv);
    }
  }

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      headers: baseHeaders,
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      clearTimeout(timer);
      // Fallback: many servers mounted at /sse now speak Streamable HTTP POST
      return await discoverHttpMcpTools(server, timeoutMs);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = '';
    let postUrl = '';
    let initialized = false;

    const jsonHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(baseHeaders['Accept'] ? {} : {}),
    };
    if (server.headers) {
      for (const [k, v] of Object.entries(server.headers)) {
        jsonHeaders[k] = expandEnvPlaceholders(v, mergedEnv);
      }
    }

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
          currentEvent = '';
          continue;
        }
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
          continue;
        }
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();

        if (!postUrl && (currentEvent === 'endpoint' || (!data.startsWith('{') && data.length > 0))) {
          postUrl = new URL(data, targetUrl).toString();
          await fetch(postUrl, {
            method: 'POST',
            headers: jsonHeaders,
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: 1,
              method: 'initialize',
              params: {
                protocolVersion: '2024-11-05',
                capabilities: {},
                clientInfo: { name: 'liate-studio', version: '0.2.0' },
              },
            }),
            signal: controller.signal,
          }).catch(() => {});
          continue;
        }

        if (data.startsWith('{')) {
          let msg: Record<string, any> | null = null;
          try {
            msg = JSON.parse(data);
          } catch {
            continue;
          }
          if (msg?.id === 1 && !initialized && postUrl) {
            initialized = true;
            await fetch(postUrl, {
              method: 'POST',
              headers: jsonHeaders,
              body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }),
              signal: controller.signal,
            }).catch(() => {});
            await fetch(postUrl, {
              method: 'POST',
              headers: jsonHeaders,
              body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
              signal: controller.signal,
            }).catch(() => {});
          } else if (msg?.id === 2) {
            controller.abort();
            return {
              ok: true,
              server: server.name,
              transport: 'sse',
              tools: mapTools(msg.result?.tools),
            };
          }
        }
      }
    }

    // Stream ended without classic SSE tools/list response -> try Streamable HTTP
    return await discoverHttpMcpTools(server, 6_000);
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        ok: false,
        server: server.name,
        transport: 'sse',
        tools: [],
        error: `Timed out waiting for SSE tools/list (${timeoutMs / 1000}s)`,
      };
    }
    return {
      ok: false,
      server: server.name,
      transport: 'sse',
      tools: [],
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function discoverInlineMcpTools(input: {
  name?: string;
  transport?: McpTransport;
  url?: string;
  command?: string;
  args?: string[];
  headers?: Record<string, string>;
  env?: Record<string, string>;
}): Promise<McpDiscoverResult> {
  const url = input.url?.trim() || undefined;
  const command = input.command?.trim() || undefined;
  const transport: McpTransport =
    input.transport === 'stdio' || (!url && Boolean(command))
      ? 'stdio'
      : input.transport === 'sse' || (url && /\/sse(\?|$)/i.test(url))
      ? 'sse'
      : 'http';

  const srv: StoredMcpServer = {
    name: input.name?.trim() || 'inline-mcp',
    transport,
    url,
    command,
    args: Array.isArray(input.args) ? input.args.filter((a) => typeof a === 'string') : undefined,
    headers: input.headers,
    env: input.env,
    source: 'inline',
  };

  if (srv.transport === 'stdio') return discoverStdioMcpTools(srv);
  if (srv.transport === 'sse') return discoverSseMcpTools(srv);
  return discoverHttpMcpTools(srv);
}

export async function discoverMcpTools(
  serverName: string,
  refresh = false
): Promise<McpDiscoverResult> {
  const servers = listStoredMcpServers();
  const target = servers.find((s) => s.name === serverName);
  if (!target) {
    return {
      ok: false,
      server: serverName,
      transport: 'stdio',
      tools: [],
      error: 'MCP server not found in .liate/mcp.json or ~/.liate/liate_mcp.json',
    };
  }

  if (!refresh) {
    const cached = mcpToolsCache.get(serverName);
    if (cached && Date.now() - cached.ts < MCP_CACHE_TTL_MS) {
      return cached.result;
    }
  }

  const result =
    target.transport === 'stdio'
      ? await discoverStdioMcpTools(target)
      : target.transport === 'sse'
      ? await discoverSseMcpTools(target)
      : await discoverHttpMcpTools(target);

  if (result.ok) {
    mcpToolsCache.set(serverName, { ts: Date.now(), result });
  }
  return result;
}

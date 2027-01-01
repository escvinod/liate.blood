// Thin Cloudflare Workers host bridge wired to the pure Blood `liate.wasm` core.
//
// Headless endpoints (zero chat UI):
// - GET  /                                 health + Wasm import count + routes
// - GET  /.well-known/agent-card.json      Google A2A v1.0 Agent Card (built in Blood Wasm)
// - POST /a2a                              Google A2A v1.0 JSON-RPC `message/send`
// - POST /v1/message:send                  Google A2A v1.0 REST `message:send`
// - POST /agents/:id/run                   guarded headless agent run
// - POST /agents/:id/mcp                   MCP `2026-07-28` Streamable HTTP JSON-RPC
// - POST /aum/parse                        5-layer AUM v1.0 normalization
// - POST /aum/dag                          Kahn DAG parallel wave validation
// - POST /aum/project                      multi-agent `liate.json` validation
// - POST /om/redact                        secret / Bearer / prefix redaction
// - POST /om/extract-json                  structured JSON extractor
// - POST /                                 legacy single-agent guarded run

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

export function createLiateRuntime(wasmBytesOrModule) {
  const module = wasmBytesOrModule instanceof WebAssembly.Module
    ? wasmBytesOrModule
    : new WebAssembly.Module(wasmBytesOrModule);
  const imports = WebAssembly.Module.imports(module);
  if (imports.length !== 0) {
    throw new Error(`liate.wasm must have zero host imports, got ${imports.length}`);
  }
  const instance = new WebAssembly.Instance(module, {});
  const exports = instance.exports;

  function withBytes(text, fn) {
    const encoded = TEXT_ENCODER.encode(text);
    const len = encoded.length;
    const allocLen = Math.max(len, 1);
    const ptr = exports.blood_alloc(allocLen, 1) >>> 0;
    if (len > 0) {
      new Uint8Array(exports.memory.buffer, ptr, len).set(encoded);
    }
    const result = fn(ptr, len);
    exports.blood_free(ptr, allocLen);
    return result;
  }

  function callStringFn(fnName, text) {
    const encoded = TEXT_ENCODER.encode(String(text ?? ""));
    const inLen = Math.max(encoded.length, 1);
    const outCap = Math.max(65536, encoded.length * 8 + 4096);
    const inPtr = exports.blood_alloc(inLen, 16) >>> 0;
    const outPtr = exports.blood_alloc(outCap, 16) >>> 0;
    if (encoded.length > 0) {
      new Uint8Array(exports.memory.buffer, inPtr, encoded.length).set(encoded);
    }
    const written = exports[fnName](inPtr, encoded.length, outPtr, outCap) >>> 0;
    const decoded = TEXT_DECODER.decode(new Uint8Array(exports.memory.buffer, outPtr, written).slice());
    exports.blood_free(inPtr, inLen);
    exports.blood_free(outPtr, outCap);
    return decoded;
  }

  return {
    rootTag: () => exports.liate_root(0) >>> 0,
    verifyDemo: () => exports.liate_verify_demo() >>> 0,
    checkInput: (prompt, maxChars = 20_000) =>
      withBytes(prompt, (ptr, len) => exports.liate_check_input(ptr, len, maxChars) >>> 0),
    checkToolCf: (toolName, transportTag) =>
      withBytes(toolName, (ptr, len) => exports.liate_check_tool_cf(ptr, len, transportTag) >>> 0),
    parseAum: (jsonText) => JSON.parse(callStringFn("liate_aum_parse", jsonText)),
    validateDag: (jsonText) => JSON.parse(callStringFn("liate_aum_validate_dag", jsonText)),
    parseProject: (jsonText) => JSON.parse(callStringFn("liate_project_parse", jsonText)),
    redact: (text) => callStringFn("liate_om_redact", text),
    extractJson: (text) => JSON.parse(callStringFn("liate_om_extract_json", text)),
    a2aCard: (opts) => JSON.parse(callStringFn("liate_a2a_card", JSON.stringify(opts ?? {}))),
    parseA2aRequest: (jsonText) => JSON.parse(callStringFn("liate_a2a_parse_request", jsonText)),
    importCount: () => imports.length,
  };
}

let cachedRuntime = null;

function getRuntime(wasmBytes) {
  if (!cachedRuntime) {
    cachedRuntime = createLiateRuntime(wasmBytes);
  }
  return cachedRuntime;
}

const INPUT_REASON = {
  1: "invalid UTF-8 payload",
  2: "blocked by guardrails: secret material detected",
  3: "blocked by guardrails: prompt exceeds max_chars",
};

async function runGuardedPrompt(rt, prompt, env, opts = {}) {
  const graphIssues = rt.verifyDemo();
  if (graphIssues !== 0) {
    return Response.json({ error: `Graph verification failed (${graphIssues} issues)` }, { status: 500 });
  }
  const maxChars = typeof opts.max_chars === "number" ? opts.max_chars : 20_000;
  const verdict = rt.checkInput(prompt, maxChars);
  if (verdict !== 0) {
    return Response.json(
      { blocked: true, code: verdict, reason: INPUT_REASON[verdict] ?? "blocked" },
      { status: 403 },
    );
  }
  if (typeof opts.tool === "string" && typeof opts.transport === "number") {
    const toolVerdict = rt.checkToolCf(opts.tool, opts.transport);
    if (toolVerdict !== 0) {
      return Response.json(
        {
          blocked: true,
          code: toolVerdict,
          reason: "tool transport unsupported on Cloudflare Workers (use McpHttp or WorkerBinding)",
        },
        { status: 403 },
      );
    }
  }
  const model = typeof opts.model === "string" && opts.model.trim()
    ? opts.model.trim()
    : (env && typeof env.MODEL === "string" ? env.MODEL.trim() : "");
  if (!env || !env.AI) {
    return Response.json({
      ok: true,
      agent: opts.agent ?? "default",
      guardrails: "allowed",
      graph: "CLEAN",
      note: "No env.AI binding attached; attach Workers AI or fetch() provider key to run inference.",
    });
  }
  if (!model) {
    return Response.json({ error: "Missing model (set env.MODEL or pass body.model)" }, { status: 400 });
  }
  const messages = [];
  const systemPrompt = typeof opts.system === "string" && opts.system.trim()
    ? opts.system.trim()
    : (typeof env.SYSTEM_PROMPT === "string" ? env.SYSTEM_PROMPT.trim() : "");
  if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
  messages.push({ role: "user", content: prompt });
  const result = await env.AI.run(model, { messages });
  return Response.json({
    ok: true,
    target: "cloudflare-worker",
    agent: opts.agent ?? "default",
    guardrails: "allowed",
    graph: "CLEAN",
    model,
    output: result,
  });
}

function handleMcpRpc(rt, agentId, rpc, env) {
  const id = rpc?.id ?? null;
  const method = rpc?.method ?? "";
  if (method === "initialize") {
    return Response.json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: rpc?.params?.protocolVersion ?? "2026-07-28",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: `liate-${agentId}`, version: "0.6.1" },
      },
    });
  }
  if (method === "tools/list") {
    return Response.json({
      jsonrpc: "2.0",
      id,
      result: {
        tools: [
          {
            name: "liate_check_input",
            description: "Run Blood Wasm guardrails on a prompt (0 host imports).",
            inputSchema: { type: "object", properties: { prompt: { type: "string" } }, required: ["prompt"] },
          },
          {
            name: "liate_aum_parse",
            description: "Normalize and validate a 5-layer LIATE AUM v1.0 JSON spec.",
            inputSchema: { type: "object", properties: { spec: { type: "string" } }, required: ["spec"] },
          },
          {
            name: "liate_om_redact",
            description: "Redact Bearer tokens, API key prefixes, and sensitive JSON keys.",
            inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
          },
        ],
      },
    });
  }
  if (method === "tools/call") {
    const name = rpc?.params?.name ?? "";
    const args = rpc?.params?.arguments ?? {};
    if (name === "liate_check_input") {
      const code = rt.checkInput(String(args.prompt ?? ""), 20_000);
      return Response.json({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify({ allowed: code === 0, code }) }] },
      });
    }
    if (name === "liate_aum_parse") {
      const out = rt.parseAum(String(args.spec ?? "{}"));
      return Response.json({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: JSON.stringify(out) }], isError: Boolean(out.error) },
      });
    }
    if (name === "liate_om_redact") {
      const clean = rt.redact(String(args.text ?? ""));
      return Response.json({
        jsonrpc: "2.0",
        id,
        result: { content: [{ type: "text", text: clean }] },
      });
    }
    return Response.json({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Unknown tool: ${name}` },
    });
  }
  if (method === "notifications/initialized") {
    return new Response(null, { status: 204 });
  }
  return Response.json({
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
}

// In-memory isolate store fallback when `env.LIATE_KV` is not bound.
function createMemoryStore() {
  const map = new Map();
  return {
    async list(prefix) {
      const keys = [];
      for (const k of map.keys()) {
        if (k.startsWith(prefix)) keys.push(k);
      }
      return keys;
    },
    async get(key) {
      return map.has(key) ? map.get(key) : null;
    },
    async put(key, val) {
      map.set(key, String(val));
    },
    async del(key) {
      const existed = map.has(key);
      map.delete(key);
      return existed;
    },
  };
}

function getStore(env, fallback) {
  if (env && env.LIATE_KV) {
    return {
      async list(prefix) {
        const res = await env.LIATE_KV.list({ prefix });
        return (res.keys || []).map((k) => k.name);
      },
      async get(key) {
        return env.LIATE_KV.get(key);
      },
      async put(key, val) {
        await env.LIATE_KV.put(key, String(val));
      },
      async del(key) {
        const existing = await env.LIATE_KV.get(key);
        if (existing === null) return false;
        await env.LIATE_KV.delete(key);
        return true;
      },
    };
  }
  return fallback;
}

function isSafeKey(raw) {
  if (!raw || typeof raw !== "string") return false;
  const s = raw.trim();
  return s.length > 0 && !s.includes("..") && !s.includes("\\") && !s.includes(":");
}

function checkBearerAuth(request, url, env) {
  const expected = env && typeof env.MCP_AUTH_TOKEN === "string" ? env.MCP_AUTH_TOKEN.trim() : "";
  if (!expected) return null;
  const auth = request.headers.get("Authorization") || "";
  if (auth === `Bearer ${expected}`) return null;
  const metaUrl = `${url.origin}/.well-known/oauth-protected-resource`;
  return Response.json(
    {
      error: "unauthorized",
      error_description: "Valid Bearer token required (RFC 9728 OAuth 2.1 protected resource).",
    },
    {
      status: 401,
      headers: {
        "WWW-Authenticate": `Bearer realm="liate", resource_metadata="${metaUrl}"`,
      },
    },
  );
}

function defaultHeartAgent(env) {
  const name = (env && typeof env.AGENT_NAME === "string" && env.AGENT_NAME.trim()) || "heart";
  return {
    name,
    spec: {
      specVersion: "1.0",
      llm: "cloudflare/auto",
      integration: {},
      agent: {
        name,
        version: "0.6.1",
        intent: "A code-first AI agent studio written in Blood.",
        skills: [],
        maxSteps: 8,
        strategy: "react",
      },
      tools: {},
      environment: { target: "cloudflare-workers" },
    },
  };
}

function isBlockedExternalUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return true;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return true;
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host === "metadata.google.internal") return true;
  if (host === "::1" || host === "::" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) return true;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With, x-liate-runtime-url",
};

const EDGE_MODELS = [
  { id: "cloudflare/auto", provider: "cloudflare", name: "Cloudflare Workers AI (Auto)", free: true },
  { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", provider: "cloudflare", name: "Llama 3.3 70B Instruct FP8 Fast", free: true },
  { id: "@cf/meta/llama-3.1-8b-instruct", provider: "cloudflare", name: "Llama 3.1 8B Instruct", free: true },
  { id: "@cf/qwen/qwen2.5-coder-32b-instruct", provider: "cloudflare", name: "Qwen 2.5 Coder 32B Instruct", free: true },
];

export function createWorkerHandler(wasmBytes) {
  const memStore = createMemoryStore();
  return {
    async fetch(request, env) {
      const rt = getRuntime(wasmBytes);
      const url = new URL(request.url);
      const store = getStore(env, memStore);
      const authServers = env && typeof env.OAUTH_AUTHORIZATION_SERVER === "string" && env.OAUTH_AUTHORIZATION_SERVER.trim()
        ? [env.OAUTH_AUTHORIZATION_SERVER.trim()]
        : [];

      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }

      // Studio `/api/*` bridge routes (served directly by Blood Wasm + Workers AI + KV/memory)
      if (url.pathname === "/api/health" && request.method === "GET") {
        const issues = rt.verifyDemo();
        return Response.json({
          studio: { name: "liate-studio", version: "0.6.1", status: "online" },
          runtime: {
            ok: issues === 0,
            protocol: "liate.blood",
            target: "cloudflare-worker",
            wasm_imports: rt.importCount(),
            graph_status: issues === 0 ? "CLEAN" : `ISSUES:${issues}`,
          },
        }, { headers: CORS_HEADERS });
      }

      if (url.pathname === "/api/models" && (request.method === "GET" || request.method === "POST")) {
        return Response.json({ ok: true, count: EDGE_MODELS.length, models: EDGE_MODELS }, { headers: CORS_HEADERS });
      }

      if (url.pathname === "/api/agents" && request.method === "GET") {
        const keys = await store.list("agent:");
        const agents = [];
        for (const k of keys) {
          const val = await store.get(k);
          if (val !== null) agents.push({ name: k.slice(6), spec: JSON.parse(val) });
        }
        if (agents.length === 0) agents.push(defaultHeartAgent(env));
        return Response.json({ ok: true, count: agents.length, agents }, { headers: CORS_HEADERS });
      }

      if (url.pathname === "/api/run" && request.method === "POST") {
        const body = await request.json().catch(() => null);
        const prompt = body && typeof body.prompt === "string" ? body.prompt : "";
        if (!prompt) {
          return Response.json({ ok: false, error: "Expected JSON body { prompt: string }" }, { status: 400, headers: CORS_HEADERS });
        }
        const model = (body && typeof body.model === "string" && body.model.trim())
          ? body.model.trim()
          : ((env && typeof env.MODEL === "string" && env.MODEL.trim()) ? env.MODEL.trim() : "@cf/meta/llama-3.1-8b-instruct");
        const runRes = await runGuardedPrompt(rt, prompt, env, { ...body, model });
        return new Response(await runRes.text(), {
          status: runRes.status,
          headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
        });
      }

      if (url.pathname === "/api/mcp") {
        if (request.method === "GET") {
          const keys = await store.list("mcp:");
          const servers = [];
          for (const k of keys) {
            const val = await store.get(k);
            if (val !== null) servers.push({ name: k.slice(4), ...JSON.parse(val) });
          }
          return Response.json({ ok: true, count: servers.length, configPath: "cloudflare-kv:mcp", servers }, { headers: CORS_HEADERS });
        }
        if (request.method === "POST") {
          const body = await request.json().catch(() => null);
          const name = body && typeof body.name === "string" ? body.name.trim() : "";
          const target = body && ((typeof body.url === "string" && body.url.trim()) || (typeof body.command === "string" && body.command.trim()));
          if (!isSafeKey(name) || !target) {
            return Response.json({ ok: false, error: "Server name and URL or command are required." }, { status: 400, headers: CORS_HEADERS });
          }
          await store.put(`mcp:${name}`, JSON.stringify(body));
          const keys = await store.list("mcp:");
          const servers = [];
          for (const k of keys) {
            const val = await store.get(k);
            if (val !== null) servers.push({ name: k.slice(4), ...JSON.parse(val) });
          }
          return Response.json({ ok: true, count: servers.length, configPath: "cloudflare-kv:mcp", servers }, { headers: CORS_HEADERS });
        }
      }
      const apiMcpDelMatch = url.pathname.match(/^\/api\/mcp\/([^/]+)$/);
      if (apiMcpDelMatch && request.method === "DELETE") {
        const name = decodeURIComponent(apiMcpDelMatch[1]);
        if (!isSafeKey(name)) return Response.json({ ok: false, error: "Invalid server name." }, { status: 400, headers: CORS_HEADERS });
        await store.del(`mcp:${name}`);
        const keys = await store.list("mcp:");
        const servers = [];
        for (const k of keys) {
          const val = await store.get(k);
          if (val !== null) servers.push({ name: k.slice(4), ...JSON.parse(val) });
        }
        return Response.json({ ok: true, count: servers.length, configPath: "cloudflare-kv:mcp", servers }, { headers: CORS_HEADERS });
      }

      if (url.pathname === "/api/skills/search" && request.method === "GET") {
        const q = (url.searchParams.get("q") || "agent").trim();
        const lim = Math.min(Math.max(Number(url.searchParams.get("limit") || 10), 1), 25);
        const upstream = await fetch(`https://skills.sh/api/search?q=${encodeURIComponent(q)}&limit=${lim}`);
        return new Response(await upstream.text(), {
          status: upstream.status,
          headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
        });
      }
      if (url.pathname === "/api/skills/installed" && request.method === "GET") {
        const keys = await store.list("skill:");
        const skills = keys.map((k) => ({ id: k.slice(6), path: `cloudflare-kv:skill:${k.slice(6)}` }));
        return Response.json({ ok: true, count: skills.length, skillsDir: "cloudflare-kv:skills", skills }, { headers: CORS_HEADERS });
      }
      if (url.pathname === "/api/skills/save" && request.method === "POST") {
        const body = await request.json().catch(() => null);
        const skillId = body && typeof body.skillId === "string" ? body.skillId.trim() : "";
        const content = body && typeof body.content === "string" ? body.content : "";
        if (!isSafeKey(skillId) || !content.trim()) {
          return Response.json({ ok: false, error: "skillId and content are required." }, { status: 400, headers: CORS_HEADERS });
        }
        await store.put(`skill:${skillId}`, content);
        return Response.json({ ok: true, skillId, bytes: content.length }, { headers: CORS_HEADERS });
      }
      if (url.pathname.startsWith("/api/skills/")) {
        const skillId = decodeURIComponent(url.pathname.slice("/api/skills/".length));
        if (!isSafeKey(skillId)) return Response.json({ ok: false, error: "Invalid skill id." }, { status: 400, headers: CORS_HEADERS });
        if (request.method === "GET") {
          const content = await store.get(`skill:${skillId}`);
          if (content === null) return Response.json({ ok: false, error: "Skill not found." }, { status: 404, headers: CORS_HEADERS });
          return Response.json({ ok: true, skillId, content }, { headers: CORS_HEADERS });
        }
        if (request.method === "DELETE") {
          await store.del(`skill:${skillId}`);
          const keys = await store.list("skill:");
          const skills = keys.map((k) => ({ id: k.slice(6), path: `cloudflare-kv:skill:${k.slice(6)}` }));
          return Response.json({ ok: true, count: skills.length, skillsDir: "cloudflare-kv:skills", skills }, { headers: CORS_HEADERS });
        }
      }

      // Keys-only Vault (never echoes raw secret values back to the browser)
      if (url.pathname === "/api/env") {
        if (request.method === "GET") {
          const keys = (await store.list("env:")).map((k) => k.slice(4));
          return Response.json({ ok: true, keys }, { headers: CORS_HEADERS });
        }
        if (request.method === "POST") {
          const body = await request.json().catch(() => null);
          const key = body && typeof body.key === "string" ? body.key.trim() : "";
          const value = body && typeof body.value === "string" ? body.value : "";
          if (!key || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
            return Response.json({ ok: false, error: "Valid env key name is required." }, { status: 400, headers: CORS_HEADERS });
          }
          await store.put(`env:${key}`, value);
          const keys = (await store.list("env:")).map((k) => k.slice(4));
          return Response.json({ ok: true, keys }, { headers: CORS_HEADERS });
        }
      }
      const apiEnvDelMatch = url.pathname.match(/^\/api\/env\/([^/]+)$/);
      if (apiEnvDelMatch && request.method === "DELETE") {
        const key = decodeURIComponent(apiEnvDelMatch[1]);
        await store.del(`env:${key}`);
        const keys = (await store.list("env:")).map((k) => k.slice(4));
        return Response.json({ ok: true, keys }, { headers: CORS_HEADERS });
      }

      if (url.pathname === "/api/a2a/discover" && request.method === "POST") {
        const body = await request.json().catch(() => null);
        const rawUrl = body && typeof body.url === "string" ? body.url.trim() : "";
        if (!rawUrl || isBlockedExternalUrl(rawUrl)) {
          return Response.json({ ok: false, error: "Blocked or invalid external agent URL." }, { status: 400, headers: CORS_HEADERS });
        }
        const cardUrl = rawUrl.endsWith(".json") ? rawUrl : `${rawUrl.replace(/\/+$/, "")}/.well-known/agent-card.json`;
        const upstream = await fetch(cardUrl);
        if (!upstream.ok) {
          return Response.json({ ok: false, error: `Upstream HTTP ${upstream.status}` }, { status: 502, headers: CORS_HEADERS });
        }
        const card = await upstream.json().catch(() => null);
        return Response.json({ ok: Boolean(card), card, cardUrl }, { status: card ? 200 : 502, headers: CORS_HEADERS });
      }

      if (url.pathname === "/api/a2a/send" && request.method === "POST") {
        const body = await request.json().catch(() => null);
        const endpointUrl = body && typeof body.endpointUrl === "string" ? body.endpointUrl.trim() : "";
        const text = body && typeof body.text === "string" ? body.text : "";
        if (!endpointUrl || !text || isBlockedExternalUrl(endpointUrl)) {
          return Response.json({ ok: false, error: "Valid external endpointUrl and text are required." }, { status: 400, headers: CORS_HEADERS });
        }
        const payload = {
          jsonrpc: "2.0",
          id: `liate-${Date.now()}`,
          method: "message/send",
          params: { message: { kind: "message", messageId: `msg-${Date.now()}`, role: "user", parts: [{ kind: "text", text }] } },
        };
        const headers = { "Content-Type": "application/json", ...(body.headers && typeof body.headers === "object" ? body.headers : {}) };
        const upstream = await fetch(endpointUrl, { method: "POST", headers, body: JSON.stringify(payload) });
        const data = await upstream.json().catch(() => null);
        return Response.json({ ok: upstream.ok, status: upstream.status, data }, { status: upstream.ok ? 200 : 502, headers: CORS_HEADERS });
      }

      // RFC 9728 OAuth 2.1 Protected Resource Metadata (matches Blood `mcp.oauth`).
      if (request.method === "GET" && url.pathname === "/.well-known/oauth-protected-resource") {
        return Response.json({
          resource: url.origin,
          authorization_servers: authServers,
          bearer_methods_supported: ["header"],
          scopes_supported: ["mcp:read", "mcp:write", "agents:run"],
          resource_documentation: "https://github.com/escvinod/liate.blood",
        });
      }

      if (request.method === "GET" && url.pathname === "/.well-known/agent-card.json") {
        const card = rt.a2aCard({
          name: (env && env.AGENT_NAME) || "heart",
          version: "0.6.1",
          description: "A code-first AI agent studio written in Blood.",
          base_url: url.origin,
        });
        return Response.json(card);
      }

      // Enforce optional Bearer / RFC 9728 challenge on protected API/MCP/A2A routes.
      const isProtected = url.pathname.startsWith("/v1/")
        || url.pathname.startsWith("/agents/")
        || url.pathname === "/a2a";
      if (isProtected) {
        const denied = checkBearerAuth(request, url, env);
        if (denied) return denied;
      }

      // Live search proxy: skills.sh & official MCP Registry v0.1
      if (request.method === "GET" && url.pathname === "/v1/skills/search") {
        const q = (url.searchParams.get("q") || "").trim();
        const lim = Math.min(Math.max(Number(url.searchParams.get("limit") || 10), 1), 25);
        if (!q) return Response.json({ error: "missing query param 'q'" }, { status: 400 });
        const upstream = await fetch(`https://skills.sh/api/search?q=${encodeURIComponent(q)}&limit=${lim}`);
        return new Response(await upstream.text(), {
          status: upstream.status,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }
      if (request.method === "GET" && url.pathname === "/v1/mcp/search") {
        const q = (url.searchParams.get("q") || "").trim();
        const lim = Math.min(Math.max(Number(url.searchParams.get("limit") || 10), 1), 25);
        if (q.length < 3) return Response.json({ error: "query param 'q' must be >= 3 chars" }, { status: 400 });
        const upstream = await fetch(`https://registry.modelcontextprotocol.io/v0.1/servers?search=${encodeURIComponent(q)}&limit=${lim}`);
        return new Response(await upstream.text(), {
          status: upstream.status,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
      }

      // REST CRUD: /v1/agents
      if (url.pathname === "/v1/agents") {
        if (request.method === "GET") {
          const keys = await store.list("agent:");
          const items = [];
          for (const k of keys) {
            const val = await store.get(k);
            if (val !== null) items.push({ name: k.slice(6), spec: JSON.parse(val) });
          }
          if (items.length === 0) {
            items.push(defaultHeartAgent(env));
          }
          return Response.json({ agents: items });
        }
        if (request.method === "POST") {
          const body = await request.json().catch(() => null);
          const name = body && typeof body.name === "string" ? body.name.trim() : "";
          if (!isSafeKey(name) || name.toLowerCase() === "liate") {
            return Response.json({ error: "invalid agent name (cannot be 'liate' or contain '..')" }, { status: 400 });
          }
          const rawSpec = JSON.stringify(body.spec ?? {
            specVersion: "1.0",
            llm: body.model || "cloudflare/auto",
            agent: { name, version: "0.1.0", intent: body.intent || "You are a helpful headless AI agent.", maxSteps: 8, strategy: "react" },
            tools: {},
            environment: {},
          });
          const check = rt.parseAum(rawSpec);
          if (check.error) return Response.json({ error: check.error }, { status: 400 });
          await store.put(`agent:${name}`, rawSpec);
          return Response.json({ name, spec: JSON.parse(rawSpec) }, { status: 201 });
        }
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }
      const agentItemMatch = url.pathname.match(/^\/v1\/agents\/([^/]+)$/);
      if (agentItemMatch) {
        const name = decodeURIComponent(agentItemMatch[1]);
        if (!isSafeKey(name)) return Response.json({ error: "invalid agent name" }, { status: 400 });
        if (request.method === "GET") {
          const val = await store.get(`agent:${name}`);
          if (val === null) return Response.json({ error: "agent not found" }, { status: 404 });
          return Response.json({ name, spec: JSON.parse(val) });
        }
        if (request.method === "PUT") {
          const raw = await request.text();
          const check = rt.parseAum(raw);
          if (check.error) return Response.json({ error: check.error }, { status: 400 });
          await store.put(`agent:${name}`, raw);
          return Response.json({ name, updated: true });
        }
        if (request.method === "DELETE") {
          const deleted = await store.del(`agent:${name}`);
          return Response.json({ name, deleted }, { status: deleted ? 200 : 404 });
        }
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }

      // REST CRUD: /v1/skills
      if (url.pathname === "/v1/skills") {
        if (request.method === "GET") {
          const keys = await store.list("skill:");
          return Response.json({ skills: keys.map((k) => k.slice(6)) });
        }
        if (request.method === "POST") {
          const body = await request.json().catch(() => null);
          const id = body && typeof body.id === "string" ? body.id.trim() : "";
          const content = body && typeof body.content === "string" ? body.content : "";
          if (!isSafeKey(id) || !content.trim()) {
            return Response.json({ error: "expected { id, content }" }, { status: 400 });
          }
          await store.put(`skill:${id}`, content);
          return Response.json({ id, bytes: content.length }, { status: 201 });
        }
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }
      if (url.pathname.startsWith("/v1/skills/")) {
        const id = decodeURIComponent(url.pathname.slice("/v1/skills/".length));
        if (!isSafeKey(id)) return Response.json({ error: "invalid skill id" }, { status: 400 });
        if (request.method === "GET") {
          const val = await store.get(`skill:${id}`);
          if (val === null) return Response.json({ error: "skill not found" }, { status: 404 });
          return Response.json({ id, content: val });
        }
        if (request.method === "PUT") {
          const content = await request.text();
          if (!content.trim()) return Response.json({ error: "skill content cannot be empty" }, { status: 400 });
          await store.put(`skill:${id}`, content);
          return Response.json({ id, updated: true });
        }
        if (request.method === "DELETE") {
          const deleted = await store.del(`skill:${id}`);
          return Response.json({ id, deleted }, { status: deleted ? 200 : 404 });
        }
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }

      // REST CRUD: /v1/mcp
      if (url.pathname === "/v1/mcp") {
        if (request.method === "GET") {
          const keys = await store.list("mcp:");
          const servers = [];
          for (const k of keys) {
            const val = await store.get(k);
            if (val !== null) servers.push({ name: k.slice(4), config: JSON.parse(val) });
          }
          return Response.json({ servers });
        }
        if (request.method === "POST") {
          const body = await request.json().catch(() => null);
          const name = body && typeof body.name === "string" ? body.name.trim() : "";
          const cfg = body && body.config && typeof body.config === "object" ? body.config : null;
          if (!isSafeKey(name) || !cfg) {
            return Response.json({ error: "expected { name, config: object }" }, { status: 400 });
          }
          await store.put(`mcp:${name}`, JSON.stringify(cfg));
          return Response.json({ name, config: cfg }, { status: 201 });
        }
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }
      const mcpItemMatch = url.pathname.match(/^\/v1\/mcp\/([^/]+)$/);
      if (mcpItemMatch) {
        const name = decodeURIComponent(mcpItemMatch[1]);
        if (!isSafeKey(name)) return Response.json({ error: "invalid MCP server name" }, { status: 400 });
        if (request.method === "GET") {
          const val = await store.get(`mcp:${name}`);
          if (val === null) return Response.json({ error: "MCP server not found" }, { status: 404 });
          return Response.json({ name, config: JSON.parse(val) });
        }
        if (request.method === "PUT") {
          const cfg = await request.json().catch(() => null);
          if (!cfg || typeof cfg !== "object") return Response.json({ error: "expected JSON object" }, { status: 400 });
          await store.put(`mcp:${name}`, JSON.stringify(cfg));
          return Response.json({ name, updated: true });
        }
        if (request.method === "DELETE") {
          const deleted = await store.del(`mcp:${name}`);
          return Response.json({ name, deleted }, { status: deleted ? 200 : 404 });
        }
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }

      if (request.method === "GET") {
        // When Workers Assets (`env.ASSETS`) is bound, serve the dark-mode ADE Studio SPA.
        if (env && env.ASSETS && !url.pathname.startsWith("/api/") && !url.pathname.startsWith("/v1/") && !url.pathname.startsWith("/agents/") && !url.pathname.startsWith("/.well-known/")) {
          return env.ASSETS.fetch(request);
        }
        const issues = rt.verifyDemo();
        return Response.json({
          name: "liate",
          tagline: "A code-first AI agent studio written in Blood.",
          target: "cloudflare-worker",
          wasm_imports: rt.importCount(),
          graph_status: issues === 0 ? "CLEAN" : `ISSUES:${issues}`,
          routes: [
            "GET /api/health",
            "GET /api/agents, POST /api/run, GET/POST /api/models",
            "GET/POST /api/mcp, DELETE /api/mcp/:name",
            "GET /api/skills/search, GET /api/skills/installed, POST /api/skills/save, GET/DELETE /api/skills/:id",
            "GET/POST /api/env, DELETE /api/env/:key",
            "POST /api/a2a/discover, POST /api/a2a/send",
            "GET /.well-known/oauth-protected-resource",
            "GET /.well-known/agent-card.json",
            "GET/POST /v1/agents, GET/PUT/DELETE /v1/agents/:name",
            "GET/POST /v1/skills, GET /v1/skills/search?q=..., GET/PUT/DELETE /v1/skills/:id",
            "GET/POST /v1/mcp, GET /v1/mcp/search?q=..., GET/PUT/DELETE /v1/mcp/:name",
            "POST /a2a",
            "POST /v1/message:send",
            "POST /agents/:id/run",
            "POST /agents/:id/mcp",
            "POST /aum/parse",
            "POST /aum/dag",
            "POST /aum/project",
            "POST /om/redact",
            "POST /om/extract-json",
          ],
        });
      }

      if (request.method !== "POST") {
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }

      if (url.pathname === "/aum/parse") {
        const res = rt.parseAum(await request.text());
        return Response.json(res, { status: res.error ? 400 : 200 });
      }
      if (url.pathname === "/aum/dag") {
        const res = rt.validateDag(await request.text());
        return Response.json(res, { status: res.error ? 400 : 200 });
      }
      if (url.pathname === "/aum/project") {
        const res = rt.parseProject(await request.text());
        return Response.json(res, { status: res.error ? 400 : 200 });
      }
      if (url.pathname === "/om/redact") {
        return new Response(rt.redact(await request.text()), {
          status: 200,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
      if (url.pathname === "/om/extract-json") {
        const res = rt.extractJson(await request.text());
        return Response.json(res, { status: res.error ? 400 : 200 });
      }

      // Google A2A v1.0 JSON-RPC `/a2a` & REST `/v1/message:send`
      if (url.pathname === "/a2a" || url.pathname === "/v1/message:send") {
        const raw = await request.text();
        const parsed = rt.parseA2aRequest(raw);
        if (parsed.error) {
          return Response.json(
            { jsonrpc: "2.0", id: null, error: { code: -32602, message: parsed.error } },
            { status: 400 },
          );
        }
        const runRes = await runGuardedPrompt(rt, parsed.text, env, { agent: "a2a" });
        const runJson = await runRes.json();
        if (!runRes.ok) {
          return Response.json(
            { jsonrpc: "2.0", id: parsed.rpc_id, error: { code: -32000, message: runJson.reason ?? runJson.error } },
            { status: runRes.status },
          );
        }
        const replyText = typeof runJson.output === "string"
          ? runJson.output
          : (runJson.output?.response ?? JSON.stringify(runJson.output ?? runJson));
        return Response.json({
          jsonrpc: "2.0",
          id: parsed.rpc_id,
          result: {
            kind: "task",
            id: `task-${Date.now()}`,
            status: {
              state: "completed",
              message: {
                kind: "message",
                role: "agent",
                parts: [{ kind: "text", text: String(replyText) }],
              },
            },
          },
        });
      }

      // Headless MCP 2026-07-28 `/agents/:id/mcp`
      const mcpMatch = url.pathname.match(/^\/agents\/([^/]+)\/mcp$/);
      if (mcpMatch) {
        const rpc = await request.json().catch(() => null);
        if (!rpc || typeof rpc.method !== "string") {
          return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid JSON-RPC" } }, { status: 400 });
        }
        return handleMcpRpc(rt, decodeURIComponent(mcpMatch[1]), rpc, env);
      }

      // Headless REST `/agents/:id/run`
      const runMatch = url.pathname.match(/^\/agents\/([^/]+)\/run$/);
      if (runMatch) {
        const body = await request.json().catch(() => null);
        const prompt = body && typeof body.prompt === "string" ? body.prompt : "";
        if (!prompt) {
          return Response.json({ error: "Expected JSON body { prompt: string }" }, { status: 400 });
        }
        return runGuardedPrompt(rt, prompt, env, { ...body, agent: decodeURIComponent(runMatch[1]) });
      }

      // Legacy root POST `/`
      const body = await request.json().catch(() => null);
      if (!body || typeof body.prompt !== "string") {
        return Response.json({ error: "Expected JSON body { prompt: string }" }, { status: 400 });
      }
      return runGuardedPrompt(rt, body.prompt, env, body);
    },
  };
}

export default {
  async fetch() {
    return Response.json({
      name: "liate",
      tagline: "A code-first AI agent studio written in Blood.",
      note: "Pass compiled target/liate.wasm into createWorkerHandler(wasmBytes) for Worker deployment.",
    });
  },
};

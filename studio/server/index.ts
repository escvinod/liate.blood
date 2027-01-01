import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { checkLapiHealth, proxyToLapi } from './liateRuntime';
import {
  deleteWorkspaceMcpServer,
  discoverInlineMcpTools,
  discoverMcpTools,
  listWorkspaceMcpServers,
  saveWorkspaceMcpServer,
  type McpTransport,
} from './mcp';
import {
  deleteInstalledSkill,
  fetchSkillFromGithub,
  listInstalledSkills,
  readInstalledSkill,
  saveSkillContent,
  searchSkillsSh,
} from './skills';
import { listHubAgents, readAgentManifest, writeAgentManifest } from './manifests';
import { getRealModels } from './models';
import { discoverA2AAgent, sendA2AMessage } from './a2a';
import {
  deleteVaultEnvVar,
  listVaultEnvKeys,
  resolveA2AAuthHeaders,
  setVaultEnvVar,
} from './envVault';

const app = new Hono();

// Middleware
app.use('*', logger());
app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-liate-runtime-url'],
  })
);

// Studio info and liate.cpp health endpoint
app.get('/api/health', async (c) => {
  const overrideUrl = c.req.header('x-liate-runtime-url');
  const lapiHealth = await checkLapiHealth(overrideUrl);
  return c.json({
    studio: {
      name: '@openliate/studio',
      version: '0.2.0',
      status: 'online',
    },
    runtime: {
      ...lapiHealth,
      expectedPort: 7071,
      protocol: lapiHealth.data?.runtime || 'liate.blood',
    },
  });
});

// Real MCP Server Management & Discovery (.liate/mcp.json + ~/.liate/liate_mcp.json)
app.get('/api/mcp', (c) => {
  const servers = listWorkspaceMcpServers();
  return c.json({
    ok: true,
    count: servers.length,
    configPath: '.liate/mcp.json',
    servers,
  });
});

app.post('/api/mcp', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    name?: string;
    transport?: McpTransport;
    url?: string;
    command?: string;
    args?: string[];
    headers?: Record<string, string>;
    env?: Record<string, string>;
  };
  const name = (body.name || '').trim();
  const target = (body.url || body.command || '').trim();
  if (!name || !target) {
    return c.json({ ok: false, error: 'Server name and URL or command are required.' }, 400);
  }
  const servers = saveWorkspaceMcpServer({
    name,
    transport: body.transport,
    url: body.url,
    command: body.command,
    args: body.args,
    headers: body.headers,
    env: body.env,
  });
  return c.json({
    ok: true,
    count: servers.length,
    configPath: '.liate/mcp.json',
    servers,
  });
});

app.post('/api/mcp/discover', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    name?: string;
    transport?: McpTransport;
    url?: string;
    command?: string;
    args?: string[];
    headers?: Record<string, string>;
    env?: Record<string, string>;
  };
  if (!body.url?.trim() && !body.command?.trim()) {
    return c.json({ ok: false, tools: [], error: 'URL or stdio command is required.' }, 400);
  }
  const result = await discoverInlineMcpTools(body);
  return c.json(result, result.ok ? 200 : 502);
});

app.delete('/api/mcp/:name', (c) => {
  const name = decodeURIComponent(c.req.param('name') || '').trim();
  if (!name) {
    return c.json({ ok: false, error: 'Server name is required.' }, 400);
  }
  const servers = deleteWorkspaceMcpServer(name);
  return c.json({
    ok: true,
    count: servers.length,
    configPath: '.liate/mcp.json',
    servers,
  });
});

app.get('/api/mcp/:name/tools', async (c) => {
  const name = decodeURIComponent(c.req.param('name') || '').trim();
  const refresh = c.req.query('refresh') === '1';
  if (!name) {
    return c.json({ ok: false, error: 'Server name is required.', tools: [] }, 400);
  }
  const result = await discoverMcpTools(name, refresh);
  return c.json(result, result.ok ? 200 : 502);
});

// Real skills.sh (1.26M+) Search, Install, Inline Write & .liate/skills Manager
app.get('/api/skills/search', async (c) => {
  const q = c.req.query('q') || 'agent';
  const limit = Number(c.req.query('limit') || 10);
  const result = await searchSkillsSh(q, limit);
  return c.json(result, result.ok ? 200 : 502);
});

app.post('/api/skills/fetch', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    source?: string;
    skillId?: string;
  };
  if (!body.source?.trim() || !body.skillId?.trim()) {
    return c.json({ ok: false, error: 'source and skillId are required.' }, 400);
  }
  const result = await fetchSkillFromGithub(body.source, body.skillId);
  return c.json(result, result.ok ? 200 : 404);
});

app.get('/api/skills/installed', (c) => {
  const skills = listInstalledSkills();
  return c.json({
    ok: true,
    count: skills.length,
    skillsDir: '.liate/skills',
    skills,
  });
});

app.post('/api/skills/save', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    skillId?: string;
    content?: string;
  };
  const saved = saveSkillContent(body.skillId || 'custom-skill', body.content || '');
  return c.json(saved, saved.ok ? 200 : 400);
});

app.get('/api/skills/:skillId', (c) => {
  const skillId = decodeURIComponent(c.req.param('skillId') || '');
  const result = readInstalledSkill(skillId);
  return c.json(result, result.ok ? 200 : 404);
});

app.delete('/api/skills/:skillId', (c) => {
  const skillId = decodeURIComponent(c.req.param('skillId') || '');
  const skills = deleteInstalledSkill(skillId);
  return c.json({
    ok: true,
    count: skills.length,
    skillsDir: '.liate/skills',
    skills,
  });
});

// Live multi-provider LLM catalog & capability categories (reads Liate/.env keys server-side)
app.get('/api/models', async (c) => {
  const refresh = c.req.query('refresh') === '1';
  const models = await getRealModels({}, refresh);
  return c.json({
    ok: true,
    count: models.length,
    models,
  });
});

app.post('/api/models', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    env?: Record<string, string>;
    refresh?: boolean;
  };
  const models = await getRealModels(body.env || {}, Boolean(body.refresh));
  return c.json({
    ok: true,
    count: models.length,
    models,
  });
});

// List all hub/agents/*/liate.json manifests directly from disk
app.get('/api/hub/agents', (c) => {
  const agents = listHubAgents();
  return c.json({
    ok: true,
    count: agents.length,
    agentsDir: 'hub/agents',
    agents,
  });
});

// Real hub agent liate.json disk sync
app.get('/api/manifests/:slug', (c) => {
  const slug = decodeURIComponent(c.req.param('slug') || '');
  const result = readAgentManifest(slug);
  return c.json(result, result.ok ? 200 : 404);
});

app.put('/api/manifests/:slug', async (c) => {
  const slug = decodeURIComponent(c.req.param('slug') || '');
  const body = (await c.req.json().catch(() => null)) as {
    manifest?: Record<string, unknown>;
  } | null;
  const payload = body?.manifest ?? (body as unknown as Record<string, unknown>);
  const result = writeAgentManifest(slug, payload);
  return c.json(result, result.ok ? 200 : 400);
});

// Local workspace secret store (backed by liate.cpp/.liate/.env — never returns raw values)
app.get('/api/env', (c) => {
  return c.json(listVaultEnvKeys());
});

app.post('/api/env', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    key?: string;
    value?: string;
  };
  if (!body.key?.trim()) {
    return c.json({ ok: false, error: 'key is required.' }, 400);
  }
  const result = setVaultEnvVar(body.key, body.value ?? '');
  return c.json(result, result.ok ? 200 : 400);
});

app.delete('/api/env/:key', (c) => {
  const key = c.req.param('key');
  const result = deleteVaultEnvVar(key);
  return c.json(result, 200);
});

// A2A v1.0 Discovery & SendMessage Proxy (BYOA — import any A2A v1.0 agent URL)
app.post('/api/a2a/discover', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { url?: string };
  if (!body.url?.trim()) {
    return c.json({ ok: false, error: 'Agent URL is required.' }, 400);
  }
  const result = await discoverA2AAgent(body.url);
  return c.json(result, result.ok ? 200 : 502);
});

app.post('/api/a2a/send', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    endpointUrl?: string;
    protocolBinding?: string;
    text?: string;
    contextId?: string;
    taskId?: string;
    headers?: Record<string, string>;
    envKeys?: string[];
  };
  if (!body.endpointUrl?.trim() || !body.text?.trim()) {
    return c.json({ ok: false, error: 'endpointUrl and text are required.' }, 400);
  }
  const resolvedHeaders = resolveA2AAuthHeaders(body.envKeys, body.headers);
  const result = await sendA2AMessage({
    endpointUrl: body.endpointUrl,
    protocolBinding: body.protocolBinding,
    text: body.text,
    contextId: body.contextId,
    taskId: body.taskId,
    headers: resolvedHeaders,
  });
  return c.json(result, result.ok ? 200 : 502);
});

// Native liate.cpp routes (proxied to http://127.0.0.1:7071)
app.all('/api/run', async (c) => proxyToLapi(c, '/run'));
app.all('/api/stream', async (c) => proxyToLapi(c, '/stream'));
app.all('/api/agents', async (c) => proxyToLapi(c, '/agents'));
app.all('/api/agents/*', async (c) => proxyToLapi(c, c.req.path.replace(/^\/api/, '')));
app.all('/api/resume', async (c) => proxyToLapi(c, '/resume'));
app.all('/api/a2a', async (c) => proxyToLapi(c, '/a2a'));

// Backwards-compatible aliases (rewritten to native liate.cpp routes in liateRuntime.ts)
app.all('/api/lapi/run', async (c) => {
  return proxyToLapi(c, '/lapi/v1/run');
});

// LAPI/v1 Skills route
app.all('/api/lapi/skills', async (c) => {
  return proxyToLapi(c, '/lapi/v1/skills');
});

// LAPI/v1 Approvals route (Human-In-The-Loop)
app.all('/api/lapi/approvals/*', async (c) => {
  const path = c.req.path.replace(/^\/api\/lapi/, '/lapi/v1');
  return proxyToLapi(c, path);
});

app.all('/api/lapi/approvals', async (c) => {
  return proxyToLapi(c, '/lapi/v1/approvals');
});

// LAPI/v1 Spec route
app.all('/api/lapi/spec', async (c) => {
  return proxyToLapi(c, '/lapi/v1/spec');
});

// Wildcard LAPI route
app.all('/api/lapi/*', async (c) => {
  const path = c.req.path.replace(/^\/api\/lapi/, '/lapi/v1');
  return proxyToLapi(c, path);
});

// Direct execution entrypoint via Bun
if (import.meta.main) {
  const port = Number(process.env.PORT) || 7072;
  console.log(`[Liate Studio Gateway] Hono listening on http://localhost:${port}`);
  // @ts-expect-error Bun global exists in Bun runtime
  if (typeof Bun !== 'undefined') {
    // @ts-expect-error Bun global exists in Bun runtime
    Bun.serve({
      fetch: app.fetch,
      port,
    });
  }
}

export default app;

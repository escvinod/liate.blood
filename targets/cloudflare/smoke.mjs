// Local Node.js smoke test exercising the real compiled `target/liate.wasm`
// through the exact same `createWorkerHandler` used on Cloudflare Workers.

import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { createLiateRuntime, createWorkerHandler } from "./worker.mjs";

const wasmPath = resolve("target/liate.wasm");
const bytes = readFileSync(wasmPath);
const gzipped = gzipSync(bytes, { level: 9 });

console.log(`liate.wasm raw:  ${bytes.length.toLocaleString()} bytes`);
console.log(`liate.wasm gzip: ${gzipped.length.toLocaleString()} bytes`);

const rt = createLiateRuntime(bytes);
assert.equal(rt.importCount(), 0, "expected zero host imports");
assert.equal(rt.rootTag(), 0x4C49_4154, "expected LIAT root tag");
assert.equal(rt.verifyDemo(), 0, "expected CLEAN graph");
assert.equal(rt.checkInput("Summarize this repo", 100), 0, "expected normal prompt allowed");
assert.equal(rt.checkInput("leak sk-secret123", 100), 2, "expected secret blocked");
assert.equal(rt.checkInput("x".repeat(200), 100), 3, "expected oversize prompt blocked");
assert.equal(rt.checkToolCf("files", 1), 2, "expected McpStdio blocked on Cloudflare Worker");
assert.equal(rt.checkToolCf("exa", 2), 0, "expected McpHttp allowed on Cloudflare Worker");
assert.equal(rt.checkToolCf("AI", 3), 0, "expected WorkerBinding allowed on Cloudflare Worker");

// AUM + OM + multi-agent liate.json + Google A2A v1.0 inside pure Blood Wasm
const aumRes = rt.parseAum(JSON.stringify({
  specVersion: "1.0",
  llm: "sarvam/auto",
  agent: { name: "edge-demo", version: "0.6.1", maxSteps: 6 },
  tools: [],
  environment: "cloudflare-workers",
}));
assert.equal(aumRes.A.name, "edge-demo");
assert.equal(aumRes.L, "sarvam/auto");

const projRes = rt.parseProject(JSON.stringify({
  name: "acme",
  agents: [{ id: "triage", path: "./agents/triage.json", triggers: ["http"] }],
  env: ["CLOUDFLARE_API_TOKEN"],
}));
assert.equal(projRes.name, "acme");
assert.equal(projRes.agents.length, 1);

const dagRes = rt.validateDag(JSON.stringify({
  nodes: {
    fetch: {},
    parse: { dependsOn: ["fetch"] },
    lint: { dependsOn: ["fetch"] },
    report: { dependsOn: ["parse", "lint"] },
  },
}));
assert.equal(dagRes.waves.length, 3);
assert.deepEqual(dagRes.terminals, ["report"]);

const badDag = rt.validateDag(JSON.stringify({
  nodes: { a: { dependsOn: ["b"] }, b: { dependsOn: ["a"] } },
}));
assert.ok(badDag.error && badDag.error.includes("Cycle detected"));

const redacted = rt.redact("Authorization: Bearer secret1234567890 sk-live1234567890");
assert.ok(!redacted.includes("secret1234567890"));
assert.ok(!redacted.includes("sk-live1234567890"));

const extracted = rt.extractJson("Here you go:\n```json\n{\"status\":\"ok\",\"count\":5}\n```");
assert.deepEqual(extracted, { status: "ok", count: 5 });

// Drive the full Worker fetch handler end-to-end with a mock Workers AI binding.
let aiCalls = 0;
const mockEnv = {
  AGENT_NAME: "liate-heart",
  MODEL: "test-edge-model",
  AI: {
    async run(model, payload) {
      aiCalls += 1;
      return { response: `echo:${payload.messages[payload.messages.length - 1].content}` };
    },
  },
};
const handler = createWorkerHandler(bytes);

const health = await (await handler.fetch(new Request("https://liate.local/"), mockEnv)).json();
assert.equal(health.graph_status, "CLEAN");
assert.equal(health.wasm_imports, 0);

// Google A2A v1.0 Agent Card
const card = await (await handler.fetch(new Request("https://liate.local/.well-known/agent-card.json"), mockEnv)).json();
assert.equal(card.name, "liate-heart");
assert.equal(card.capabilities.extendedAgentCard, false);
assert.equal(card.supportedInterfaces.length, 2);
assert.equal(card.supportedInterfaces[0].protocolBinding, "JSONRPC");
assert.equal(card.supportedInterfaces[0].protocolVersion, "1.0");
assert.equal(card.supportedInterfaces[0].url, "https://liate.local/a2a");
assert.equal(card.supportedInterfaces[1].protocolBinding, "HTTP+JSON");
assert.equal(card.supportedInterfaces[1].url, "https://liate.local/v1/message:send");

// Google A2A v1.0 JSON-RPC message/send
const a2aOk = await (await handler.fetch(
  new Request("https://liate.local/a2a", {
    method: "POST",
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "r1",
      method: "message/send",
      params: { message: { messageId: "m1", role: "user", parts: [{ kind: "text", text: "ping a2a" }] } },
    }),
  }),
  mockEnv,
)).json();
assert.equal(a2aOk.result.status.state, "completed");
assert.equal(a2aOk.result.status.message.parts[0].text, "echo:ping a2a");
assert.equal(aiCalls, 1);

// Google A2A v1.0 blocks secret before AI call
const a2aBlocked = await handler.fetch(
  new Request("https://liate.local/a2a", {
    method: "POST",
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "r2",
      method: "message/send",
      params: { message: { parts: [{ text: "leak sk-live-999" }] } },
    }),
  }),
  mockEnv,
);
assert.equal(a2aBlocked.status, 403);
assert.equal(aiCalls, 1);

// Headless REST /agents/:id/run
const agentRun = await (await handler.fetch(
  new Request("https://liate.local/agents/triage/run", {
    method: "POST",
    body: JSON.stringify({ prompt: "triage issue #42" }),
  }),
  mockEnv,
)).json();
assert.equal(agentRun.agent, "triage");
assert.equal(aiCalls, 2);

// Headless MCP 2026-07-28 /agents/:id/mcp
const mcpList = await (await handler.fetch(
  new Request("https://liate.local/agents/triage/mcp", {
    method: "POST",
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  }),
  mockEnv,
)).json();
assert.equal(mcpList.result.tools.length, 3);

const mcpCall = await (await handler.fetch(
  new Request("https://liate.local/agents/triage/mcp", {
    method: "POST",
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "liate_om_redact", arguments: { text: "Bearer abcdefgh12345678" } },
    }),
  }),
  mockEnv,
)).json();
assert.ok(!mcpCall.result.content[0].text.includes("abcdefgh12345678"));

// REST CRUD: /v1/agents, /v1/skills, /v1/mcp
const badAgent = await handler.fetch(
  new Request("https://liate.local/v1/agents", { method: "POST", body: JSON.stringify({ name: "liate" }) }),
  mockEnv,
);
assert.equal(badAgent.status, 400);

const createdAgent = await handler.fetch(
  new Request("https://liate.local/v1/agents", {
    method: "POST",
    body: JSON.stringify({ name: "triage", model: "cloudflare/auto", intent: "Triage issues." }),
  }),
  mockEnv,
);
assert.equal(createdAgent.status, 201);
const listedAgents = await (await handler.fetch(new Request("https://liate.local/v1/agents"), mockEnv)).json();
assert.equal(listedAgents.agents.length, 1);
const delAgent = await handler.fetch(new Request("https://liate.local/v1/agents/triage", { method: "DELETE" }), mockEnv);
assert.equal(delAgent.status, 200);

const createdSkill = await handler.fetch(
  new Request("https://liate.local/v1/skills", {
    method: "POST",
    body: JSON.stringify({ id: "owner/repo/demo", content: "# Demo Skill\nBe concise." }),
  }),
  mockEnv,
);
assert.equal(createdSkill.status, 201);
const gotSkill = await (await handler.fetch(new Request("https://liate.local/v1/skills/owner%2Frepo%2Fdemo"), mockEnv)).json();
assert.ok(gotSkill.content.includes("Demo Skill"));
const delSkill = await handler.fetch(new Request("https://liate.local/v1/skills/owner%2Frepo%2Fdemo", { method: "DELETE" }), mockEnv);
assert.equal(delSkill.status, 200);

const createdMcp = await handler.fetch(
  new Request("https://liate.local/v1/mcp", {
    method: "POST",
    body: JSON.stringify({ name: "time-srv", config: { transport: "stdio", command: "uvx", args: ["mcp-server-time"] } }),
  }),
  mockEnv,
);
assert.equal(createdMcp.status, 201);
const gotMcp = await (await handler.fetch(new Request("https://liate.local/v1/mcp/time-srv"), mockEnv)).json();
assert.equal(gotMcp.config.command, "uvx");
const delMcp = await handler.fetch(new Request("https://liate.local/v1/mcp/time-srv", { method: "DELETE" }), mockEnv);
assert.equal(delMcp.status, 200);

// RFC 9728 OAuth 2.1 Protected Resource Metadata + 401 Bearer challenge
const oauthMeta = await (await handler.fetch(new Request("https://liate.local/.well-known/oauth-protected-resource"), mockEnv)).json();
assert.equal(oauthMeta.resource, "https://liate.local");
assert.deepEqual(oauthMeta.bearer_methods_supported, ["header"]);

const authEnv = { ...mockEnv, MCP_AUTH_TOKEN: "tok-test-123" };
const deniedMcp = await handler.fetch(
  new Request("https://liate.local/agents/heart/mcp", {
    method: "POST",
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  }),
  authEnv,
);
assert.equal(deniedMcp.status, 401);
assert.ok((deniedMcp.headers.get("WWW-Authenticate") || "").includes("oauth-protected-resource"));

const allowedMcp = await handler.fetch(
  new Request("https://liate.local/agents/heart/mcp", {
    method: "POST",
    headers: { Authorization: "Bearer tok-test-123" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  }),
  authEnv,
);
assert.equal(allowedMcp.status, 200);

// Default heart agent present when store is empty
const defaultAgents = await (await handler.fetch(new Request("https://liate.local/v1/agents"), mockEnv)).json();
assert.equal(defaultAgents.agents.length, 1);
assert.equal(defaultAgents.agents[0].name, "liate-heart");

// Studio `/api/*` bridge routes + keys-only Vault + SSRF protection + Workers Assets SPA serving
const studioHealth = await (await handler.fetch(new Request("https://liate.local/api/health"), mockEnv)).json();
assert.equal(studioHealth.studio.name, "liate-studio");
assert.equal(studioHealth.runtime.protocol, "liate.blood");
assert.equal(studioHealth.runtime.wasm_imports, 0);
assert.equal(studioHealth.runtime.graph_status, "CLEAN");

const studioModels = await (await handler.fetch(new Request("https://liate.local/api/models"), mockEnv)).json();
assert.equal(studioModels.ok, true);
assert.ok(studioModels.count >= 4);

const studioAgents = await (await handler.fetch(new Request("https://liate.local/api/agents"), mockEnv)).json();
assert.equal(studioAgents.ok, true);
assert.equal(studioAgents.agents[0].name, "liate-heart");

const studioRun = await (await handler.fetch(
  new Request("https://liate.local/api/run", {
    method: "POST",
    body: JSON.stringify({ prompt: "hello ade studio" }),
  }),
  mockEnv,
)).json();
assert.equal(studioRun.ok, true);
assert.equal(studioRun.output.response, "echo:hello ade studio");

// Keys-only Vault never echoes secret values back
const vaultSet = await (await handler.fetch(
  new Request("https://liate.local/api/env", {
    method: "POST",
    body: JSON.stringify({ key: "SARVAM_API_KEY", value: "sk_live_never_echo_this" }),
  }),
  mockEnv,
)).json();
assert.equal(vaultSet.ok, true);
assert.deepEqual(vaultSet.keys, ["SARVAM_API_KEY"]);
const vaultGetText = await (await handler.fetch(new Request("https://liate.local/api/env"), mockEnv)).text();
assert.ok(!vaultGetText.includes("sk_live_never_echo_this"));
await handler.fetch(new Request("https://liate.local/api/env/SARVAM_API_KEY", { method: "DELETE" }), mockEnv);

// Studio MCP + Skills CRUD
const apiMcpPost = await (await handler.fetch(
  new Request("https://liate.local/api/mcp", {
    method: "POST",
    body: JSON.stringify({ name: "exa", url: "https://mcp.exa.ai/mcp" }),
  }),
  mockEnv,
)).json();
assert.equal(apiMcpPost.ok, true);
assert.equal(apiMcpPost.count, 1);
await handler.fetch(new Request("https://liate.local/api/mcp/exa", { method: "DELETE" }), mockEnv);

const apiSkillSave = await (await handler.fetch(
  new Request("https://liate.local/api/skills/save", {
    method: "POST",
    body: JSON.stringify({ skillId: "demo-skill", content: "# Demo\nHello" }),
  }),
  mockEnv,
)).json();
assert.equal(apiSkillSave.ok, true);
const apiSkillList = await (await handler.fetch(new Request("https://liate.local/api/skills/installed"), mockEnv)).json();
assert.equal(apiSkillList.count, 1);
await handler.fetch(new Request("https://liate.local/api/skills/demo-skill", { method: "DELETE" }), mockEnv);

// SSRF guard blocks localhost & metadata endpoints on /api/a2a/discover and /api/a2a/send
for (const badUrl of ["http://127.0.0.1:8080", "http://169.254.169.254/latest/meta-data", "http://localhost:3000", "http://[::1]:7071"]) {
  const blockedDisc = await handler.fetch(
    new Request("https://liate.local/api/a2a/discover", { method: "POST", body: JSON.stringify({ url: badUrl }) }),
    mockEnv,
  );
  assert.equal(blockedDisc.status, 400, `expected SSRF block for ${badUrl}`);
}

// Workers Assets SPA fallback serves Studio HTML on GET / when env.ASSETS is bound
const assetsEnv = {
  ...mockEnv,
  ASSETS: {
    async fetch(req) {
      return new Response("<!doctype html><html><body>liate-ade-studio</body></html>", {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    },
  },
};
const spaHtml = await (await handler.fetch(new Request("https://liate.local/"), assetsEnv)).text();
assert.ok(spaHtml.includes("liate-ade-studio"));

// API-only /api/health still returns JSON when env.ASSETS is bound
const healthWithAssets = await (await handler.fetch(new Request("https://liate.local/api/health"), assetsEnv)).json();
assert.equal(healthWithAssets.runtime.protocol, "liate.blood");

console.log("ok: Cloudflare Worker + ADE Studio + liate.wasm smoke test passed (0 host imports, /api/* bridge, keys-only Vault, SSRF guard, Workers Assets SPA, OAuth RFC 9728, A2A v1.0, MCP 2026-07-28, AUM/OM verified)");

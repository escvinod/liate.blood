---
name: liate
description: A code-first AI agent studio written in Blood (`v0.6.1`) — build, verify, and deploy 5-layer LIATE agents (llm, integration, agent, tools, environment) with zero-import Wasm and the dark-mode Studio (`toolchain: "0.0.28"`).
---

# LIATE

**A code-first AI agent studio written in [Blood](https://github.com/anomalyco/blood).**  
**L·I·A·T·E:** LLM · Integration · Agent · Tools · Environment — Liate 2027 (`v0.6.1`, ReWritten in Blood) with a `268.9 KiB` raw / `97.5 KiB` gz zero-import Wasm core (`studio/engine/liate.wasm`), dark-mode Studio (`studio/`), and 5 curated showcase agents (`hub/agents/*/agent.json`).

## Mental Model (5-Layer LIATE Spine)

Every agent declares 5 lowercase layers (`llm`, `integration`, `agent`, `tools`, `environment`):

1. `pub fn llm() -> liate.llm.Spec` — budgets and named models using `liate.llm.MODEL_AUTO` (`"auto"`) and `api_key_env` (never literal secrets)
2. `pub fn integration() -> liate.integration.Integrations` — memory, knowledge, and context sources
3. `pub fn agent() -> liate.agent.Agent` — identity (`name`, `.with_version(...)`), instructions, guardrails (`.BlockSecrets`, `.MaxChars`, `.RedactEmailHint`, `.approve_tool`), and bounded graph (`to_mermaid()`)
4. `pub fn tools() -> liate.tools.Registry` — `.add_builtin(...)`, `.mcp_stdio(...)` (native only), `.add_mcp_http(...)` (native + Cloudflare), `.add_worker_binding(...)`
5. `pub fn environment() -> liate.environment.Environment` — deny-by-default `.sandbox()`, `.cloudflare()`, `.replay(...)` with explicit `.allow_read(...)`, `.allow_write(...)`, and `.allow_host(...)`

## Authoring Rules

- **Individual agent files:** `agent.json`, `<agent_name>.json`, `agent.blood`, or `<agent_name>.blood`. Root `liate.json` is reserved strictly for multi-agent deploy manifests.
- **Dynamic models only:** use `liate.llm.ModelSpec.cloudflare("primary", liate.llm.MODEL_AUTO)` or `liate.llm.ModelSpec.sarvam("primary", liate.llm.MODEL_AUTO)`.
- **Env placeholders:** use `$VAR` in JSON or raw strings `r"https://host/mcp?apiKey=${MY_KEY}"` in Blood.
- **Allow every HTTP host:** add `.allow_host("<host>")` in `environment()` for both LLM and HTTP MCP endpoints.
- **Blood `0.0.28` syntax:** explicit `pub`/`priv`, plain `let` (no `let mut`), no trailing `;`, leading-dot variants (`.Some`, `.None`, `.Ok`, `.Err`), `//` comments only.
- **TLS safety:** never use unaudited Blood `pkg/tls`; use OS `curl` locally and Cloudflare Workers `fetch()` at the edge.

## Workflow

```sh
# 1. Verify Engine & Wasm
blood check
blood lint
blood test --engine vm
blood build liate.wasm.root -o target/liate.wasm --emit cdylib --target wasm32-unknown-unknown
node targets/cloudflare/smoke.mjs

# 2. Run Studio locally
cd studio && bun install && bun run dev

# 3. Deploy Engine + Studio to Cloudflare Workers
cd targets/cloudflare && npx wrangler deploy
```

---
name: liate
description: A code-first AI agent studio written in Blood (`v0.6.1`) — build, verify, run, replay, and test 5-layer LIATE agents (llm, integration, agent, tools, environment) with zero-import Wasm and a 2.02 MiB CLI + 40-tool MCP server (`toolchain: "0.0.28"`).
---

# LIATE

**A code-first AI agent studio written in Blood.**  
**L·I·A·T·E:** LLM · Integration · Agent · Tools · Environment — Liate 2027 (`v0.6.1`, ReWritten in Blood) with a `268.9 KiB` zero-import Wasm core (`target/liate.wasm`) and a `2.02 MiB` native CLI + 40-tool MCP server (`target/liate.exe`).

## Mental Model (5-Layer LIATE Spine)

Every agent exposes 5 lowercase functions in `agent.blood`:

1. `pub fn llm() -> liate.llm.Spec` — budgets and named models using `liate.llm.MODEL_AUTO` (`"auto"`) and `api_key_env` (never literal secrets)
2. `pub fn integration() -> liate.integration.Integrations` — memory, knowledge, and context sources
3. `pub fn agent() -> liate.agent.Agent` — identity (`name`, `.with_version(...)`), instructions, guardrails (`.BlockSecrets`, `.MaxChars`, `.RedactEmailHint`, `.approve_tool`), and bounded graph (`to_mermaid()`)
4. `pub fn tools() -> liate.tools.Registry` — `.add_builtin(...)`, `.mcp_stdio(...)` (native only), `.add_mcp_http(...)` (native + Cloudflare), `.add_worker_binding(...)`
5. `pub fn environment() -> liate.environment.Environment` — deny-by-default `.sandbox()`, `.cloudflare()`, `.replay(...)` with explicit `.allow_read(...)`, `.allow_write(...)`, and `.allow_host(...)`

## Authoring Rules

- **Dynamic models only:** use `liate.llm.ModelSpec.cloudflare("primary", liate.llm.MODEL_AUTO)` or `liate.llm.ModelSpec.sarvam("primary", liate.llm.MODEL_AUTO)` (cached at `~/.liate/models.json`).
- **Env placeholders in URLs:** use Blood raw strings `r"https://host/mcp?apiKey=${MY_KEY}"`. `liate.exe` expands in memory and strips queries/fragments via `sanitize_endpoint`.
- **Allow every HTTP host:** add `.allow_host("<host>")` in `environment()` for both LLM and HTTP MCP endpoints.
- **Blood `0.0.28` syntax:** explicit `pub`/`priv`, plain `let` (no `let mut`), no trailing `;`, leading-dot variants (`.Some`, `.None`, `.Ok`, `.Err`), `//` comments only.
- **TLS safety:** never use unaudited Blood `pkg/tls`; use system `curl` locally and Cloudflare `fetch()` at the edge.

## Workflow

```sh
blood check
blood lint
blood test --engine vm
blood build liate.wasm.root -o target/liate.wasm --emit cdylib --target wasm32-unknown-unknown
node targets/cloudflare/smoke.mjs
blood build liate_cli.main -o target/liate.exe

./target/liate.exe check    examples/repo_analyst/agent.blood
./target/liate.exe graph    examples/repo_analyst/agent.blood
./target/liate.exe models   lab/cf.blood [--refresh]
./target/liate.exe run      lab/cf.blood --input "What is the time in UTC?" [--model <id>] [--trace <path>]
./target/liate.exe mcp-call lab/mail.blood mail tools/list '{}'
./target/liate.exe replay   target/traces/cf-agent.jsonl
./target/liate.exe cache    [clear]
./target/liate.exe mcp      # built-in Blood mcp.stdio server
```

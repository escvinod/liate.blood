# Security Model

LIATE keeps its pure Blood core (`src/`, `wasm/`) strictly `caps: []`, zero `unsafe`, and zero unaudited `pkg/tls`.

## Core Boundaries

1. **No hardcoded secrets:** `agent.blood` stores environment-variable names (`api_key_env`) or raw placeholders (`r"https://host/mcp?apiKey=${KEY}"`). `.env` and `.env.*` are gitignored.
2. **TLS safety:** Blood `0.0.28`'s `pkg/tls` and `std.crypto` are unaudited and **never** imported anywhere in LIATE:
   - Local CLI uses system **`curl`** (OS TLS trust store).
   - Edge deployment uses Cloudflare Workers' audited **`fetch()`** TLS.
3. **URL sanitization:** `sanitize_endpoint` strips `?query` and `#fragment` components so API keys in URLs never leak into logs or error previews.
4. **Secret-marker guardrails:** `src/agent/guardrails.blood` (shared by pure Blood, Wasm, and native CLI) blocks `sk-`, `AKIA`, `ghp_`, `am_us_inbox_`, and `PRIVATE KEY`.
5. **Path traversal & `net_allow` enforcement:**
   - `instructions` resolution rejects `..`, absolute paths, and `.env`/`.env.*`.
   - `Environment` starts deny-by-default (`fs_read`, `fs_write`, `net_allow` empty) and blocks `..`.
   - `verify_manifest` and `cmd_run` / `cmd_mcp_call` enforce `environment.net_allow` on both LLM hosts and HTTP MCP hosts.
6. **Least-privilege tool grants & linear approval tokens:**
   - Nodes only invoke tools matching their grant list (`exact` or `prefix.*`).
   - `McpStdio` is refused on `.CloudflareWorker` in both pure Blood and `liate.wasm`.
   - `ApprovalToken` is a `linear struct` — the compiler forbids duplicating or silently dropping human approval.
   - `human_approval_tools` never auto-recover in `run_react_node`.
7. **Large payload safety:** `http_post_json` writes JSON bodies to a temporary file passed via `curl --data-binary @<tmp>` and cleans it up with `defer`, avoiding Windows 32 KB command-line truncation.

## Known Operational Notes

- `.env` lookup walks up to 6 parent directories from the agent file. Avoid placing untrusted agents beneath a directory holding unrelated secrets.
- Output secret scanning (`.on_output(.BlockSecrets)`) is opt-in per agent.
- `cli/spec.blood` is a structured parser for the 5 LIATE sections, not the full Blood compiler AST.
- Blood `0.0.28` is pre-alpha with no backward-compatibility guarantee before `1.0`.

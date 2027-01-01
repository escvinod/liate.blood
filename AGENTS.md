# LIATE — Agent Guidelines

A code-first AI agent studio written in Blood — Liate 2027 (`v0.6.1`, ReWritten in Blood). Powered by [Blood](https://github.com/anomalyco/blood) (`toolchain: "0.0.28"`) around the 5-layer **LIATE** model (`llm`, `integration`, `agent`, `tools`, `environment`), with:
- Pure `caps: []` core (`src/`)
- Freestanding zero-import `.wasm` core (`wasm/` → `target/liate.wasm`)
- Modular pure-Blood native CLI, `curl` OS-TLS HTTPS client, full-duplex `std.sys.spawn_io` MCP `2026-07-28` client, and built-in `mcp.stdio` server (`cli/` → `target/liate.exe`)

Zero Rust, zero `unsafe`, zero hardcoded AI models, zero unaudited `pkg/tls`.

## Architecture (LIATE Spine & Strict DAG)

Every agent file (`<agent_name>.blood`, `agent.blood`, `<agent_name>.json`, or `agent.json` — **never** `liate.json`, which is strictly the root multi-agent deploy manifest) reads top-to-bottom as:

```text
llm  ->  integration  ->  agent  ->  tools  ->  environment
```

`src/package.blood` enforces the compile-time DAG:

```text
llm, integration, environment  <  tools  <  agent  <  aum  <  om  <  tests
```

Never import or depend upward from a lower batch. Keep CLI module names short and lowercase (`cli/liate.blood`, `cli/spec.blood`, `cli/http_client.blood`, `cli/integration.blood`, `cli/runner.blood`, `cli/mcp_server.blood`).

## Verification Gate

```powershell
blood check
blood lint
blood test --engine vm
blood build liate.wasm.root -o target/liate.wasm --emit cdylib --target wasm32-unknown-unknown
node targets/cloudflare/smoke.mjs
blood build liate_cli.main -o target/liate.exe
```

## Core Rules

- **Pure core:** `src/` and `wasm/` stay `caps: []`, zero `unsafe`, zero C shims, zero `pkg/tls`.
- **Clean lowercase naming:** `llm`, `integration`, `agent`, `tools`, `environment`.
- **Blood `0.0.28` conventions:** explicit `pub`/`priv`, plain `let` (no `let mut`), no trailing `;`, `//` comments only. Keep `blood-lint.json` at `{"lexicon": true, "allow": []}` (`0` findings).
- **No hardcoded secrets or models:** use `api_key_env`, raw strings `r"...${ENV_VAR}"` for URL placeholders, and `liate.llm.MODEL_AUTO` (`"auto"`). Never print, cache, or commit `.env` values. Never guess vendors from hardcoded individual model names.
- **Security invariants:**
  - Keep secret-marker blocking aligned between `src/agent/guardrails.blood` and `src/om/redact.blood` (`sk-`, `sk_`, `AKIA`, `AIza`, `ghp_`, `cfat_`, `nt_live_`, `nsk_live_`, `vck_`, `msk-`, `am_us_inbox_`, `PRIVATE KEY`).
  - Keep `instructions`, `integration.knowledge`, and `agent.skills` resolution confined to `base_dir` (segment-based `..` check, reject absolute paths and `.env`/`.env.*`).
  - Enforce boundary-aware FS allowlists and case-insensitive `environment.net_allow` / `allow_hosts` on both LLM endpoints and HTTP MCP endpoints.
  - Strip query/fragment strings before caching HTTP MCP endpoints (`sanitize_endpoint`).
  - Never auto-recover `human_approval_tools` inside the ReAct loop.
- **TLS safety:** never use unaudited Blood `pkg/tls`; use system `curl` (OS TLS, with `--ssl-revoke-best-effort` retry only on Windows Schannel `CRYPT_E_REVOCATION_OFFLINE`) locally and Cloudflare Workers' audited `fetch()` TLS at the edge.

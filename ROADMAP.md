# Liate 2027 (`v0.6.1`) — Execution Roadmap

> **Repo:** `escvinod/liate.blood` · **Founder:** Esc Vinod (Bengaluru, India)  
> **Tagline:** **A code-first AI agent studio written in Blood** (1-click Cloudflare workspace for headless AI agents)  
> **Release:** `v0.6.1` — **Liate 2027 ReWritten in Blood** (previous C++23 + Rust release tagged at `v0.6.0`)  
> **Programs:** Sarvam AI Startup Program · Exa.ai Startup Program · Mintlify OSS Program  
> **Target:** First 1,000 GitHub stars · 100+ verified **Agents on Board** (`#1 ADE`..`#100+`) · Real user traction for Grayscale VC

---

## 1. Locked Positioning & Product Decisions

Everything below is **final** — do not re-debate before shipping.

- **Front Door (90% of pitch):** Dark-mode **ADE Workspace** for headless AI agents — 1-click **Cloudflare self-host**, live **Agent Page**, **shareable read-only URLs** for clients, zero desktop installer required on Day 1.
- **Engine Underneath (10% proof badge):** Pure Blood `0.0.28` (`caps: []`, `0` unsafe, `0` WASM host imports, OS `curl` locally / Cloudflare `fetch()` at the edge — zero unaudited `pkg/tls`).
- **5-Layer Spec (`L·I·A·T·E`):** `llm` · `integration` · `agent` · `tools` · `environment` (wraps the classic `A·T·E` triad with Model + Identity/Memory in 5 lines).
- **Theme:** **Dark mode only.** (Day mode permanently removed.)
- **No Desktop App on Day 1:** Skip Wails v3, Rune, and Electron. Revisit only after real user demand.
- **No Telemetry / No Phone-Home:** Opt-in **`Claim ADE #N · Agent on Board`** badge (`#1 ADE`, `#299 ADE`, `#1000 ADE`) + optional `liate.dev/deploy` redirect click counter + GitHub forks/stars.
- **Local Companion (Not a Desktop GUI):** Optional `127.0.0.1:7071` pairing bridge via `liate.exe` (`2.02 MiB`) unlocks local `finger-agent` hardware & `uvx`/`npx` `stdio` MCP right inside the same browser Agent Page.
- **Multi-Agent Engine URL:** The deployed `https://<name>.workers.dev` URL *is* the full Liate Engine (`/` Studio, `/agents/:id` Agent Page, `POST /run`, `POST /agents/:id/run`, `/api/models`, `/a2a`, `/agents/:id/mcp`). `cf-agent` is simply Starter Agent #1.
- **Bring Your Own Agent (BYOA via A2A v1.0):** Any existing agent built in **Mastra, Vercel Eve, LangGraph, CrewAI, Google ADK, or custom backends** plugs straight into Liate ADE via `/.well-known/agent-card.json` — instant dark-mode **Agent Page**, live JSON-RPC `Trace`, Vault auth headers, and **1-click shareable client link** with zero rewrite. (Turns competitors into top-of-funnel.)
- **`liate.cpp` Status:** Kept parked (do not delete) as proof of spec portability and future enterprise/on-prem/DLL embedding lane.

---

## 2. Verified Baseline Receipts (Measured 2027-01-01 / 2027-01-02)

Host: `13th Gen Intel i5-13500H` (16 CPUs) · Windows 11 · Node `v26.13.0` (excludes LLM API latency)

| Metric | `liate.blood` (`0.0.28`) | `liate.cpp` (C++23 + Rust) | Margin |
| --- | --- | --- | --- |
| `liate.exe` raw / gzip | `2.02 MiB` (`2,122,240 B`) / `1.01 MiB` | `10.15 MiB` (`10,646,528 B`) / `4.39 MiB` | `5.02x` smaller |
| `liate.wasm` raw / gzip (`0` imports) | `268.9 KiB` (`275,357 B`) / `97.5 KiB` (`99,818 B`) | `1,001.8 KiB` (`1,025,884 B`) / `336.2 KiB`* | `3.73x` smaller |
| Core + CLI source | `45` files · `376.4 KB` · `10,462` lines | `54` files · `635.8 KB` · `18,095` lines | `41%` smaller |
| Cold `aum-check` vs `parse` (median, `n=20`) | `53.34 ms` | `68.33 ms` | `1.28x` faster |
| Cold `aum-plan` vs `dag` (median, `n=20`) | `54.65 ms` | `69.11 ms` | `1.26x` faster |
| Cold `a2a-card` vs `card` (median, `n=20`) | `54.45 ms` | `69.00 ms` | `1.27x` faster |
| MCP `stdio` handshake (median, `n=12`) | `51.69 ms` · `40` tools | `60.04 ms` · `6` tools | `1.16x` faster · `6.7x` tools |
| Wasm `aum_parse` / `aum_validate_dag` | `44.81` / `29.53 us/op` | `126.27` / `44.12 us/op`* | `2.82x` / `1.49x` faster |
| Wasm `om_redact` / `om_extract_json` | `19.82` / `6.14 us/op` | `19.92` / `6.62 us/op`* | `1.01x` / `1.08x` faster |

*\*`liate.cpp`'s `liate.wasm` is the prebuilt Rust WASM core retained in that repo.*

### Already Completed
- `src/agent/a2a.blood`: official A2A v1.0 `supportedInterfaces` (`JSONRPC` `/a2a` + `HTTP+JSON` `/v1/message:send`) + `extendedAgentCard: false`
- `src/om/redact.blood` & `src/agent/guardrails.blood`: `AIza` prefix masking + `pub is_sensitive_key`
- `src/om/harness.blood`: non-secret env keys (e.g. `"target": "cloudflare-workers"`) no longer over-redacted
- `targets/cloudflare/`: dark-mode Studio staged (`44` files, `4.93 MB`, zero `*.js.map`, zero `3.4 MB` `logo.png`), `[assets]` configured in `wrangler.toml`, `/api/*` bridge + SSRF guard + keys-only Vault wired in `worker.mjs`
- Verification gate green: `blood check`, `blood lint` (`0` findings), `40/40` VM tests, `node targets/cloudflare/smoke.mjs` passed
- Frontier lines updated across `README.md`, `AGENTS.md`, `SKILL.md`, `LIATE_JSON.md`, CLI, WASM, and Worker

---

## 3. Tomorrow's 1-Day Sprint Plan (Ship Everything Tomorrow)

### Block 1 — Multi-Agent Engine & Live Cloudflare Models (`targets/cloudflare/worker.mjs`)
- Replace the 4-model hardcoded `EDGE_MODELS` array with:
  - Live Cloudflare Workers AI model discovery (`/accounts/{account_id}/ai/models/search`) when `$CLOUDFLARE_API_TOKEN` + account ID are present in Vault/env
  - Clean cached fallback list of free Workers AI models when no token is configured yet
  - Dynamic pass-through for BYO provider keys in Vault (Sarvam, OpenRouter, Vercel AI Gateway, Neon AI Gateway, OpenAI, Anthropic, Groq)
- Ensure `POST /run` and `POST /agents/:id/run` load the target agent's `L·I·A·T·E` spec from KV/memory store and execute on the single Worker.
- Add `GET /agents/:id` read-only Agent Page share route (strictly hides Vault, edit controls, and write tokens).
- Verify **BYOA via A2A v1.0** import flow (`/api/a2a/discover` + `/api/a2a/send`) end-to-end against **Vercel Eve** (`me-agent`), **Mastra**, and any `/.well-known/agent-card.json` endpoint — one-click shareable client link with zero rewrite.

### Block 2 — Starter Agent #1: `cf-agent` + Owner/Share Safety
- Pre-load `cf-agent` as Agent #1 on a fresh Worker deploy:
  - `L`: free Cloudflare Workers AI binding (`cloudflare/auto`)
  - `I`: Cloudflare FDE ops instructions + session memory
  - `A`: `cf-agent` with expandable JSON-RPC `Trace`
  - `T`: Cloudflare's official remote HTTP MCP server (Docs MCP works at second zero; live account tools unlock when connected via OAuth / scoped `$CLOUDFLARE_API_TOKEN`)
  - `E`: read-only tools run immediately (`show projects`, `list Workers`, `list D1/KV`); write/destructive tools (`create project`, `delete`, `edit DNS`) require explicit **Approve / Cancel** gate
- Owner access (Cloudflare OAuth / `OWNER_TOKEN` secret) gates editing, Vault, MCP writes, and account-scoped `cf-agent` calls.
- Public share links (`/agents/:id`) serve strictly read-only spec + `SKILL.md` + saved trace (or safe public non-account agents).

### Block 3 — `liate.dev` Counter + Opt-In `Claim ADE #N · Agent on Board`
- Implement zero-telemetry endpoints on `liate.dev`:
  - `GET /deploy` -> increments `deploy_clicks`, `302` redirects to official Cloudflare Deploy URL
  - `POST /api/ade/claim` -> opt-in badge minting returning `{ "number": N, "badge": "ADE #N · Agent on Board" }`
  - `GET /badge/:n` -> crisp dark-mode SVG badge (`ADE #N · Agent on Board`) for GitHub READMEs
  - Live hero counter on `liate.dev`: **`N Agents on Board`**
- Add dark-mode **`Claim ADE #N`** button on the Studio first-run welcome card (works 100% standalone if skipped).
- Full custom domain support (badge and count stay intact when users map `agents.client.com`).

### Block 4 — Local Companion Bridge + `liate onboard` (`cli/liate.blood`)
- Add `liate dev` and `liate local` pairing mode in `cli/liate.blood` (strictly bound to `127.0.0.1:7071`):
  - One-time pairing token printed in terminal (`https://<your-ade>/?pair=<token>`)
  - CORS restricted to paired Studio origin + `Access-Control-Allow-Private-Network: true`
  - Unlocks local `uvx` / `npx` `stdio` MCP servers, local Ollama, and local hardware agents (`finger-agent`) directly inside the same browser Agent Page
  - Never exposed to shared read-only client links
- Add `liate onboard` CLI command: Cloudflare OAuth login -> optional `#N` claim (`liate-ade-<N>`) -> deploy `targets/cloudflare/` -> print live `https://liate-ade-<N>.<subdomain>.workers.dev` URL.

### Block 5 — Live Dogfood Deploy (`ADE #1`) & Verification
- Run `wrangler dev` locally against `targets/cloudflare/public/` + `liate.wasm` + Workers AI.
- Deploy live dogfood instance (**`ADE #1 · Agent on Board`**).
- Verify end-to-end in browser: dark-mode ADE loads -> `cf-agent` runs *"show my Workers"* -> live `Trace` renders -> Approve/Cancel gate verified -> incognito read-only Share URL verified -> `127.0.0.1` pairing bridge verified with `uvx`/`npx` or `finger-agent`.

### Block 6 — Launch Pack (Same Day)
- Record crisp **20-second inline MP4 demo** (dark mode, silent): Deploy -> `cf-agent` lists real Cloudflare projects -> Approve/Cancel KV create -> Share URL + `ADE #1 · Agent on Board` badge.
- Update `escvinod/liate.blood` GitHub README, description, topics (`ade`, `ai-agents`, `headless-agents`, `cloudflare-workers`, `mcp`, `a2a`, `blood-lang`, `fde`), and **`0 telemetry · 0 phone-home`** badge.
- Update `liate.dev` landing hero (`A code-first AI agent studio written in Blood`, inline video, `Deploy to Cloudflare (Free)`, `N Agents on Board` counter, Sarvam AI / Exa.ai / Mintlify OSS strip).
- Open PR to `hashgraph-online/awesome-blood` + publish launch posts (X thread, Show HN, Reddit, Blood Discord, Bengaluru FDE outreach).

---

## 4. Post-Launch Phases (After Tomorrow's Ship)

- **Phase 2:** 1-click **Vercel** self-host via MCP OAuth 2.1 (AI Gateway, Sandbox, Web Search).
- **Phase 3 (Monetization on `liate.dev`):** Paid Team / Org Workspaces — shared private collections, Team Vault, RBAC, persistent traces, multi-client isolation (1 isolated engine per client), vanity `ade-<N>.liate.dev` / `liate.dev/@handle`.
- **Optional Side-Drop:** Tiny pure-Blood `pkg/ui` or `anomalyco/rune` companion quick-runner (only after core web ADE hits traction).

---

## 5. 3 Quick Decisions to Answer Tomorrow Morning (Start Immediately)

1. **`cf-agent` initial Cloudflare auth:** Scoped `$CLOUDFLARE_API_TOKEN` in Vault first + OAuth 2.1 button second (fastest), or OAuth 2.1 directly on Day 1?
2. **Default fresh-deploy visibility:** Owner passcode gate on first open, or open until the user sets `OWNER_TOKEN`?
3. **Final repo rename confirmation:** Ensure GitHub repo slug is `escvinod/liate.blood` before generating the official Cloudflare Deploy button URL and `awesome-blood` PR.

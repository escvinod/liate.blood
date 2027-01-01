# Liate Studio Roadmap — Open-Source Postman for the AI Agent Protocol Stack

> **Positioning:** **Liate Studio** is the open-source, Postman-grade workbench for the **AI Agent Protocol Stack** — build, inspect, test, and run agent-native protocols from one familiar 3-pane UI, backed by **`liate.cpp`** locally and your own cloud (**Cloudflare / Neon / Vercel**) in production.
>
> **Architecture:**
> - **Front Door (UI):** Familiar protocol switcher (`LAPI`, `MCP`, `A2A`, `UTCP`, `AG-UI`, `AHP`, `ACP`, `MCP-UI`, `MPP / x402`) — zero legacy REST-era bloat (`gRPC`, `MQTT`, `Kafka`, `Socket.IO`).
> - **Native Protocol & Executable Spec:** **`LAPI` (Liate API)** powered by **`liate.json`** (`L·I·A·T·E`: `llm` · `integration` · `agent` · `tools` · `environment`) + `liate.schema.json` — unlike OpenAPI, it *describes and executes* the agent.
> - **Open-Core Split:** Local **Liate Studio** is **MIT, offline-first, and login-free forever**. Hosted **`liate.dev/@`** embeds the exact same UI for team workspaces, encrypted Vault, shared Collections, routed BYOC URLs, and persistent observability.

---

## The 2026 AI Agent Protocol Stack

| Layer / Hop | Protocol | Origin / Backing | Role in Liate Studio |
| --- | --- | --- | --- |
| **Native Agent Protocol & Spec** | **`LAPI` *(Liate API)*** + **`liate.json` (`L·I·A·T·E`)** + **`SKILL.md`** | **Liate** / `skills.sh` | Native executable agent protocol (`POST /run`, `/stream`, `/resume`, plus stateless remote `/run` with inline `L·I·A·T·E` + `keys`) |
| **Tools & Data** *(Agent ↔ Tool)* | **MCP** *(Model Context Protocol)* | Anthropic / Linux Foundation | Server-based JSON-RPC (`stdio`, `http`, `sse`) for tools, resources, and prompts |
| **Direct Tool Calling** *(No Wrapper)* | **UTCP** *(Universal Tool Calling Protocol)* | Open Source (`utcp.io`) | JSON Manuals pointing directly at native HTTP/WS/CLI/OpenAPI endpoints — zero proxy wrapper server |
| **Agent Coordination** *(Agent ↔ Agent)* | **A2A** *(Agent2Agent)* | Google / Linux Foundation | Agent Cards (`/.well-known/agent-card.json`), task negotiation, and peer delegation |
| **Agent ↔ User Stream** *(UI Transport)* | **AG-UI** *(Agent-User Interaction)* | CopilotKit & partners | Standardized bi-directional SSE event stream (lifecycle, text deltas, tool calls, HITL approvals, JSON Patch state) |
| **Generative UI** *(Rendered Output)* | **MCP-UI** & **A2UI** | Microsoft/Shopify (`MCP-UI`), Google (`A2UI`) | Declarative interactive widgets/mini-apps returned alongside tool calls or JSONL streams |
| **1:1 Editor ↔ Agent** *(Dev Loop)* | **ACP** *(Agent Client Protocol)* | Zed & JetBrains | "LSP for coding agents" — 1-to-1 JSON-RPC over `stdio`/WS between editor and agent |
| **Multi-Client Host Sync** *(N:1 Sessions)* | **AHP** *(Agent Host Protocol)* | GitHub / Microsoft (`microsoft/agent-host-protocol`) | Authoritative session state tree with URI channels (`ahp-session:/<uuid>`), reducers, and `serverSeq` replay |
| **Machine Payments** *(HTTP `402`)* | **MPP** *(Machine Payments Protocol)* & **x402** | Stripe + Tempo (`MPP`), Coinbase / x402 Foundation (`x402`) | HTTP `402 Payment Required` inspector — **x402** for on-chain stablecoin micropayments, **MPP** for rail-agnostic sessions (fiat/cards/Lightning/stablecoins) |

---

## Phase 1 — Shipped & Verified Live

Everything below is implemented and verified working in `studio/` against both local **`liate.cpp` (`:7071`)** and production **Neon Functions (`https://agent.openliate.tech/run`)**:

- [x] **3-Pane Postman-Grade Workbench UI:** Resizable & collapsible Collections sidebar, multi-tab request bar, split `[L·I·A·T·E]` / `Payload | Headers | Auth | Params` editor, `Output | Trace | Raw JSON | Token Metrics` drawer, and right Inspector (`Skills | MCP | Spec | Code`).
- [x] **Universal Local + Production URL Bar:** Target local `liate.cpp` (`/agents/<slug>/run`, `/stream`) or paste any full production URL (e.g. `https://agent.openliate.tech/run`) directly; hides local prefix automatically and forwards `L·I·A·T·E` + inline HTTP/SSE MCP objects.
- [x] **Dynamic Live Model Discovery (`/api/models`):** Zero hardcoded dummy models — dynamically fetches and classifies `Text | Decision | STT | TTS | Voice | Vision | Embeddings` models across configured provider keys in `Liate/.env`, plus zero-restart per-request `modelTag`, `systemPrompt`, `temperature`, `maxTokens`, and `maxTurns` overrides in `liate.cpp`.
- [x] **Real Layer `[I]` Integration UI:** `memory` (`ephemeral`, `sessions/`, `sqlite://`, `libsql://`), `knowledge[]`, `context`, `agentId`, `email`, `state` JSON, and open custom connector keys (`github`, `repo`, `webhook`, `db`, `lib`).
- [x] **`skills.sh` (1.26M+ `SKILL.md`) Integration:** Live search, GitHub install into `.liate/skills/`, inline Write/Paste editor, modern pill toggles, `Edit`/delete, and live prompt injection verified in `Trace`.
- [x] **Multi-Transport MCP (`stdio` / `http` / `sse`):** Reads `Liate/.liate/mcp.json` (+ read-merge `~/.liate/liate_mcp.json`), supports `uvx`/`npx` `stdio`, Streamable `http`, and `sse`, inline `Test & Boot` probe, per-tool `tools/list` discovery with search & pill toggles, and `$VAR` secret expansion (verified live with `mcp-server-time` stdio and AgentMail HTTP MCP — 38 tools).
- [x] **Memory-Only On-the-Fly Keys (`[E] Env`):** Auto-suggests provider key name, password-masked with `Show`/`Hide`, sent as `keys` to remote URLs, and **never written to `liate.json` or `localStorage`**.
- [x] **Lossless 2-Way `liate.json` Sync:** Clicking any hub agent hydrates its real `hub/agents/<slug>/liate.json` from disk; editing blocks ↔ right-side CodeMirror `Spec` updates both ways live; **Save** writes cleanly back to disk preserving `$VAR` placeholders.
- [x] **Live Code Snippet Generator (`Code` tab):** Editable `cURL | TS SDK | Python | Fetch` snippets synced to the active endpoint (local or remote) and prompt.

---

## Phase 2 — Protocol Switcher & Next High-Leverage Protocols

**Goal:** Shift the front door from acronym-first to protocol-first (plain-English UI tabs, with `L·I·A·T·E` inside the `Agent` tab and `liate.json` `Spec`), and unlock the protocols already partially present in `liate.cpp`.

### 2.1 UX Polish Inside the Locked Shell
- [ ] **Markdown Rendering in `Output`:** Render formatted headings, bold text, lists, and fenced code blocks cleanly instead of raw markdown asterisks.
- [ ] **`+ New Tab` Protocol Switcher Dropdown:** Pick `LAPI` (Liate API), `Prompt`, `MCP`, `Skill`, `HTTP`, `A2A`, `UTCP`, `AG-UI`, `AHP`, `ACP`, or `MPP / x402` (with clean "Coming Soon" badges for Phase 3 protocols).
- [ ] **Plain-English Layer Labels:** Inside `LAPI` tabs, display `Model`, `Memory`, `Identity & Skills`, `Tools & MCP`, `Env & Keys` with subtle `L`/`I`/`A`/`T`/`E` tags pointing to `liate.json`.
- [ ] **Left Sidebar Sections:** `COLLECTIONS` (runnable requests) · `ENVIRONMENTS` (`Local :7071`, `agent.openliate.tech`, custom URLs) · `SPECS` (`liate.json` `ROOT` + `Lint` against `liate.schema.json`).
- [ ] **Cleanup & `StatusBar` Actions:** Remove unlinked `openliate.yaml` placeholder and stale `OpenLiate` UI copy; wire `Globals`, `Vault`, `Tools`, `Terminal`, and `Console` drawers.

### 2.2 Standalone Protocol Clients (Zero Backend Rewrite)
- [ ] **`A2A` Tab *(already served by `liate.cpp`)*:** Fetch and inspect `GET /.well-known/agent-card.json`, validate Agent Cards, and invoke `POST /a2a` tasks directly.
- [ ] **`MCP` Standalone Tab:** Connect to any `stdio` / `http` / `sse` server without creating an Agent — inspect `tools/list`, `resources/list`, and `prompts/list`, and run individual tool calls with JSON args & latency timing.
- [ ] **`Prompt` (LLM) Tab:** Direct single-turn or multi-turn prompt testing across all configured live models (split user/system prompt, zero agent config required).
- [ ] **`UTCP` Tab:** Paste/load any UTCP Manual or OpenAPI JSON URL, list direct native tool definitions, and call HTTP/CLI tools directly with zero MCP wrapper server.
- [ ] **`AG-UI` Stream Inspector:** Parse and render bi-directional AG-UI SSE event streams (`lifecycle`, `text delta`, `tool call`, `approval`, `JSON Patch` state diff) inside the bottom `Trace` / `Output` drawer.
- [ ] **`LAPI` Formal Open Spec:** Publish a standalone, versioned **LAPI (Liate API)** protocol specification covering request/response schemas, SSE events, HITL `/resume`, inline `keys`, and `liate.json` interoperability.
- [ ] **Native `skills` & Hot-Reload in `liate.cpp`:** Inject request `skills` into the system prompt in C++23 directly and optionally hot-reload modified `liate.json` files without restarting `liate_cpp.exe`.

---

## Phase 3 — Full Agent Protocol Stack & OSS Ecosystem

**Goal:** Become the default open-source inspector for every emerging AI agent standard — each protocol doubles as a self-contained community PR track.

- [ ] **`MCP-UI` & `A2UI` Preview Pane:** Sandboxed renderer inside `Output` for interactive tool widgets and declarative JSONL UI streams.
- [ ] **`ACP` Client Tab:** Connect to Zed/JetBrains-compatible coding agents over `stdio`/WebSocket JSON-RPC 2.0, inspect tool permission prompts, and stream turns.
- [ ] **`AHP` Session Inspector:** Connect to `ahp-session://` hosts, inspect live state tree channels, watch `serverSeq` action envelopes, and test disconnect/replay sync.
- [ ] **`MPP` & `x402` (`HTTP 402` Inspector):** Automatically detect `402 Payment Required` responses, decode pricing/recipient/rail headers (Stripe/Tempo **MPP** sessions & USDC **x402**), and simulate/test paid agent API calls.
- [ ] **Shareable Agent Collections:** Import/export portable `.liate-collection.json` bundles (`liate.json` + `.liate/skills/` + MCP templates + `$VAR` env stubs) for **"Run in Liate"** README badges.

---

## Phase 4 — `liate.dev/@` Hosted Cloud (Open-Core Monetization)

> **Rule:** Never paywall local single-dev workflows (`Run`, `liate.json`, `MCP`, `skills.sh`, `BYOK`). Only charge when work crosses a **person boundary** (team sharing, Vault, RBAC) or an **ops boundary** (multi-engine BYOC routing, custom domains, persistent logs/cron).

| Feature | **Liate Studio (OSS · MIT · Free)** | **`liate.dev/@` (Hosted · Paid Plans)** |
| --- | --- | --- |
| **Workbench UI** | Local `localhost:7072` (offline, no login) | Same Studio hosted at `liate.dev/@handle` |
| **Collections & Specs** | Local Git files (`liate.json`, `.liate/`) | Synced Team Workspaces, Private Collections, history |
| **Execution** | Local `:7071` or any pasted `https://` URL | 1-click BYOC deploy (**Cloudflare / Neon / Vercel**) + routed URLs (`liate.dev/@team/agent`) |
| **Secrets** | Local `.env` + memory-only keys | Encrypted Team Vault + RBAC (run without seeing keys) |
| **Observability** | Live single-run `Trace` & `Raw JSON` | Persistent logs, latency/cost metrics, cron schedules, HITL approval inbox |
| **Distribution** | Local import/export | Public Collection Hub + **"Run in Liate"** buttons + commercial vertical agent packs |

---

## How to Run Locally Today

```powershell
# Terminal 1 — Native C++23 runtime (mounts all hub agents on :7071)
cd Liate
.\build\liate_cpp.exe serve hub/agents -p 7071

# Terminal 2 — Liate Studio workbench (:7072)
cd studio
bun run dev
```

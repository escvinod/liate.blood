<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/liate-logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/liate-logo-light.svg">
  <img alt="liate.blood" src="assets/liate-logo-dark.svg" height="44">
</picture>

# liate.blood

**A code-first AI agent studio written in [Blood](https://github.com/anomalyco/blood).**

[Quickstart](#quickstart) · [Benchmarks](bench/BLOOD_VS_CPP.md) · [Agent spec](#define-an-agent-agentjson--agent_namejson-or-agentblood--agent_nameblood) · [Studio](#studio-and-edge-deploy) · [Hub](hub/agents) · [Roadmap](ROADMAP.md)

</div>

> [!WARNING]
> **liate.blood is early beta (`0.6.1`)** and will change a lot, with no backward compatibility before `1.0`. It targets [Blood](https://github.com/anomalyco/blood) `0.0.28` (`caps: []`, `0` `unsafe`). Outbound HTTPS uses OS `curl` locally and Cloudflare Workers' audited `fetch()` at the edge — never Blood's unaudited `pkg/tls`.

Open-source, self-hosted AI agent studio **built for FDEs and AI Agent Builders** (`Liate 2027 · v0.6.1 · ReWritten in Blood`). Declare agents in 5-line **L·I·A·T·E** (`llm` · `integration` · `agent` · `tools` · `environment`), bring your own **Mastra, Vercel Eve, LangGraph, or A2A v1.0** agent, run everything on a `268.9 KiB` raw / `97.5 KiB` gz zero-import Cloudflare Wasm core inside the dark-mode **Studio**, and share read-only Agent Pages with clients — `0` telemetry, `0` per-agent `node_modules`.

<p align="center">
  <a href="https://docs.liate.dev"><img src="https://img.shields.io/badge/Docs_Powered_by-Mintlify_(docs.liate.dev)-white?logo=mintlify&logoColor=18E299&labelColor=black&style=flat-square" alt="Docs Powered by Mintlify"></a>
  <a href="https://sarvam.ai"><img src="https://raw.githubusercontent.com/escvinod/liate.blood/main/assets/sarvam-badge.svg" alt="Powered by Sarvam AI Startup Program"></a>
  <a href="https://exa.ai"><img src="https://raw.githubusercontent.com/escvinod/liate.blood/main/assets/exa-badge.svg" alt="Powered by Exa.ai Startup Program"></a>
  <a href="https://mintlify.com"><img src="https://raw.githubusercontent.com/escvinod/liate.blood/main/assets/mintlify-badge.svg" alt="Powered by Mintlify OSS Program"></a>
</p>

<p align="center">
  <a href="https://github.com/escvinod/liate.blood/releases/tag/v0.6.1"><img src="https://img.shields.io/badge/version-v0.6.1-white?labelColor=black&style=flat-square" alt="v0.6.1"></a>
  <a href="https://github.com/anomalyco/blood"><img src="https://img.shields.io/badge/Blood-0.0.28-white?labelColor=black&style=flat-square" alt="Blood 0.0.28"></a>
  <img src="https://img.shields.io/badge/Wasm-97.5_KiB_gz_(0_imports)-white?labelColor=black&style=flat-square" alt="Wasm 97.5 KiB gzip, 0 imports">
  <img src="https://img.shields.io/badge/Telemetry-0-white?labelColor=black&style=flat-square" alt="0 telemetry">
  <a href="https://github.com/escvinod/liate.blood/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-white?labelColor=black&style=flat-square" alt="License: MIT"></a>
</p>

<p align="center">
  <a href="docs/spec.md"><img src="https://img.shields.io/badge/Agent_Architecture-AUM_(Agent_Unified_Module)-white?labelColor=black&style=flat-square" alt="Agent Unified Module (AUM)"></a>
  <a href="#measured-scoreboard-blood-0028-excl-llm-api-latency"><img src="https://img.shields.io/badge/Core_Runtime_Engine-OM_(Orchestration_Module)-white?labelColor=black&style=flat-square" alt="Core Runtime Engine: OM (Orchestration Module)"></a>
</p>

> **#1 Selected for Sarvam AI Startup Program 2026** <sup>IN</sup> — Indic AI Infrastructure  
> **#2 Selected for Exa.ai Startup Program** — Neural Web Search & Retrieval Infrastructure  
> **#3 Selected for Mintlify OSS Program** — Official OSS Partner · Docs Powered by Mintlify  
> Built solo by **[Esc Vinod](https://github.com/escvinod)** (`@escvinod`) · Bengaluru, India  

## 5 Elements of an Agent (NVIDIA Keynote 2026 -> `L·I·A·T·E`)

In the **NVIDIA Keynote 2026**, CEO Jensen Huang defined the five foundational elements of an autonomous agent:

> *"AI Factories Produce Intelligence. Agents Put Intelligence to Work... Model, Knowledge, Tools, Sandbox, Harness — These are the five elements of an agent."*

Liate maps **1-to-1** to this 5-element architecture in pure `caps: []` Blood:

```text
llm  ->  integration  ->  agent  ->  tools  ->  environment
```

| 5 Elements (NVIDIA Keynote 2026) | Liate Layer (`L·I·A·T·E`) | Pure Blood Core | Role |
| --- | --- | --- | --- |
| **[1] Model** | **`llm`** (`L`) | `src/llm/` | 10-provider dynamic registry (`OpenRouter`, `Vercel AI Gateway`, `Neon AI Gateway`, `Cloudflare Workers AI`, `Sarvam AI v2`, `OpenAI`, `Anthropic`, `Groq`, `Deepgram`, `Ollama`), `MODEL_AUTO`, SSE delta accumulator, step/token budgets, and pure `service Llm` |
| **[2] Knowledge** | **`integration`** (`I`) | `src/integration/` | Confined `knowledge`/`context`/`SKILL.md` loader, `KnowledgeManager` (exact-word lexical + cosine vector search), and pure `service MemoryStore` / `service KnowledgeSource` |
| **[3] Harness** | **`agent`** (`A`) | `src/agent/` | Identity, secret/length guardrails, single-use `linear struct ApprovalToken`, static graph verification + Mermaid `stateDiagram-v2`, ReAct loop guard, Google A2A v1.0, and `run_react_node` |
| **[4] Tools** | **`tools`** (`T`) | `src/tools/` | `Builtin` (safe recursive-descent `math`), `McpStdio`, `McpHttp`, and `WorkerBinding` registry, least-privilege grants, `mcp.oauth` (RFC 8707/9728/6750), and pure `service ToolHost` |
| **[5] Sandbox** | **`environment`** (`E`) | `src/environment/` | Deny-by-default boundary-aware FS allowlists, case-insensitive net host allowlists, JSONL traces for `$0` replay, `Tracer` percentiles + OTLP JSON export (`--otlp`), and pure `service TraceLog` |

> **Naming rule:** Individual agents are `<agent_name>.json`, `agent.json`, `<agent_name>.blood`, or `agent.blood`. Root `liate.json` is strictly the Git-native multi-agent deploy manifest (`"agents": [...]`).  
> *Pre-alpha Blood `0.0.28`. Outbound HTTPS uses system `curl` (OS TLS, with Windows Schannel offline-revocation best-effort retry) locally and Cloudflare Workers' audited `fetch()` TLS at the edge — never Blood's unaudited `pkg/tls`.*

## Define an Agent (`agent.json` / `<agent_name>.json` or `agent.blood` / `<agent_name>.blood`)

Every agent declares the exact same 5-layer **L·I·A·T·E** spine (`llm` · `integration` · `agent` · `tools` · `environment`), parsed by **AUM** (`src/aum/`) and executed by **OM** (`src/om/`):

### JSON (`agent.json` or `<agent_name>.json` — AUM `v1.0`)

```json
{
  "specVersion": "1.0",
  "llm": { "fast": "cloudflare/auto", "default": "sarvam/sarvam-105b" },
  "integration": { "memory": "sessions/time-agent", "skills": ["./skills.md"] },
  "agent": {
    "name": "time-agent",
    "version": "0.6.1",
    "intent": "Autonomous headless agent with real MCP tool execution and guarded state.",
    "maxSteps": 10,
    "strategy": "react"
  },
  "tools": {
    "time": { "command": "uvx", "args": ["mcp-server-time"], "tools": ["get_current_time"] },
    "exa":  { "url": "https://mcp.exa.ai/mcp", "tools": ["*"] }
  },
  "environment": { "target": "cloudflare-workers", "SARVAM_API_KEY": "$SARVAM_API_KEY" }
}
```

### Pure Blood (`agent.blood` or `<agent_name>.blood`)

```blood
pub fn llm() -> liate.llm.Spec {
    liate.llm.Spec.new()
        .with_budget(12, 60_000)
        .with_model(liate.llm.ModelSpec.sarvam("fast", liate.llm.MODEL_AUTO))
}

pub fn integration() -> liate.integration.Integrations {
    liate.integration.Integrations.new().context("repo-instructions", "instructions.md")
}

pub fn agent() -> liate.agent.Agent {
    liate.agent.Agent.new("repo-analyst")
        .with_guardrails(liate.agent.Guardrails.new().on_input(.BlockSecrets).approve_tool("files.write", .Human))
}

pub fn tools() -> liate.tools.Registry {
    liate.tools.Registry.new().add_mcp_http("exa", "https://mcp.exa.ai")
}

pub fn environment() -> liate.environment.Environment {
    liate.environment.Environment.sandbox().allow_read("./").allow_host("api.sarvam.ai").allow_host("mcp.exa.ai")
}
```

Run either format with the exact same engine:

```sh
./target/liate.exe check examples/a2a_agent/agent.json
./target/liate.exe run   examples/a2a_agent/agent.json --input "Say hi in one short sentence."
./target/liate.exe check examples/repo_analyst/agent.blood
./target/liate.exe graph examples/repo_analyst/agent.blood
```

See [examples/a2a_agent/agent.json](examples/a2a_agent/agent.json) and [examples/repo_analyst/agent.blood](examples/repo_analyst/agent.blood) for complete manifests.

## Measured Scoreboard (Blood `0.0.28`, excl. LLM API latency)

Reproduce locally: `node bench/run_bench.mjs` ([methodology](bench/METHODOLOGY.md) · [raw JSON](bench/results/latest.json)).

| Suite | Result | Status |
| --- | --- | --- |
| `target/liate.wasm` | `275,357` B raw (`268.9 KiB`) / `99,818` B gzip (`97.5 KiB`), **`0` host imports** (AUM, DAG, `liate.json`, OM, A2A v1.0 `supportedInterfaces`) | `qualified` |
| `target/liate.exe` | `2,122,240` B (`2.02 MiB`) pure-Blood native CLI + **40-tool stdio MCP** + full CRUD (`agents`/`skills`/`mcp`) + ReAct MCP loop (`uvx`/`npx`/HTTP/SSE `2026-07-28`) + `skills.sh` + MCP Registry v0.1 + AUM/OM + A2A v1.0 + `mcp.oauth` + OTLP | `qualified` |
| `unsafe` blocks | **`0`** across `src/`, `wasm/`, `cli/` `.blood` files | `qualified` |
| `blood check` / `blood --json lint` | `ok: check` / **`0` findings** (`errors: 0, warnings: 0, advice: 0`) | `qualified` |
| `blood test --engine vm` | **`40/40` passed** (`0` failed, `0` skipped, `0` refused) | `qualified` |
| Cloudflare smoke test | Passed (`0` host imports, A2A v1.0 + MCP `2026-07-28` + AUM + OM + guardrails verified) | `qualified` |
| Live dynamic `/models` discovery | **`892` chat models** verified live across 5 providers (`OpenRouter` 458 · `Vercel` 331 · `Neon` 69 · `Cloudflare` 23 · `Sarvam` 11) | `verified` |
| Cold-start `check` (median, `n=15`) | `liate.exe` **`58.9 ms`** vs Node `JSON.parse` floor `126.0 ms` (**`2.14×`**) vs Python `json.loads` floor `314.5 ms` (**`5.34×`**) | `provisional` |
| Offline `$0` trace replay (`n=15`) | `53.1 ms` median (`p95 = 59.4 ms`) | `provisional` |
| Wasm `om_extract_json` / `om_redact` | `6.14 µs/op` (`162.9k/s`) / `19.82 µs/op` (`50.4k/s`) | `provisional` |
| Wasm `aum_validate_dag` / `check_input` / `aum_parse` | `29.53 µs/op` (`33.9k/s`) / `32.4 µs/op` (`30.8k/s`) / `44.81 µs/op` (`22.3k/s`) | `provisional` |

### Head-to-Head: `liate.blood` `v0.6.1` vs `liate.cpp` `v0.6.0`

Full report: [bench/BLOOD_VS_CPP.md](bench/BLOOD_VS_CPP.md) (same host: `i5-13500H`, Node `v26.13.0`, git history preserved at tag `v0.6.0`).

| Metric | `liate.blood` `v0.6.1` (Blood `0.0.28`) | `liate.cpp` `v0.6.0` (C++23 + Rust) | Margin |
| --- | --- | --- | --- |
| `liate.exe` raw / gzip | **`2.02 MiB` / `1.01 MiB`** | `10.15 MiB` / `4.39 MiB` | **`5.02×` smaller** |
| `liate.wasm` raw / gzip (`0` imports) | **`268.9 KiB` / `97.5 KiB`** | `1,001.8 KiB` / `336.2 KiB`* | **`3.73×` smaller** |
| Core + CLI source | **`45` files · `376.4 KB` · `10,462` lines** | `54` files · `635.8 KB` · `18,095` lines | **`41%` smaller** |
| Cold `aum-check` vs `parse` (median, `n=20`) | **`53.34 ms`** | `68.33 ms` | **`1.28×` faster** |
| Cold `aum-plan` vs `dag` (median, `n=20`) | **`54.65 ms`** | `69.11 ms` | **`1.26×` faster** |
| Cold `a2a-card` vs `card` (median, `n=20`) | **`54.45 ms`** | `69.00 ms` | **`1.27×` faster** |
| MCP `stdio` handshake (median, `n=12`) | **`51.69 ms` · `40` tools** | `60.04 ms` · `6` tools | **`1.16×` faster · `6.7×` tools** |
| Wasm `aum_parse` / `aum_validate_dag` | **`44.81` / `29.53 µs/op`** | `126.27` / `44.12 µs/op`* | **`2.82×` / `1.49×` faster** |
| Wasm `om_redact` / `om_extract_json` | **`19.82` / `6.14 µs/op`** | `19.92` / `6.62 µs/op`* | **`1.01×` / `1.08×` faster** |

*\*`liate.cpp`'s `liate.wasm` is the prebuilt Rust WASM core retained in that repo.*

See [docs/spec.md](docs/spec.md) for the `liate.json` + `<agent>.json` (AUM `v1.0`) + `SKILL.md` specification.

## Studio and Edge Deploy

Day 1 focuses strictly on **Engine + Studio** — no heavy CLI or 40-tool MCP wrapper required.

```sh
# 1. Run Studio locally (dark-mode Agent Page + Hub showcase agents)
cd studio && bun install && bun run dev

# 2. Deploy Engine + Studio to Cloudflare Workers (zero-import Blood Wasm)
cd targets/cloudflare && npx wrangler deploy
```

Prebuilt engine artifacts are bundled in [`studio/engine/`](studio/engine/README.md):
- `studio/engine/liate.wasm` — `275,357 B` (`268.9 KiB` raw / `97.5 KiB` gz, **`0` host imports**) for Cloudflare Workers
- `studio/engine/liate.exe` — `2.02 MiB` prebuilt local runtime binary

## Quickstart

```sh
cp .env.example .env   # add keys for the providers you use (never commit .env)
blood check
blood lint
blood test --engine vm
blood build liate.wasm.root -o target/liate.wasm --emit cdylib --target wasm32-unknown-unknown
node targets/cloudflare/smoke.mjs
```

## Layout

```text
liate.blood/
├── workspace.blood              # toolchain: "0.0.28"; members: src, wasm, examples/repo_analyst, lab
├── blood-lint.json              # {"lexicon": true, "allow": []}
├── .env.example                 # Provider env var names only (zero secrets)
├── LICENSE                      # MIT (Esc Vinod)
├── src/                         # Pure Blood engine (caps: []): llm, integration, environment, tools, agent, aum, om
├── wasm/                        # Freestanding zero-import wasm32-unknown-unknown exports
├── studio/                      # Dark-mode AI Agent Studio + bundled studio/engine/
├── hub/agents/                  # 5 curated zero-secret showcase agents (agent.json)
├── docs/                        # architecture.md, benchmarks.md, security.md, spec.md
├── bench/                       # Reproducible benchmark harness & BLOOD_VS_CPP.md
├── examples/                    # repo_analyst/ (.blood) & a2a_agent/ (agent.json + liate.json)
├── lab/                         # cf.blood, coder.blood, mail.blood, time.blood
└── targets/cloudflare/          # Workers Assets + Blood Wasm bridge + smoke test + wrangler.toml
```

## License

MIT — Copyright (c) 2026-2027 [Esc Vinod](https://github.com/escvinod). See [LICENSE](LICENSE).

# liate.blood

> **A code-first AI agent studio written in Blood.**  
> **Liate 2027 (`v0.6.1`) — ReWritten in Blood.** 1-click Cloudflare workspace for headless AI agents powered by [Blood](https://github.com/anomalyco/blood) `0.0.28` (MIT) with a `268.9 KiB` zero-import Wasm core (`caps: []`), a `2.02 MiB` native CLI + 40-tool MCP server, **BYOA via A2A v1.0** (Mastra, Vercel Eve, LangGraph, ADK), and 5-line **L·I·A·T·E** agents (`llm` · `integration` · `agent` · `tools` · `environment`). `0` telemetry · `0` Rust · `0` `unsafe` · `0` hardcoded models · `0` unaudited `pkg/tls`.

Every agent follows the 5-layer **LIATE** architecture:

```text
llm  ->  integration  ->  agent  ->  tools  ->  environment
```

- **`llm`** — 10-provider dynamic registry (`OpenRouter`, `Vercel AI Gateway`, `Neon AI Gateway`, `Cloudflare Workers AI`, `Sarvam AI v2`, `OpenAI`, `Anthropic`, `Groq`, `Deepgram`, `Ollama`), `MODEL_AUTO` (`"auto"`) discovery, generic OpenAI/Anthropic/Cloudflare reply parsing, SSE delta accumulator, step/token budgets, and pure `service Llm`.
- **`integration`** — Confined `knowledge`/`context`/`SKILL.md` loader, `KnowledgeManager` (exact-word lexical + cosine vector search), and pure `service MemoryStore` / `service KnowledgeSource`.
- **`agent`** — Identity, secret/length guardrails, single-use `linear struct ApprovalToken`, static graph verification (incl. duplicate node checks) + Mermaid `stateDiagram-v2`, ReAct loop guard, Google A2A v1.0, and `run_react_node`.
- **`tools`** — `Builtin` (safe recursive-descent `math`), `McpStdio`, `McpHttp`, and `WorkerBinding` registry, least-privilege grants, target checks, `mcp.oauth` (RFC 8707/9728/6750), and pure `service ToolHost`.
- **`environment`** — Deny-by-default boundary-aware FS allowlists, case-insensitive net host allowlists, JSONL traces for `$0` replay, `Tracer` percentiles + OTLP JSON export (`--otlp`), and pure `service TraceLog`.

> **Naming rule:** Individual agents are `<agent_name>.json`, `agent.json`, `<agent_name>.blood`, or `agent.blood`. Root `liate.json` is strictly the Git-native multi-agent deploy manifest (`"agents": [...]`).  
> *Pre-alpha Blood `0.0.28`. Outbound HTTPS uses system `curl` (OS TLS, with Windows Schannel offline-revocation best-effort retry) locally and Cloudflare Workers' audited `fetch()` TLS at the edge — never Blood's unaudited `pkg/tls`.*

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

See [spec/LIATE_JSON.md](spec/LIATE_JSON.md) for the `liate.json` + `<agent>.json` (AUM `v1.0`) + `SKILL.md` specification.

## CLI (`target/liate.exe`)

```sh
liate check           <agent.blood|agent.json|liate.json>
liate aum-check       <agent.json>
liate aum-plan        <agent.json> [--model-tag <tag>]
liate a2a-card        <agent.blood|agent.json> [--base-url <url>]
liate a2a-send        <url> --input "<text>"
liate oauth-discover  <mcp_url>
liate oauth-challenge <www_authenticate_header>
liate agents          <list|get|create|update|delete> [name] [--dir <dir>] [--model <m>] [--intent <i>] [--json <raw>]
liate skills          <find|list|get|add|update|delete> [id/query] [--limit N] [--content <md>] [--refresh]
liate mcp             [find|list|get|add|update|delete] [name/query] [--limit N] [--json <raw>]   # no args starts 40-tool stdio MCP server
liate graph           <agent.blood>
liate models          <agent.blood|agent.json> [--refresh]
liate run             <agent.blood|agent.json> --input "<prompt>" [--model <provider>/<model>] [--model-tag <tag>] [--trace <path>] [--refresh-models]
liate mcp-call        <agent.blood|agent.json> <tool_server> <method> [params_json]
liate math            "<expression>"
liate redact          <text>
liate extract-json    <text>
liate replay          <trace.jsonl> [--otlp]
liate cache           [clear]
```

### Use Inside Any IDE (Claude Desktop, Antigravity, Claude Code, Cursor)

One `2.02 MiB` binary serves **40 pure-LIATE MCP tools** (full CRUD across `agents`, `skills`, and `mcp`, `attach_skill`/`attach_mcp`, `run`, `mcp_call`, `models`, `providers_list`, `aum_plan`, `aum_dag`, `a2a_card`, `a2a_send`, `oauth_discover`, `oauth_challenge`, `math`, `redact`, `extract_json`, `check_agent`, `graph`, `check_input`, `replay`, `replay_otlp`, `cache_status`, `cache_clear`) over local stdio MCP — zero `node_modules/`, zero custom UI required:

```json
{
  "mcpServers": {
    "liate": {
      "command": "C:/path/to/liate.exe",
      "args": ["mcp"]
    }
  }
}
```

### Live ReAct MCP Proof (Zero Hardcoded Tools or Models)

Verified live through one `liate.exe` binary across all three transports (multi-step `--trace` replay, `LoopGuard`, secret redaction, `~/.liate/mcp.json` cache):

- **`uvx` stdio MCP (`time-agent`):** `tools/list` cached at **`33 ms`** (from `5,599 ms` cold) · live 3-step loop: `step 1` LLM `tool_calls->execute` → `step 2` `get_current_time` (`tool_ok`, `Asia/Kolkata`) → `step 3` `finish->END` (`2,291` tok).
- **`npx` Windows stdio MCP (`@modelcontextprotocol/server-memory`):** auto-wrapped via `cmd.exe /C npx.cmd` · `tools/list` returned **`15,774` B** schema cleanly (`exit=0`).
- **Streamable HTTP / SSE MCP `2026-07-28` (`email-agent-new`):** `$VAR` header expansion + `Mcp-Name` header + SSE JSON-RPC unwrap · live 3-step loop: `step 1` LLM `tool_calls->execute` → `step 2` `list_inboxes` (`tool_ok`) → `step 3` `finish->END` (`5,643` tok).
- **Guardrail:** fails closed if a model prints raw `<function=...>` text without executing a real `tool_call`.

## Quickstart

```sh
cp .env.example .env   # add keys for the providers you use (never commit .env)
blood check
blood lint
blood test --engine vm
blood build liate.wasm.root -o target/liate.wasm --emit cdylib --target wasm32-unknown-unknown
node targets/cloudflare/smoke.mjs
blood build liate_cli.main -o target/liate.exe
```

Run an agent locally:

```sh
./target/liate.exe check examples/a2a_agent/agent.json
./target/liate.exe models examples/a2a_agent/agent.json
./target/liate.exe run examples/a2a_agent/agent.json --input "Say hi in one short sentence." --trace target/traces/demo.jsonl
./target/liate.exe replay target/traces/demo.jsonl --otlp
```

## Layout

```text
liate.blood/
├── workspace.blood              # toolchain: "0.0.28"; members: src, wasm, cli, examples/repo_analyst, lab
├── blood-lint.json              # {"lexicon": true, "allow": []}
├── .env.example                 # Provider env var names only (zero secrets)
├── LICENSE                      # MIT
├── src/                         # Pure Blood core (caps: []): llm, integration, environment, tools, agent, aum, om
├── wasm/                        # Freestanding zero-import wasm32-unknown-unknown exports
├── cli/                         # Modular CLI: liate, spec, http_client, agents, skills, registry, tools, integration, runner, mcp_server
├── spec/                        # LIATE_JSON.md (liate.json + AUM v1.0 + SKILL.md spec)
├── bench/                       # Reproducible benchmark harness & latest.json receipts
├── skills/liate/                # SKILL.md for agentic coding tools
├── examples/                    # repo_analyst/ (.blood) & a2a_agent/ (agent.json + liate.json)
├── lab/                         # cf.blood, coder.blood, mail.blood, time.blood
└── targets/cloudflare/          # Thin Workers bridge + smoke test + wrangler.toml
```

## License

MIT — see [LICENSE](LICENSE).

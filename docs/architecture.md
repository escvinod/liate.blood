# Architecture

**LIATE** is a **100% pure Blood `0.0.28`** runtime for AI agents — zero Rust, zero `unsafe`, zero C shims, and zero unaudited `pkg/tls`:

1. **Pure Blood core (`src/`, `caps: []`)** enforcing the compile-time LIATE DAG (`llm, integration, environment < tools < agent < tests`).
2. **Zero-import WebAssembly core (`wasm/` → `target/liate.wasm`)** for Cloudflare Workers (`59,932` B raw / `23,239` B gzip, `0` host imports), where Cloudflare's audited `fetch()` handles TLS.
3. **Pure-Blood native CLI (`cli/` → `target/liate.exe`, `1.15 MiB`)** pairing:
   - `curl` (OS TLS trust store) for HTTPS LLM calls & Streamable HTTP MCP `2026-07-28` (`liate mcp-call`)
   - Full-duplex `std.sys.spawn_io` (`IoChild`) for stdio MCP `2026-07-28` servers (`server/discover` + RPC)
   - Built-in Blood `pkg/mcp` + `pkg/mcp.stdio` server (`liate mcp`)

---

## High-Level Flow

```mermaid
flowchart TD
    Spec["agent.blood (5 lowercase layers)"] --> Core["Pure Blood 0.0.28 core (src/, caps: [])"]
    Core --> Wasm["target/liate.wasm (0 host imports, 22.7 KiB gz)"]
    Wasm --> CF["Cloudflare Workers bridge (targets/cloudflare/worker.mjs)"]
    CF --> EdgeAI["Workers AI / HTTPS fetch() (audited TLS)"]

    Spec --> CLI["Pure-Blood CLI (cli/ -> target/liate.exe, 1.15 MiB)"]
    CLI --> Verify["Manifest parser + static graph & policy verifier"]
    Verify --> Guard["Input/output guardrails + least-privilege grants"]
    Guard --> Cache["~/.liate/models.json (live MODEL_AUTO catalog)"]
    Guard --> LLM["HTTPS LLM API (Sarvam AI v2 / Cloudflare Workers AI via curl OS TLS)"]
    Guard --> MCPClient["MCP 2026-07-28 client (curl HTTP + IoChild stdio)"]
    Guard --> MCPServer["Built-in Blood mcp.stdio server (liate mcp)"]
    Guard --> Trace["JSONL trace output ($0 replay)"]
```

---

## Compile-Time LIATE Spine

```text
llm  ->  integration  ->  agent  ->  tools  ->  environment
```

In [src/package.blood](../src/package.blood), `batches` enforces the acyclic order:

```text
llm, integration, environment  <  tools  <  agent  <  tests
```

| Layer | File(s) | Responsibility |
| --- | --- | --- |
| `llm` | `src/llm/llm.blood`, `sarvam.blood`, `cloudflare.blood`, `service.blood` | `Spec`, `Provider`, `ModelSpec`, `Budget`, `Usage` (`checked_add`), `MODEL_AUTO`, pure `service Llm` |
| `integration` | `src/integration/integration.blood` | `Integrations`, `SourceKind`, `SourceSpec`, pure `service MemoryStore` & `service KnowledgeSource` |
| `agent` | `src/agent/agent.blood`, `guardrails.blood`, `graph.blood`, `react.blood`, `runner.blood` | `Agent`, `Guardrails`, `linear struct ApprovalToken`, `Graph.verify()`, Mermaid `stateDiagram-v2`, ReAct loop guard, `run_react_node` |
| `tools` | `src/tools/tools.blood` | `Builtin`, `McpStdio`, `McpHttp`, `WorkerBinding` registry, exact/`prefix.*` grants, target checks, pure `service ToolHost` |
| `environment` | `src/environment/environment.blood` | Target mode (`.Native`, `.CloudflareWorker`, `.Replay`), deny-by-default FS/net allowlists, JSONL `TraceStep`, pure `service TraceLog` |

---

## Native CLI Modules (`cli/`)

| File | Responsibility |
| --- | --- |
| `cli/spec.blood` | Parses `agent.blood` (5 LIATE layers), loads `.env` (walks up to 6 parent dirs, never logs values), confines `instructions` paths, verifies graphs & `net_allow` |
| `cli/http_client.blood` | `curl` HTTPS helper (writes POST body to temp file via `--data-binary @tmp` to avoid Windows 32 KB arg limit), `MODEL_AUTO` catalog cache (`~/.liate/models.json`), JSON-RPC 2.0 / MCP `2026-07-28` client (`mcp_http_rpc` + `mcp_stdio_rpc` via `std.sys.spawn_io`) |
| `cli/mcp_server.blood` | Built-in Blood `mcp` + `mcp.stdio` server exposing `liate_check_agent`, `liate_graph`, `liate_check_input`, `liate_replay` |
| `cli/liate.blood` | CLI entrypoint: `check`, `graph`, `models`, `run`, `mcp-call`, `replay`, `cache [clear]`, `mcp` |
| `cli/cli_tests.blood` | Unit tests covering manifest parsing, traversal & `net_allow` guards, Cloudflare/OpenAI model filtering, JSON-RPC framing, and MCP catalog |

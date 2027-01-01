# Liate 2027 Benchmark: Blood (`0.6.1`) vs C++23 + Rust (`0.6.0`)

> **Measured head-to-head on identical hardware — zero mocks, zero LLM API network latency.**  
> **Host:** `13th Gen Intel(R) Core(TM) i5-13500H` (16 CPUs) · Windows 11 (`win32-x64`) · Node `v26.13.0`  
> **Date:** `2027-01-01` (pre-push verification on Blood `0.0.28` toolchain)  
> **Fixture:** [`bench/sample_agent.json`](sample_agent.json) (`AUM v1.0`, 4-node diamond DAG, `$SARVAM_API_KEY` binding)

---

## Summary

**`v0.6.1` (`Liate 2027 ReWritten in Blood`)** replaced the `v0.6.0` C++23 + Rust core with pure **Blood `0.0.28`** (`caps: []`, `0` `unsafe` blocks, `0` WASM host imports, OS `curl` locally / Cloudflare Workers `fetch()` at the edge — zero unaudited `pkg/tls`).

Every measured dimension improved simultaneously:
- **`5.02x` smaller native binary** (`2.02 MiB` vs `10.15 MiB`)
- **`3.73x` smaller zero-import WASM** (`268.9 KiB` raw / `97.5 KiB` gz vs `1,001.8 KiB` raw / `336.2 KiB` gz)
- **`41%` smaller core + CLI codebase** (`10,462` lines across 45 files vs `18,095` lines across 54 files)
- **`1.18x – 1.28x` faster cold-start CLI** across all 6 workloads
- **`1.16x` faster MCP `stdio` handshake** while exposing **`6.7x` more tools** (`40` vs `6`)
- **`1.01x – 2.82x` faster in-process WASM kernels** across all 4 shared kernels (`2,000` iterations each)

---

## 1. Binary, WASM & Codebase Footprint

| Metric | `liate.blood` `v0.6.1` (Blood `0.0.28`) | `liate.cpp` `v0.6.0` (C++23 + Rust) | Margin |
| --- | ---: | ---: | --- |
| `liate.exe` raw | **`2,122,240 B` (`2.02 MiB`)** | `10,646,528 B` (`10.15 MiB`) | **`5.02x` smaller** |
| `liate.exe` gzip | **`1.01 MiB`** | `4.39 MiB` | **`4.35x` smaller** |
| `liate.dll` (SDK FFI) | none required | `10,348,544 B` (`9.87 MiB`) | eliminated |
| `liate.wasm` raw (`0` imports) | **`275,357 B` (`268.9 KiB`)** | `1,025,884 B` (`1,001.8 KiB`)* | **`3.73x` smaller** |
| `liate.wasm` gzip | **`99,818 B` (`97.5 KiB`)** | `344,269 B` (`336.2 KiB`)* | **`3.45x` smaller** |
| Core + CLI source | **`45` files · `376.4 KB` · `10,462` lines** | `54` files · `635.8 KB` · `18,095` lines | **`41%` smaller** |
| `unsafe` blocks | **`0`** | C++23 manual memory + Rust FFI | eliminated |

*\*`liate.cpp`'s `liate.wasm` is the prebuilt Rust WASM core retained in `sdk/liate-ts/src/core/liate.wasm` (not C++23 compiled to WASM).*

---

## 2. CLI Cold-Start Latency (`median / p95`, `n = 20`, 3 warmup)

Fresh subprocess spawned per run against `bench/sample_agent.json` (plus identical secret string for `redact`):

| Workload | Blood `liate.exe` (`v0.6.1`) | C++23 `liate.exe` (`v0.6.0`) | Margin |
| --- | ---: | ---: | --- |
| `--help` | **`53.77 / 59.69 ms`** | `63.33 / 66.87 ms` | **`1.18x` faster** |
| `aum-check` vs `parse` | **`53.34 / 57.23 ms`** | `68.33 / 74.53 ms` | **`1.28x` faster** |
| `check` vs `parse` | **`55.67 / 75.41 ms`** | `68.33 / 74.53 ms` | **`1.23x` faster** |
| `aum-plan` vs `dag` | **`54.65 / 61.53 ms`** | `69.11 / 77.44 ms` | **`1.26x` faster** |
| `a2a-card` vs `card` | **`54.45 / 60.42 ms`** | `69.00 / 100.32 ms` | **`1.27x` faster** |
| `redact` | **`52.75 / 61.66 ms`** | `62.63 / 70.81 ms` | **`1.19x` faster** |

*Note: On `redact`, Blood `v0.6.1` also masks `AIza...` Google/Gemini keys (`Authorization: Bearer sk_l***7890 api_key=AIza***7890`). On `a2a-card`, both emit official A2A v1.0 `supportedInterfaces` (`JSONRPC` + `HTTP+JSON`).*

---

## 3. Native `stdio` MCP Server Handshake (`n = 12`, 2 warmup)

Measures fresh spawn -> JSON-RPC `initialize` -> `notifications/initialized` -> `tools/list`:

| Metric | Blood `liate.exe mcp` | C++23 `liate.exe mcp` | Margin |
| --- | ---: | ---: | --- |
| `initialize` (median) | **`51.19 ms`** | `59.53 ms` | **`1.16x` faster** |
| `initialize` + `tools/list` (median) | **`51.69 ms`** | `60.04 ms` | **`1.16x` faster** |
| Tools exposed | **`40` tools** (`8,675 B`) | `6` tools (`2,584 B`) | **`6.7x` more tools** |

---

## 4. In-Process WASM Kernel Throughput (`2,000` iters, `100` warmup, `0` host imports)

All 8 output sanity checks passed (`true`).

| Kernel | Blood `0.0.28` WASM | Rust WASM (`liate.cpp` repo) | Margin |
| --- | ---: | ---: | --- |
| `aum_parse` | **`44.81 us/op` (`22,317/s`)** | `126.27 us/op` (`7,919/s`) | **`2.82x` faster** |
| `aum_validate_dag` | **`29.53 us/op` (`33,866/s`)** | `44.12 us/op` (`22,668/s`) | **`1.49x` faster** |
| `om_redact` | **`19.82 us/op` (`50,446/s`)** | `19.92 us/op` (`50,200/s`) | **`1.01x` faster** |
| `om_extract_json` | **`6.14 us/op` (`162,874/s`)** | `6.62 us/op` (`151,168/s`) | **`1.08x` faster** |

---

## Reproducing Locally

```sh
# Blood v0.6.1 standalone benchmark (Artifacts, cold start vs Node/Python floors, WASM kernels)
node bench/run_bench.mjs

# Blood verification gate
blood check
blood lint
blood test --engine vm
blood build liate.wasm.root -o target/liate.wasm --emit cdylib --target wasm32-unknown-unknown
node targets/cloudflare/smoke.mjs
blood build liate_cli.main -o target/liate.exe
```

*Honest note: `liate.blood` (`v0.6.1`) is built on pre-alpha Blood `0.0.28` (toolchain pinned in `workspace.blood`). Outbound HTTPS uses OS `curl` locally and Cloudflare Workers' audited `fetch()` at the edge — never Blood's unaudited `pkg/tls`. The previous `v0.6.0` C++23 + Rust codebase remains intact in git history under tag `v0.6.0`.*

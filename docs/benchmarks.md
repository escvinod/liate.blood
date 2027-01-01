# Benchmarks

> *Historical `0.0.25` snapshot below — for current Blood `0.0.28` receipts see [`bench/results/latest.json`](../bench/results/latest.json) and [`README.md`](../README.md).*

Local measurements collected on Windows 11 x86-64 with Blood `0.0.25 (#02fef4fd)` and Node.js `v26.13.0`.

## 1. Pure-Blood Build & Verification

| Check / Artifact | Measured Result |
| --- | --- |
| `blood --json check` | `ok: true` (`997` defs, `0` diagnostics) |
| `blood --json lint` | **`0` findings** (`errors: 0, warnings: 0, advice: 0`, `{"lexicon": true, "allow": []}`) |
| `blood test --engine vm` | **`21/21` passed** (`0` failed, `0` skipped, `0` refused) |
| `target/liate.wasm` | **`59,932` bytes raw / `23,239` bytes gzip (`22.7 KiB`)**, **`0` host imports** |
| `node targets/cloudflare/smoke.mjs` | Passed (`0` host imports, `2/2` bad requests blocked before Workers AI call) |
| `target/liate.exe` (pure Blood) | **`1,207,808` bytes (`1.15 MiB`)** — **`13.5×` smaller** than the earlier `16.35 MB` Rust host binary |

## 2. Historical Trace Benchmarks (Saved in `target/traces/`)

Previously captured live runs (replayed offline with `liate.exe replay` at `$0`):

| Trace | Steps | Prompt | Cached | Completion | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| `target/traces/cf-agent.jsonl` (`@cf/zai-org/glm-4.7-flash`) | `2` | `1,617` | `0` | `141` | `1,758` |
| `target/traces/mail-agent.jsonl` (`sarvam-105b`) | `3` | `8,134` | `5,824` | `347` | `8,481` |

*(Reproduce `cf-agent.jsonl` offline anytime via `./target/liate.exe replay target/traces/cf-agent.jsonl`.)*

## 3. Reproducing

```powershell
blood check
blood lint
blood test --engine vm
blood build liate.wasm.root -o target/liate.wasm --emit cdylib --target wasm32-unknown-unknown
node targets/cloudflare/smoke.mjs
blood build liate_cli.main -o target/liate.exe
```

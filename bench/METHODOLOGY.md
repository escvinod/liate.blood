# LIATE Benchmark Methodology

> Measures **pure runtime overhead only** — LLM API network time is intentionally excluded because external provider latency is identical across every runtime.

## Suites Measured by `bench/run_bench.mjs`
1. **Artifact & Isolation Audit**
   - Raw & gzip (`level 9`) byte sizes of `target/liate.wasm`
   - Standalone size of `target/liate.exe`
   - `WebAssembly.Module.imports` count (must be `0`)
   - Count of `unsafe` tokens across `src/`, `wasm/`, `cli/` `.blood` files
2. **CLI Cold-Start Validation Latency (`liate.exe` vs Node.js vs Python)**
   - Spawns a fresh subprocess per run (default `15` measured runs after `2` warmup runs)
   - Reports `median`, `p95`, `min`, and `max` in milliseconds
   - Note: `liate.exe check` performs full AUM v1.0 schema normalization + DAG/Graph checks; the Node.js & Python baselines perform only `JSON.parse` / `json.loads` (giving the baselines the easiest possible floor)
3. **Offline `$0` Trace Replay Latency**
   - Runs `target/liate.exe replay target/traces/cf-agent.jsonl` across `15` fresh invocations
4. **In-Process `liate.wasm` Kernel Throughput (`0` host imports)**
   - `1,000` iterations each (after `50` warmup) for:
     - `liate_check_input` (guardrail scan)
     - `liate_aum_parse` (5-layer AUM v1.0 normalization)
     - `liate_aum_validate_dag` (Kahn sort + parallel waves)
     - `liate_om_redact` (secret + `Bearer` + prefix masking)
     - `liate_om_extract_json` (fenced JSON extraction)
   - Reports median `µs/op` and `ops/sec`

## Reproducing Locally

```sh
node bench/run_bench.mjs
```

Output is written to `bench/results/latest.json` (machine metadata, raw stats, and `status` label: `qualified` for deterministic counts/sizes, `provisional` for single-host shared-OS timings).

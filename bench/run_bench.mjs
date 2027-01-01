// Reproducible, zero-dependency benchmark harness for LIATE (excludes LLM API latency).
// Run: node bench/run_bench.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { gzipSync } from "node:zlib";
import { createLiateRuntime } from "../targets/cloudflare/worker.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const WASM_PATH = path.join(ROOT, "target", "liate.wasm");
const CLI_PATH = path.join(ROOT, "target", process.platform === "win32" ? "liate.exe" : "liate");
const TRACE_PATH = path.join(ROOT, "target", "traces", "cf-agent.jsonl");
const SAMPLE_AGENT = path.join(ROOT, "bench", "sample_agent.json");
const RESULTS_DIR = path.join(ROOT, "bench", "results");

mkdirSync(RESULTS_DIR, { recursive: true });

// Write a small deterministic AUM v1.0 fixture so benchmark runs stay self-contained.
const sampleAum = {
  specVersion: "1.0",
  llm: { fast: "cloudflare/auto", default: "sarvam/sarvam-105b" },
  integration: { memory: "sessions/bench" },
  agent: {
    name: "bench-agent",
    version: "0.6.1",
    intent: "Benchmark fixture for LIATE AUM v1.0 validation.",
    maxSteps: 6,
    strategy: "react",
    dag: {
      nodes: {
        fetch: {},
        parse: { dependsOn: ["fetch"] },
        lint: { dependsOn: ["fetch"] },
        report: { dependsOn: ["parse", "lint"] },
      },
    },
  },
  tools: { mail: { url: "https://mcp.agentmail.to/mcp", tools: ["*"] } },
  environment: { target: "cloudflare-workers", SARVAM_API_KEY: "$SARVAM_API_KEY" },
};
writeFileSync(SAMPLE_AGENT, JSON.stringify(sampleAum, null, 2) + "\n", "utf8");

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const pick = (p) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    n: sorted.length,
    min: Number(sorted[0].toFixed(3)),
    median: Number(pick(0.5).toFixed(3)),
    p95: Number(pick(0.95).toFixed(3)),
    max: Number(sorted[sorted.length - 1].toFixed(3)),
    mean: Number((sum / sorted.length).toFixed(3)),
  };
}

function benchSpawn(bin, args, warmup = 2, runs = 15) {
  for (let i = 0; i < warmup; i++) {
    execFileSync(bin, args, { stdio: "ignore", windowsHide: true });
  }
  const times = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    execFileSync(bin, args, { stdio: "ignore", windowsHide: true });
    times.push(performance.now() - t0);
  }
  return stats(times);
}

function benchWasm(fn, warmup = 50, iters = 1000) {
  for (let i = 0; i < warmup; i++) fn();
  const t0 = performance.now();
  for (let i = 0; i < iters; i++) fn();
  const totalMs = performance.now() - t0;
  const usPerOp = (totalMs * 1000) / iters;
  return {
    iters,
    total_ms: Number(totalMs.toFixed(3)),
    us_per_op: Number(usPerOp.toFixed(2)),
    ops_per_sec: Math.round((iters / totalMs) * 1000),
  };
}

function countUnsafeInBlood(dirs) {
  let files = 0;
  let unsafeHits = 0;
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".blood")) {
        files += 1;
        const text = readFileSync(full, "utf8");
        const stripped = text.replace(/\/\/.*$/gm, "").replace(/"(?:\\.|[^"\\])*"/g, '""');
        const matches = stripped.match(/\bunsafe\s+(?:\{|fn\b)/g);
        if (matches) unsafeHits += matches.length;
      }
    }
  };
  dirs.forEach(walk);
  return { blood_files: files, unsafe_blocks: unsafeHits };
}

// 1. Artifact & audit
const wasmBytes = readFileSync(WASM_PATH);
const wasmGz = gzipSync(wasmBytes, { level: 9 });
const cliBytes = statSync(CLI_PATH).size;
const rt = createLiateRuntime(wasmBytes);
const unsafeAudit = countUnsafeInBlood([
  path.join(ROOT, "src"),
  path.join(ROOT, "wasm"),
  path.join(ROOT, "cli"),
]);

// 2. Cold-start CLI checks (Blood liate.exe vs Node JSON.parse floor vs Python json.loads floor)
const cliCheck = benchSpawn(CLI_PATH, ["check", SAMPLE_AGENT]);
const cliReplay = existsSync(TRACE_PATH) ? benchSpawn(CLI_PATH, ["replay", TRACE_PATH]) : null;
const nodeCheck = benchSpawn(process.execPath, [
  "-e",
  `const fs=require("fs");const d=JSON.parse(fs.readFileSync(${JSON.stringify(SAMPLE_AGENT)},"utf8"));if(!d.agent||!d.agent.name)process.exit(1);`,
]);
let pythonCheck = null;
try {
  execFileSync("python", ["--version"], { stdio: "ignore", windowsHide: true });
  pythonCheck = benchSpawn("python", [
    "-c",
    `import json,sys; d=json.load(open(${JSON.stringify(SAMPLE_AGENT)})); assert d["agent"]["name"]`,
  ]);
} catch {
  pythonCheck = null;
}

// 3. In-process Wasm kernel throughput (0 host imports)
const sampleAumText = readFileSync(SAMPLE_AGENT, "utf8");
const sampleDagText = JSON.stringify(sampleAum.agent.dag);
const sampleSecretText = "Authorization: Bearer super_secret_token_999 sk-live1234567890";
const sampleFenced = 'Done.\n```json\n{"status":"ok","layers":5}\n```';

const wasmThroughput = {
  check_input: benchWasm(() => rt.checkInput("Summarize repository changes cleanly", 20000)),
  aum_parse: benchWasm(() => rt.parseAum(sampleAumText)),
  aum_validate_dag: benchWasm(() => rt.validateDag(sampleDagText)),
  om_redact: benchWasm(() => rt.redact(sampleSecretText)),
  om_extract_json: benchWasm(() => rt.extractJson(sampleFenced)),
};

const result = {
  timestamp: new Date().toISOString(),
  host: {
    platform: `${process.platform}-${process.arch}`,
    os_release: os.release(),
    cpus: os.cpus().length,
    cpu_model: os.cpus()[0]?.model ?? "unknown",
    node: process.version,
  },
  artifacts: {
    status: "qualified",
    liate_exe_bytes: cliBytes,
    liate_exe_mib: Number((cliBytes / (1024 * 1024)).toFixed(2)),
    liate_wasm_bytes: wasmBytes.length,
    liate_wasm_kib: Number((wasmBytes.length / 1024).toFixed(1)),
    liate_wasm_gzip_bytes: wasmGz.length,
    liate_wasm_gzip_kib: Number((wasmGz.length / 1024).toFixed(1)),
    wasm_host_imports: rt.importCount(),
    node_modules_required: false,
    ...unsafeAudit,
  },
  cold_start_ms: {
    status: "provisional",
    liate_exe_check_aum: cliCheck,
    liate_exe_replay: cliReplay,
    node_json_parse_floor: nodeCheck,
    python_json_load_floor: pythonCheck,
    speedup_vs_node_floor: Number((nodeCheck.median / cliCheck.median).toFixed(2)),
    speedup_vs_python_floor: pythonCheck ? Number((pythonCheck.median / cliCheck.median).toFixed(2)) : null,
  },
  wasm_kernels: {
    status: "provisional",
    ...wasmThroughput,
  },
};

const outPath = path.join(RESULTS_DIR, "latest.json");
writeFileSync(outPath, JSON.stringify(result, null, 2) + "\n", "utf8");

console.log("=== LIATE Benchmark Results (excl. LLM API latency) ===");
console.log(`liate.exe:       ${result.artifacts.liate_exe_bytes.toLocaleString()} B (${result.artifacts.liate_exe_mib} MiB)`);
console.log(`liate.wasm:      ${result.artifacts.liate_wasm_bytes.toLocaleString()} B raw (${result.artifacts.liate_wasm_kib} KiB) / ${result.artifacts.liate_wasm_gzip_bytes.toLocaleString()} B gz (${result.artifacts.liate_wasm_gzip_kib} KiB)`);
console.log(`wasm imports:    ${result.artifacts.wasm_host_imports}`);
console.log(`unsafe audit:    ${result.artifacts.unsafe_blocks} across ${result.artifacts.blood_files} .blood files`);
console.log(`cold check ms:   liate.exe=${cliCheck.median}ms | node floor=${nodeCheck.median}ms (${result.cold_start_ms.speedup_vs_node_floor}x) | python floor=${pythonCheck?.median ?? "n/a"}ms (${result.cold_start_ms.speedup_vs_python_floor ?? "n/a"}x)`);
if (cliReplay) console.log(`trace replay ms: liate.exe=${cliReplay.median}ms (p95=${cliReplay.p95}ms)`);
for (const [k, v] of Object.entries(wasmThroughput)) {
  console.log(`wasm ${k.padEnd(17)}: ${String(v.us_per_op).padStart(7)} us/op (${v.ops_per_sec.toLocaleString()} ops/s)`);
}
console.log(`saved: ${outPath}`);

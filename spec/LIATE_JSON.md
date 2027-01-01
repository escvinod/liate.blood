# `liate.json` & `<agent>.json` Specification (`v1.0`)

> **A code-first AI agent studio written in Blood.** (MIT · `v0.6.1`)  
> Two files power Git-native, headless AI agent deploys:
> - **`<agent>.json`** — defines the agent's 5 **L·I·A·T·E** layers (AUM `v1.0`).
> - **`liate.json`** — configures Git-native deployment (like `vercel.json` / `docs.json`).

---

## 1. The 5 Layers (`<agent>.json`)

Every agent accepts lowercase (`llm`, `integration`, `agent`, `tools`, `environment`), 1-letter shorthand (`L`, `I`, `A`, `T`, `E`), or TitleCase (`LLM`, `Integration`, `Agent`, `Tools`, `Environment`).

| Layer | Vessel Analogy | Element | Owns |
| --- | --- | --- | --- |
| **`llm`** | Arteries | Model | Provider/model string (`"sarvam/sarvam-105b"`, `"cloudflare/auto"`), config object (`provider`, `model`, `sdk`, `temperature`, `maxTokens`, `endpoint`), or `MultiModelMap` |
| **`integration`** | Arterioles | Knowledge | `memory`, `knowledge`, `context`, `state`, `agentId`, `email`, reusable `SKILL.md` references |
| **`agent`** | Capillaries | Harness | `name` (required), `version`, `minLiateVersion`, `intent`, `instructions`, `maxSteps` (`1..=100`), `strategy` (`react` / `codeact` / `auto`), `skills`, `subAgents`, `dag`, `graph`, `workflow`, `plan`, `schedule` |
| **`tools`** | Venules | Tools | Built-in tools, `mcp_stdio` (native only), `mcp_http` (native + Cloudflare), `worker_binding` |
| **`environment`** | Veins *(one-way valves)* | Sandbox | Runtime target (`blood`, `native`, `cloudflare-workers`, `hono`, `fastapi`, `express`), `$VAR` / `${VAR}` secret **names** (never literal values), allowed hosts, JSONL trace replay |

### Example: `agents/triage.json`

```json
{
  "$schema": "https://liate.dev/schemas/agent.schema.json",
  "specVersion": "1.0",
  "llm": {
    "fast": "cloudflare/auto",
    "default": "sarvam/sarvam-105b"
  },
  "integration": {
    "memory": "sessions/triage",
    "knowledge": ["./skills/triage/SKILL.md"]
  },
  "agent": {
    "name": "triage",
    "version": "0.6.1",
    "intent": "Triage incoming issues headlessly and emit structured JSON.",
    "maxSteps": 6,
    "strategy": "react",
    "skills": ["./skills/triage/SKILL.md"]
  },
  "tools": {
    "mail": {
      "url": "https://mcp.agentmail.to/mcp",
      "headers": { "Authorization": "Bearer $AGENTMAIL_API_KEY" },
      "tools": ["*"]
    }
  },
  "environment": {
    "target": "cloudflare-workers",
    "SARVAM_API_KEY": "$SARVAM_API_KEY",
    "AGENTMAIL_API_KEY": "$AGENTMAIL_API_KEY"
  }
}
```

---

## 2. Git-Native Deploy Config (`liate.json`)

```json
{
  "name": "acme-agents",
  "agents": [
    {
      "id": "triage",
      "path": "./agents/triage.json",
      "triggers": ["http", "webhook"]
    }
  ],
  "env": ["CLOUDFLARE_API_TOKEN", "SARVAM_API_KEY", "AGENTMAIL_API_KEY"],
  "previews": true
}
```

### Deploy Lifecycle
1. **Local:** `liate check agents/triage.json` · `liate aum-plan agents/triage.json` · `liate run agents/triage.json --input "..." --trace trace.jsonl`
2. **Pull Request:** Blood verifies schema, `minLiateVersion`, DAG waves / cyclic Graph edges, and guardrails with `0` LLM calls spent.
3. **Production / Edge:** Exposes 3 headless endpoints (zero chat UI required):
   - `POST /agents/:id/run` — structured JSON API / webhook / cron
   - `POST /agents/:id/mcp` — Streamable HTTP MCP (`2026-07-28`)
   - `GET  /.well-known/agent-card.json` — Google A2A discovery

---

## 3. Security & Redaction Invariants
- **Secrets never live in Git:** only env var **names** (`$VAR` / `${VAR}`) are committed.
- **Pre-LLM guardrails:** secret markers (`sk-`, `AKIA`, `ghp_`, `am_us_inbox_`, `PRIVATE KEY`) and `max_chars` are blocked inside `liate.wasm` (`0` host imports) **before** any model or tool call.
- **Mandatory redaction:** `liate.om.redact_string` and `liate.om.redact_json_value` mask `Bearer` tokens, API prefixes, and sensitive keys across plan outputs, logs, and traces.
- **DAG vs Graph:** `agent.dag` rejects self-loops and cycles (producing Kahn parallel `waves`); `agent.graph` permits bounded cycles and validates every route target.
- **TLS:** OS `curl` locally, Cloudflare Workers' audited `fetch()` TLS at the edge — never unaudited experimental TLS.

---

## 4. Built-in CLI Commands (`target/liate.exe`)

```sh
liate check        <agent.blood|agent.json>
liate aum-check    <agent.json>
liate aum-plan     <agent.json> [--model-tag <tag>]
liate run          <agent.blood|agent.json> --input "<prompt>" [--model <id>] [--model-tag <tag>] [--trace <path>]
liate redact       <text>
liate extract-json <text>
liate replay       <trace.jsonl>
liate mcp
```

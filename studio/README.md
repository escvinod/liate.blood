# Liate Studio (@openliate/studio)

> **The Open Source "Postman for AI Agents"** — A developer workspace for creating, inspecting, debugging, and running autonomous agent blocks on the **Liate LAPI/v1** runtime.

---

## ⚡ Tech Stack (2026 Latest)

* **Runtime & Package Manager**: [Bun](https://bun.com)
* **Frontend Framework**: React 19 (`^19.3.1`)
* **Build Tool & Dev Server**: Vite 8 (`^8.3.4`) + Rolldown (`^1.2.14`)
* **API & Local Gateway**: Hono (`^4.13.13`) + `@hono/vite-dev-server`
* **Styling**: TailwindCSS v4 (`^4.3.3`) + `@tailwindcss/vite`
* **State Management**: Zustand (`^5.0.15`)
* **Code Editor**: CodeMirror 6 (`@uiw/react-codemirror`)
* **Icons**: HugeIcons & Lucide

---

## 🏗️ Architecture & Zero Code Duplication

```text
liate/
├── src/                               <-- 1. PURE ENGINE & PROTOCOL
│   ├── index.ts                       <-- Single Source of Truth: LiateAgent, LiateLapi, types
│   ├── liate/
│   │   └── env/                       <-- LAPI/v1 router, lapi.ts client, types.ts
│   └── cli/                           <-- Native CLI (liate.exe / liate start)
│
├── studio/                            <-- 2. DEV WORKSPACE UI
│   ├── server/
│   │   ├── index.ts                   <-- Hono Gateway (/api/lapi/*, /api/health)
│   │   └── liateRuntime.ts            <-- Real LAPI/v1 gateway to localhost:7071
│   ├── src/
│   │   ├── lib/
│   │   │   └── lapiClient.ts          <-- Imports LapiStreamEvent, LapiRunResponse from @openliate/liate
│   │   ├── store/
│   │   │   └── studioStore.ts         <-- Zustand store managing tabs, runs & LAPI runtime state
│   │   ├── components/                <-- Runner, TraceViewer, BlockEditor, Collections
│   │   ├── pages/                     <-- Workspace.tsx, Settings.tsx
│   │   └── index.ts                   <-- Central library export for @openliate/studio
│   ├── package.json                   <-- name: "@openliate/studio"
│   └── vite.config.ts                 <-- Vite 8 + Tailwind v4 + Hono Dev Server
```

---

## 🔌 Connection to Liate Runtime

* Studio connects directly to the native **Liate LAPI/v1 Runtime** running on `http://localhost:7071`.
* **Zero Code Duplicates**: Types (`LapiStreamEvent`, `LapiHealthResponse`, `LapiRunResponse`) and `LiateLapi` client are imported directly from the engine (`@openliate/liate`).
* **Zero Mock Data**: If the engine is offline, Studio displays real disconnected diagnostics and never fakes agent outputs.
* **Server-Sent Events (SSE)**: Streams thinking steps (`think`), actions (`act`), observations (`observe`), and tokens (`token`) directly from the engine in real-time.

---

## 🚀 Getting Started

```bash
# 1. Install dependencies with Bun
bun install

# 2. Start the development server (Vite + Hono on port 7072)
bun run dev

# 3. Build for production (outputs to dist/)
bun run build

# 4. Run standalone Hono gateway
bun run server
```

---

## 📦 Using as a Library in `liate-platform`

`@openliate/studio` is exported as a clean npm package. In `liate-platform`:

```tsx
import {
  Workspace,
  AgentRunner,
  TraceViewer,
  CollectionTree,
  BlockEditor,
  useStudioStore,
} from "@openliate/studio";
```

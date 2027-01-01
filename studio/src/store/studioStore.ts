import { create } from 'zustand';
import { toast } from 'sonner';
import { RunStep } from '../lib/lapiClient';
import type { AgentVerb } from '../lib/agentVerbs';
import { studioFetch } from '../lib/studioAdapter';

export interface AgentModelConfig {
  provider: string;
  model: string;
  temperature: number;
  maxTokens: number;
}

export interface AgentIntegrationConfig {
  memory: string;
  embedModel?: string;
  knowledge?: string[];
  context?: string;
  state?: Record<string, any>;
  agentId?: string;
  email?: string;
  custom?: Record<string, string>;
}

export interface AgentPromptConfig {
  systemPrompt: string;
  rules: string[];
}

export interface AgentIdentityConfig {
  name?: string;
  role: string;
  subagents: string[];
  skills?: string[];
  rules?: string[]; // backward compatibility
}

export interface AgentToolsConfig {
  enabledTools: string[];
  mockTools: boolean;
  mcpServers: string[];
  enabledMcpTools?: Record<string, string[]>;
}

export interface AgentExecutionConfig {
  maxTurns: number;
  timeoutSeconds: number;
  hitlApproval: boolean;
  envVars?: Record<string, string>;
}

export interface AgentSpec {
  id: string;
  name: string;
  endpoint: string;
  method: AgentVerb;
  description?: string;
  sourceSlug?: string;
  manifestPath?: string;
  rawManifest?: Record<string, any>;
  payload: string;
  headers: Record<string, string>;
  auth: {
    type: 'bearer' | 'apiKey' | 'none';
    token: string;
    keyName?: string;
  };
  params: Array<{ key: string; value: string; enabled: boolean }>;
  modelConfig: AgentModelConfig;
  integrationConfig?: AgentIntegrationConfig;
  promptConfig: AgentPromptConfig;
  identityConfig: AgentIdentityConfig;
  toolsConfig: AgentToolsConfig;
  executionConfig: AgentExecutionConfig;
}

export type TabProtocol =
  | 'lapi'
  | 'agent-spec'
  | 'agents-api'
  | 'http'
  | 'flow'
  | 'doc'
  | 'dataset'
  | 'diff';

export type AgentViewProtocol = 'lapi' | 'agent-spec' | 'agents-api';

export interface StudioTab {
  id: string;
  agent: AgentSpec;
  protocol?: TabProtocol;
  isDirty?: boolean;
  /** Canonical agent.id shared across Page, liate.json, and Agents API tabs for the same agent. */
  sourceAgentId?: string;
}

export type BlockTab =
  | 'llm'
  | 'integration'
  | 'agent'
  | 'tools'
  | 'env'
  | 'payload'
  | 'headers'
  | 'auth'
  | 'params'
  | 'identity'
  | 'model'
  | 'execution'
  | 'raw';

export type ResponseTab = 'output' | 'trace' | 'headers' | 'tokens' | 'result' | 'raw';
export type RightTab = 'ai' | 'config' | 'code';
export type ConfigSection = 'models' | 'memory' | 'skills' | 'mcp' | 'env';

export function applyManifestToAgent(
  agent: AgentSpec,
  manifest: Record<string, any>,
  meta: { slug: string; path: string }
): AgentSpec {
  const rawL = manifest.L ?? manifest.llm;
  const modelStr =
    typeof rawL === 'string'
      ? rawL
      : rawL && typeof rawL === 'object' && typeof rawL.model === 'string'
      ? rawL.model
      : '';
  const slash = modelStr.indexOf('/');
  const provider = slash >= 0 ? modelStr.slice(0, slash) : modelStr ? agent.modelConfig.provider : '';
  const model = slash >= 0 ? modelStr.slice(slash + 1) : modelStr || agent.modelConfig.model;

  const rawI = (manifest.I ?? manifest.integration) as Record<string, any> | undefined;
  const rawA = (manifest.A ?? manifest.agent) as Record<string, any> | undefined;
  const rawT = manifest.T ?? manifest.tools;
  const rawE = (manifest.E ?? manifest.environment) as Record<string, any> | undefined;

  const enabledTools: string[] = [];
  const mcpServers: string[] = [];
  const enabledMcpTools: Record<string, string[]> = {};

  if (Array.isArray(rawT)) {
    for (const item of rawT) {
      if (typeof item === 'string') {
        if (item.startsWith('mcp:')) {
          const rest = item.slice(4);
          const colon = rest.indexOf(':');
          const srv = colon >= 0 ? rest.slice(0, colon) : rest;
          const toolList =
            colon >= 0
              ? rest
                  .slice(colon + 1)
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [];
          if (srv && !mcpServers.includes(srv)) mcpServers.push(srv);
          if (srv && toolList.length > 0) enabledMcpTools[srv] = toolList;
        } else {
          enabledTools.push(item);
        }
      } else if (item && typeof item === 'object' && typeof (item as any).name === 'string') {
        const srv = String((item as any).name);
        if (!mcpServers.includes(srv)) mcpServers.push(srv);
        if (Array.isArray((item as any).tools)) {
          enabledMcpTools[srv] = (item as any).tools.filter((t: unknown) => typeof t === 'string');
        }
      }
    }
  } else if (rawT && typeof rawT === 'object') {
    for (const [k, v] of Object.entries(rawT as Record<string, any>)) {
      if (k === 'mcp' && Array.isArray(v)) {
        for (const refItem of v) {
          if (refItem && typeof refItem === 'object' && typeof refItem.ref === 'string') {
            const ref = String(refItem.ref);
            if (!mcpServers.includes(ref)) mcpServers.push(ref);
            if (Array.isArray(refItem.tools)) {
              enabledMcpTools[ref] = refItem.tools.filter((t: unknown) => typeof t === 'string');
            }
          }
        }
      } else if (k === 'utcp' && Array.isArray(v)) {
        continue;
      } else if (v === true) {
        enabledTools.push(k);
      } else if (v && typeof v === 'object') {
        mcpServers.push(k);
        if (Array.isArray(v.tools)) {
          enabledMcpTools[k] = v.tools.filter((t: unknown) => typeof t === 'string');
        }
      }
    }
  }

  const rawSkills = rawA?.skills;
  const skills = Array.isArray(rawSkills)
    ? rawSkills.filter((s: unknown): s is string => typeof s === 'string')
    : typeof rawSkills === 'string' && rawSkills.trim()
    ? [rawSkills.trim()]
    : [];

  const knownIKeys = new Set(['memory', 'embedModel', 'knowledge', 'context', 'state', 'agentId', 'email', 'system', 'rules']);
  const knowledge = Array.isArray(rawI?.knowledge)
    ? rawI.knowledge.filter((x: unknown): x is string => typeof x === 'string')
    : typeof rawI?.knowledge === 'string' && rawI.knowledge.trim()
    ? [rawI.knowledge.trim()]
    : [];
  const customI: Record<string, string> = {};
  if (rawI && typeof rawI === 'object') {
    for (const [k, v] of Object.entries(rawI)) {
      if (!knownIKeys.has(k)) {
        customI[k] = typeof v === 'string' ? v : JSON.stringify(v);
      }
    }
  }

  const reservedE = new Set(['MAX_TURNS', 'TIMEOUT_SECONDS', 'HITL_APPROVAL']);
  const envVars: Record<string, string> = {};
  if (rawE && typeof rawE === 'object') {
    for (const [k, v] of Object.entries(rawE)) {
      if (!reservedE.has(k) && typeof v === 'string') {
        envVars[k] = v;
      }
    }
  }

  return {
    ...agent,
    name: typeof rawA?.name === 'string' && rawA.name.trim() ? rawA.name : agent.name,
    sourceSlug: meta.slug,
    manifestPath: meta.path,
    rawManifest: manifest,
    modelConfig: {
      ...agent.modelConfig,
      provider,
      model,
    },
    integrationConfig: {
      memory: typeof rawI?.memory === 'string' ? rawI.memory : '',
      embedModel: typeof rawI?.embedModel === 'string' ? rawI.embedModel : '',
      knowledge,
      context:
        typeof rawI?.context === 'string'
          ? rawI.context
          : rawI?.context && typeof rawI.context === 'object'
          ? JSON.stringify(rawI.context, null, 2)
          : '',
      state:
        rawI?.state && typeof rawI.state === 'object' && !Array.isArray(rawI.state)
          ? rawI.state
          : undefined,
      agentId: typeof rawI?.agentId === 'string' ? rawI.agentId : '',
      email: typeof rawI?.email === 'string' ? rawI.email : '',
      custom: Object.keys(customI).length > 0 ? customI : undefined,
    },
    promptConfig: {
      systemPrompt: typeof rawI?.system === 'string' ? rawI.system : '',
      rules: Array.isArray(rawI?.rules) ? rawI.rules : [],
    },
    identityConfig: {
      name: typeof rawA?.name === 'string' ? rawA.name : agent.identityConfig.name,
      role: typeof rawA?.intent === 'string' ? rawA.intent : agent.identityConfig.role,
      subagents: Array.isArray(rawA?.subagents) ? rawA.subagents : [],
      skills,
      rules: Array.isArray(rawI?.rules) ? rawI.rules : agent.identityConfig.rules,
    },
    toolsConfig: {
      enabledTools,
      mockTools: agent.toolsConfig.mockTools,
      mcpServers,
      enabledMcpTools,
    },
    executionConfig: {
      maxTurns: Number(rawE?.MAX_TURNS ?? rawA?.maxSteps ?? agent.executionConfig.maxTurns) || 5,
      timeoutSeconds:
        Number(rawE?.TIMEOUT_SECONDS ?? agent.executionConfig.timeoutSeconds) || 30,
      hitlApproval: rawE?.HITL_APPROVAL === 'true' || rawE?.HITL_APPROVAL === true,
      envVars: Object.keys(envVars).length > 0 ? envVars : undefined,
    },
  };
}

export function toLiateJson(agent: AgentSpec): Record<string, any> {
  const base =
    agent?.rawManifest && typeof agent.rawManifest === 'object'
      ? JSON.parse(JSON.stringify(agent.rawManifest))
      : {};

  const provider = agent?.modelConfig?.provider?.trim() || '';
  const model = agent?.modelConfig?.model?.trim() || '';
  const modelStr =
    provider && model ? `${provider}/${model}` : model || base.L || 'sarvam/sarvam-105b';

  const baseT =
    base.T && typeof base.T === 'object' && !Array.isArray(base.T)
      ? (base.T as Record<string, any>)
      : {};
  const tBlock: Record<string, any> = {};

  if (agent?.toolsConfig?.enabledTools) {
    for (const tool of agent.toolsConfig.enabledTools) {
      tBlock[tool] = baseT[tool] !== undefined ? baseT[tool] : true;
    }
  }
  if (agent?.toolsConfig?.mcpServers) {
    for (const mcp of agent.toolsConfig.mcpServers) {
      const selected = agent.toolsConfig.enabledMcpTools?.[mcp];
      const existing = baseT[mcp];
      if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
        tBlock[mcp] = {
          ...existing,
          ...(Array.isArray(selected) && selected.length > 0 ? { tools: selected } : {}),
        };
        if (Array.isArray(selected) && selected.length === 0 && 'tools' in tBlock[mcp]) {
          delete tBlock[mcp].tools;
        }
      } else {
        tBlock[mcp] =
          Array.isArray(selected) && selected.length > 0
            ? { type: 'mcp', tools: selected }
            : { type: 'mcp' };
      }
    }
  }

  if (Array.isArray(baseT.mcp)) {
    tBlock.mcp = baseT.mcp;
  }
  if (Array.isArray(baseT.utcp)) {
    tBlock.utcp = baseT.utcp;
  }

  const baseI =
    base.I && typeof base.I === 'object' && !Array.isArray(base.I)
      ? (base.I as Record<string, any>)
      : {};
  const rules = agent?.promptConfig?.rules || agent?.identityConfig?.rules || [];
  const ic = agent?.integrationConfig;
  const defaultMemory =
    baseI.memory ||
    `sessions/${(agent?.name || 'agent').toLowerCase().replace(/[^a-z0-9_-]/g, '-')}`;
  const nextI: Record<string, any> = {};

  const memoryVal = ic ? ic.memory.trim() : defaultMemory;
  if (memoryVal) nextI.memory = memoryVal;

  if (ic?.embedModel?.trim()) nextI.embedModel = ic.embedModel.trim();
  else if (!ic && baseI.embedModel) nextI.embedModel = baseI.embedModel;

  if (ic?.knowledge && ic.knowledge.length > 0) {
    nextI.knowledge =
      ic.knowledge.length === 1 && typeof baseI.knowledge === 'string'
        ? ic.knowledge[0]
        : ic.knowledge;
  } else if (!ic && baseI.knowledge !== undefined) {
    nextI.knowledge = baseI.knowledge;
  }

  if (ic?.context !== undefined) {
    const trimmedCtx = ic.context.trim();
    if (trimmedCtx) {
      if (trimmedCtx.startsWith('{') || trimmedCtx.startsWith('[')) {
        try {
          nextI.context = JSON.parse(trimmedCtx);
        } catch {
          nextI.context = trimmedCtx;
        }
      } else {
        nextI.context = trimmedCtx;
      }
    }
  } else if (baseI.context !== undefined) {
    nextI.context = baseI.context;
  }

  if (ic?.state && Object.keys(ic.state).length > 0) {
    nextI.state = ic.state;
  } else if (!ic && baseI.state !== undefined) {
    nextI.state = baseI.state;
  }

  if (ic?.agentId?.trim()) nextI.agentId = ic.agentId.trim();
  else if (!ic && baseI.agentId) nextI.agentId = baseI.agentId;

  if (ic?.email?.trim()) nextI.email = ic.email.trim();
  else if (!ic && baseI.email) nextI.email = baseI.email;

  if (ic?.custom) {
    for (const [k, v] of Object.entries(ic.custom)) {
      if (!k.trim()) continue;
      const trimmed = v.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          nextI[k] = JSON.parse(trimmed);
        } catch {
          nextI[k] = v;
        }
      } else {
        nextI[k] = v;
      }
    }
  } else {
    const knownIKeys = new Set(['memory', 'embedModel', 'knowledge', 'context', 'state', 'agentId', 'email', 'system', 'rules']);
    for (const [k, v] of Object.entries(baseI)) {
      if (!knownIKeys.has(k)) nextI[k] = v;
    }
  }

  // Preserve legacy system / rules only if actually present (don't pollute clean manifests)
  if (agent?.promptConfig?.systemPrompt) nextI.system = agent.promptConfig.systemPrompt;
  else if (baseI.system && !agent?.integrationConfig) nextI.system = baseI.system;
  if (rules.length > 0) nextI.rules = rules;
  else if (baseI.rules && !agent?.integrationConfig) nextI.rules = baseI.rules;

  const baseA =
    base.A && typeof base.A === 'object' && !Array.isArray(base.A)
      ? (base.A as Record<string, any>)
      : {};
  const nextA: Record<string, any> = {
    ...baseA,
    name: agent?.name || baseA.name || 'LiateAgent',
    ...(baseA.version ? { version: baseA.version } : {}),
    intent: agent?.identityConfig?.role || baseA.intent || 'Autonomous Backend Agent on Liate',
  };
  if (agent?.identityConfig?.subagents && agent.identityConfig.subagents.length > 0) {
    nextA.subagents = agent.identityConfig.subagents;
  } else {
    delete nextA.subagents;
  }
  const skills = agent?.identityConfig?.skills || [];
  if (skills.length === 1 && typeof baseA.skills === 'string' && skills[0] === baseA.skills) {
    nextA.skills = baseA.skills;
  } else if (skills.length > 0) {
    nextA.skills = skills;
  } else {
    delete nextA.skills;
  }

  const baseE =
    base.E && typeof base.E === 'object' && !Array.isArray(base.E)
      ? (base.E as Record<string, any>)
      : {};
  const nextE: Record<string, any> = {
    ...baseE,
    ...(agent?.executionConfig?.envVars || {}),
    MAX_TURNS: String(agent?.executionConfig?.maxTurns || baseE.MAX_TURNS || 5),
  };
  if (agent?.executionConfig?.timeoutSeconds && (baseE.TIMEOUT_SECONDS || agent.executionConfig.timeoutSeconds !== 30)) {
    nextE.TIMEOUT_SECONDS = String(agent.executionConfig.timeoutSeconds);
  }
  if (agent?.executionConfig?.hitlApproval) nextE.HITL_APPROVAL = 'true';
  else delete nextE.HITL_APPROVAL;

  const { spec: _ignoredSpec, ...restBase } = base;
  return {
    spec: 'liate/v1',
    ...restBase,
    L: modelStr,
    I: nextI,
    A: nextA,
    T: tBlock,
    E: nextE,
  };
}

export interface RunHistoryEntry {
  id: string;
  agentId: string;
  agentName: string;
  method: AgentSpec['method'];
  endpoint: string;
  timestamp: number;
  latencyMs: number;
  status: 'ok' | 'error';
}

interface StudioState {
  tabs: StudioTab[];
  activeTabId: string;
  activeBlockTab: BlockTab;
  activeResponseTab: ResponseTab;
  activeRightTab: RightTab;
  activeConfigSection: ConfigSection;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;

  // Real liate.cpp runtime status
  runtimeStatus: {
    connected: boolean;
    latencyMs?: number;
    runtimeUrl: string;
    protocol: string;
    checking: boolean;
  };

  // Real execution state
  runState: {
    isRunning: boolean;
    output: string;
    rawJson?: string;
    steps: RunStep[];
    latencyMs?: number;
    error?: string;
    tokenStats?: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
  };

  // Execution history (persisted in localStorage)
  runHistory: RunHistoryEntry[];
  clearRunHistory: () => void;

  // Local/detected agents
  agents: AgentSpec[];
  saveNotice?: { ok: boolean; text: string } | null;
  // On-the-fly secret values (memory only — NEVER persisted to disk or localStorage)
  runtimeKeys: Record<string, string>;
  setRuntimeKey: (key: string, value: string) => void;
  removeRuntimeKey: (key: string) => void;
  addAgent: (agent: AgentSpec) => void;
  mergeRuntimeAgents: (agents: AgentSpec[]) => void;
  saveActiveAgent: () => Promise<void>;
  hydrateAgentManifest: (agentId: string, slug: string) => Promise<void>;

  // Actions
  openTab: (agent: AgentSpec) => void;
  openProtocolTab: (protocol: TabProtocol, title?: string) => void;
  openOrFocusAgentView: (agentId: string, view: AgentViewProtocol) => void;
  switchActiveTabProtocol: (protocol: TabProtocol) => void;
  closeTab: (tabId: string) => void;
  reorderTabs: (activeId: string, overId: string) => void;
  renameAgent: (agentId: string, name: string) => void;
  updateAgentById: (agentId: string, updater: (prev: AgentSpec) => AgentSpec) => void;
  setActiveAgentDescription: (agentId: string, desc: string) => void;
  setActiveTabId: (id: string) => void;
  updateActiveAgent: (updater: (prev: AgentSpec) => AgentSpec) => void;
  updateActiveAgentPayload: (payload: string) => void;
  updateActiveAgentMethod: (method: AgentSpec['method']) => void;
  setActiveBlockTab: (tab: BlockTab) => void;
  setActiveResponseTab: (tab: ResponseTab) => void;
  setActiveRightTab: (tab: RightTab) => void;
  setActiveConfigSection: (section: ConfigSection) => void;
  openConfigSection: (section: ConfigSection) => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  setRuntimeStatus: (status: Partial<StudioState['runtimeStatus']>) => void;
  startRun: () => void;
  addRunStep: (step: RunStep) => void;
  finishRun: (result: {
    output: string;
    rawJson?: string;
    latencyMs: number;
    error?: string;
    tokenStats?: StudioState['runState']['tokenStats'];
  }) => void;
}

const DEFAULT_AGENT: AgentSpec = {
  id: 'starter-agent',
  name: 'Hello Agent',
  endpoint: '/run',
  method: 'POST',
  description: 'First autonomous agent block connected to liate.cpp Runtime',
  payload: JSON.stringify(
    {
      prompt: 'Hello AI Agent World! Summarize the workspace goals.',
    },
    null,
    2
  ),
  headers: {
    'Content-Type': 'application/json',
  },
  auth: {
    type: 'none',
    token: '',
  },
  params: [],
  modelConfig: {
    provider: 'sarvam',
    model: 'sarvam-105b',
    temperature: 0.7,
    maxTokens: 4096,
  },
  promptConfig: {
    systemPrompt: 'You are an autonomous AI backend agent built on Liate. Follow the 5 LIATE layers: Class is an Agent, Agent is an API.',
    rules: [
      'Be concise, deterministic, and direct',
      'Class is an Agent. Agent is an API.',
      'Always respond in structured format when requested'
    ],
  },
  identityConfig: {
    name: 'Hello Agent',
    role: 'Autonomous Developer Assistant',
    subagents: [],
    rules: ['Class is an Agent, Agent is an API'],
  },
  toolsConfig: {
    enabledTools: ['bash'],
    mockTools: false,
    mcpServers: [],
  },
  executionConfig: {
    maxTurns: 5,
    timeoutSeconds: 30,
    hitlApproval: false,
  },
};

const SAVED_AGENTS_KEY = 'liate_studio_saved_agents_v1';
const RUN_HISTORY_KEY = 'liate_studio_run_history_v1';

function loadRunHistory(): RunHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RUN_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function dedupeA2AAgents(agents: AgentSpec[]): AgentSpec[] {
  const seen = new Set<string>();
  const result: AgentSpec[] = [];
  // Iterate backwards so the most recent import wins, then reverse back
  for (let i = agents.length - 1; i >= 0; i--) {
    const a = agents[i];
    const isA2A = Boolean(a.sourceSlug?.startsWith('a2a:'));
    const key = isA2A
      ? `a2a:${a.sourceSlug || ''}|${(a.endpoint || '').replace(/\/+$/, '')}`
      : `id:${a.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(a);
  }
  return result.reverse();
}

function loadSavedAgents(): AgentSpec[] {
  if (typeof window === 'undefined') return [DEFAULT_AGENT];
  try {
    const raw = localStorage.getItem(SAVED_AGENTS_KEY);
    if (!raw) return [DEFAULT_AGENT];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [DEFAULT_AGENT];
    const deduped = dedupeA2AAgents(parsed);
    if (deduped.length !== parsed.length) {
      persistSavedAgents(deduped);
    }
    return deduped;
  } catch {
    return [DEFAULT_AGENT];
  }
}

function sanitizeAgentForStorage(agent: AgentSpec): AgentSpec {
  const rawEnv = agent.executionConfig?.envVars;
  if (!rawEnv || Object.keys(rawEnv).length === 0) return agent;
  const scrubbedEnv: Record<string, string> = {};
  for (const k of Object.keys(rawEnv)) scrubbedEnv[k] = '';
  return {
    ...agent,
    executionConfig: {
      ...agent.executionConfig,
      envVars: scrubbedEnv,
    },
  };
}

function persistSavedAgents(agents: AgentSpec[]) {
  try {
    const toSave = agents
      .filter((a) => !a.id.startsWith('runtime-'))
      .map(sanitizeAgentForStorage);
    localStorage.setItem(SAVED_AGENTS_KEY, JSON.stringify(toSave));
  } catch {
    // ignore storage quota errors
  }
}

export const useStudioStore = create<StudioState>((set, get) => ({
  agents: loadSavedAgents(),
  runHistory: loadRunHistory(),
  clearRunHistory: () => {
    try {
      localStorage.removeItem(RUN_HISTORY_KEY);
    } catch {
      // ignore storage errors
    }
    set({ runHistory: [] });
  },
  saveNotice: null,
  runtimeKeys: {},
  setRuntimeKey: (key, value) =>
    set((state) => ({
      runtimeKeys: { ...state.runtimeKeys, [key]: value },
    })),
  removeRuntimeKey: (key) =>
    set((state) => {
      const next = { ...state.runtimeKeys };
      delete next[key];
      return { runtimeKeys: next };
    }),
  tabs: [],
  activeTabId: '',
  activeBlockTab: 'payload',
  activeResponseTab: 'output',
  activeRightTab: 'ai',
  activeConfigSection: 'models',
  leftPanelOpen: true,
  rightPanelOpen: false,

  addAgent: (agent) =>
    set((state) => {
      const isA2A = Boolean(agent.sourceSlug?.startsWith('a2a:'));
      const existing = state.agents.find(
        (a) =>
          a.id === agent.id ||
          (isA2A &&
            a.sourceSlug?.startsWith('a2a:') &&
            (a.sourceSlug === agent.sourceSlug ||
              (agent.endpoint && a.endpoint === agent.endpoint)))
      );
      if (existing) {
        if (!isA2A) return state;
        const mergedEnv: Record<string, string> = {
          ...(agent.executionConfig?.envVars || {}),
        };
        for (const [k, v] of Object.entries(existing.executionConfig?.envVars || {})) {
          if (v && v.trim()) mergedEnv[k] = v;
        }
        const merged: AgentSpec = {
          ...agent,
          id: existing.id,
          executionConfig: { ...agent.executionConfig, envVars: mergedEnv },
        };
        const nextAgents = state.agents.map((a) => (a.id === existing.id ? merged : a));
        const nextTabs = state.tabs.map((t) =>
          t.sourceAgentId === existing.id || t.agent.id === existing.id
            ? { ...t, agent: merged }
            : t
        );
        persistSavedAgents(nextAgents);
        return { agents: nextAgents, tabs: nextTabs };
      }
      const nextAgents = [...state.agents, agent];
      persistSavedAgents(nextAgents);
      return { agents: nextAgents };
    }),

  mergeRuntimeAgents: (runtimeAgents) =>
    set((state) => {
      const existingIds = new Set(state.agents.map((a) => a.id));
      const updated = state.agents.map((existing) => {
        const match = runtimeAgents.find((r) => r.id === existing.id);
        if (!match) return existing;
        return existing.sourceSlug ? existing : { ...existing, sourceSlug: match.sourceSlug };
      });
      const newItems = runtimeAgents.filter((a) => !existingIds.has(a.id));
      if (newItems.length === 0 && updated.every((u, i) => u === state.agents[i])) return state;
      return { agents: [...updated, ...newItems] };
    }),

  hydrateAgentManifest: async (agentId, slug) => {
    try {
      const res = await studioFetch(`/api/manifests/${encodeURIComponent(slug)}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data.manifest) return;
      set((state) => {
        const apply = (a: AgentSpec) =>
          a.id === agentId
            ? applyManifestToAgent(a, data.manifest, { slug: data.slug, path: data.path })
            : a;
        return {
          agents: state.agents.map(apply),
          tabs: state.tabs.map((t) =>
            t.id === agentId || t.sourceAgentId === agentId || t.agent.id === agentId
              ? { ...t, agent: apply(t.agent) }
              : t
          ),
        };
      });
    } catch {
      // ignore offline studio server
    }
  },

  saveActiveAgent: async () => {
    const state = get();
    const activeTab = state.tabs.find((t) => t.id === state.activeTabId);
    if (!activeTab) return;

    const slug =
      activeTab.agent.sourceSlug ||
      (activeTab.agent.id.startsWith('runtime-')
        ? activeTab.agent.id.slice('runtime-'.length)
        : undefined);
    const nextManifest = toLiateJson(activeTab.agent);
    const updatedAgent: AgentSpec = {
      ...activeTab.agent,
      ...(slug ? { sourceSlug: slug } : {}),
      rawManifest: nextManifest,
    };

    const nextAgents = state.agents.some((a) => a.id === updatedAgent.id)
      ? state.agents.map((a) => (a.id === updatedAgent.id ? updatedAgent : a))
      : [...state.agents, updatedAgent];
    persistSavedAgents(nextAgents);

    set({
      agents: nextAgents,
      tabs: state.tabs.map((t) =>
        t.id === state.activeTabId ||
        t.agent.id === updatedAgent.id ||
        t.sourceAgentId === updatedAgent.id
          ? { ...t, agent: updatedAgent, isDirty: false }
          : t
      ),
    });

    if (slug && !slug.startsWith('a2a:')) {
      try {
        const res = await studioFetch(`/api/manifests/${encodeURIComponent(slug)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ manifest: nextManifest }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ok) {
          set({ saveNotice: { ok: true, text: `Saved ${data.path}` } });
          toast.success('Saved liate.json');
        } else {
          const msg = data?.error || `HTTP ${res.status}`;
          set({ saveNotice: { ok: false, text: msg } });
          toast.error(`Save failed: ${msg}`);
        }
      } catch {
        set({ saveNotice: { ok: false, text: 'Disk save failed (server offline)' } });
        toast.error('Disk save failed (server offline)');
      }
    } else {
      set({ saveNotice: { ok: true, text: 'Saved locally' } });
      toast.success('Saved locally');
    }
    setTimeout(() => set({ saveNotice: null }), 2600);
  },

  runtimeStatus: {
    connected: false,
    runtimeUrl: 'http://127.0.0.1:7071',
    protocol: 'liate.blood',
    checking: true,
  },

  runState: {
    isRunning: false,
    output: '',
    steps: [],
  },

  openTab: (agent) =>
    set((state) => {
      const nextAgents = state.agents.some((a) => a.id === agent.id)
        ? state.agents
        : [...state.agents, agent];
      const existing = state.tabs.find((t) => t.id === agent.id);
      if (existing) {
        return { activeTabId: existing.id, agents: nextAgents };
      }
      return {
        agents: nextAgents,
        tabs: [
          ...state.tabs,
          { id: agent.id, agent, protocol: 'lapi', sourceAgentId: agent.id },
        ],
        activeTabId: agent.id,
      };
    }),

  openProtocolTab: (protocol, title) =>
    set((state) => {
      const stamp = Date.now().toString().slice(-4);
      const labels: Record<TabProtocol, string> = {
        lapi: `Agent_${stamp}`,
        'agent-spec': `liate_${stamp}.json`,
        'agents-api': `AgentsAPI_${stamp}`,
        http: `HTTP_${stamp}`,
        flow: `Flow_${stamp}`,
        doc: `Doc_${stamp}`,
        dataset: `Dataset_${stamp}`,
        diff: `SpecDiff_${stamp}`,
      };
      const id = `proto-${protocol}-${Date.now()}`;
      const endpoint =
        protocol === 'agents-api'
          ? `${state.runtimeStatus.runtimeUrl}/v1/agent/run`
          : protocol === 'lapi' || protocol === 'http'
          ? '/run'
          : '';
      const method: AgentSpec['method'] =
        protocol === 'lapi' || protocol === 'agents-api' || protocol === 'http'
          ? 'POST'
          : 'GET';
      const tabAgent: AgentSpec = {
        ...DEFAULT_AGENT,
        id,
        name: title || labels[protocol],
        endpoint,
        method,
      };
      return {
        tabs: [...state.tabs, { id, agent: tabAgent, protocol }],
        activeTabId: id,
      };
    }),

  openOrFocusAgentView: (agentId, view) =>
    set((state) => {
      const existingViewTab = state.tabs.find(
        (t) =>
          (t.sourceAgentId === agentId || t.agent.id === agentId || t.id === agentId) &&
          (t.protocol || 'lapi') === view
      );
      if (existingViewTab) {
        return { activeTabId: existingViewTab.id };
      }

      const baseAgent =
        state.tabs.find(
          (t) => t.sourceAgentId === agentId || t.agent.id === agentId || t.id === agentId
        )?.agent || state.agents.find((a) => a.id === agentId);
      if (!baseAgent) return state;

      const canonicalId = baseAgent.id;
      const nextId = view === 'lapi' ? canonicalId : `${canonicalId}::${view}`;
      const existingById = state.tabs.find((t) => t.id === nextId);
      if (existingById) {
        return {
          activeTabId: existingById.id,
          tabs: state.tabs.map((t) =>
            t.id === nextId
              ? { ...t, protocol: view, sourceAgentId: canonicalId, agent: baseAgent }
              : t
          ),
        };
      }

      const nextAgents = state.agents.some((a) => a.id === canonicalId)
        ? state.agents
        : [...state.agents, baseAgent];
      return {
        agents: nextAgents,
        tabs: [
          ...state.tabs,
          {
            id: nextId,
            agent: baseAgent,
            protocol: view,
            sourceAgentId: canonicalId,
          },
        ],
        activeTabId: nextId,
      };
    }),

  switchActiveTabProtocol: (protocol) =>
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === state.activeTabId ? { ...t, protocol } : t
      ),
    })),

  closeTab: (tabId) =>
    set((state) => {
      const newTabs = state.tabs.filter((t) => t.id !== tabId);
      if (newTabs.length === 0) {
        return { tabs: [], activeTabId: '' };
      }
      const newActive =
        state.activeTabId === tabId ? newTabs[newTabs.length - 1].id : state.activeTabId;
      return { tabs: newTabs, activeTabId: newActive };
    }),

  reorderTabs: (activeId, overId) =>
    set((state) => {
      const oldIndex = state.tabs.findIndex((t) => t.id === activeId);
      const newIndex = state.tabs.findIndex((t) => t.id === overId);
      if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return state;
      const next = [...state.tabs];
      const [moved] = next.splice(oldIndex, 1);
      next.splice(newIndex, 0, moved);
      return { tabs: next };
    }),

  renameAgent: (agentId, name) =>
    set((state) => {
      const clean = name.trim();
      if (!clean) return state;
      const nextAgents = state.agents.map((a) => (a.id === agentId ? { ...a, name: clean } : a));
      const nextTabs = state.tabs.map((t) =>
        t.id === agentId || t.sourceAgentId === agentId || t.agent.id === agentId
          ? { ...t, agent: { ...t.agent, name: clean }, isDirty: true }
          : t
      );
      persistSavedAgents(nextAgents);
      return { agents: nextAgents, tabs: nextTabs };
    }),

  updateAgentById: (agentId, updater) =>
    set((state) => {
      const current =
        state.tabs.find(
          (t) => t.sourceAgentId === agentId || t.agent.id === agentId || t.id === agentId
        )?.agent || state.agents.find((a) => a.id === agentId);
      if (!current) return state;
      const updated = updater(current);
      const nextAgents = state.agents.some((a) => a.id === agentId)
        ? state.agents.map((a) => (a.id === agentId ? updated : a))
        : state.agents;
      const nextTabs = state.tabs.map((t) =>
        t.id === agentId || t.sourceAgentId === agentId || t.agent.id === agentId
          ? { ...t, agent: updated, isDirty: true }
          : t
      );
      return { agents: nextAgents, tabs: nextTabs };
    }),

  setActiveAgentDescription: (agentId, desc) =>
    set((state) => {
      const nextAgents = state.agents.map((a) =>
        a.id === agentId ? { ...a, description: desc } : a
      );
      const nextTabs = state.tabs.map((t) =>
        t.id === agentId || t.sourceAgentId === agentId || t.agent.id === agentId
          ? { ...t, agent: { ...t.agent, description: desc }, isDirty: true }
          : t
      );
      return { agents: nextAgents, tabs: nextTabs };
    }),

  setActiveTabId: (id) => set({ activeTabId: id }),

  updateActiveAgent: (updater) =>
    set((state) => {
      const activeTab = state.tabs.find((t) => t.id === state.activeTabId);
      if (!activeTab) return state;
      const targetAgentId = activeTab.sourceAgentId || activeTab.agent.id;
      const updatedAgent = updater(activeTab.agent);
      return {
        agents: state.agents.some((a) => a.id === targetAgentId)
          ? state.agents.map((a) => (a.id === targetAgentId ? updatedAgent : a))
          : state.agents,
        tabs: state.tabs.map((t) =>
          t.id === state.activeTabId ||
          t.sourceAgentId === targetAgentId ||
          t.agent.id === targetAgentId
            ? { ...t, agent: updatedAgent, isDirty: true }
            : t
        ),
      };
    }),

  updateActiveAgentPayload: (payload: string) =>
    set((state) => {
      const activeTab = state.tabs.find((t) => t.id === state.activeTabId);
      if (!activeTab) return state;
      const targetAgentId = activeTab.sourceAgentId || activeTab.agent.id;
      return {
        agents: state.agents.some((a) => a.id === targetAgentId)
          ? state.agents.map((a) => (a.id === targetAgentId ? { ...a, payload } : a))
          : state.agents,
        tabs: state.tabs.map((t) =>
          t.id === state.activeTabId ||
          t.sourceAgentId === targetAgentId ||
          t.agent.id === targetAgentId
            ? { ...t, agent: { ...t.agent, payload }, isDirty: true }
            : t
        ),
      };
    }),

  updateActiveAgentMethod: (method: AgentSpec['method']) =>
    set((state) => {
      const activeTab = state.tabs.find((t) => t.id === state.activeTabId);
      if (!activeTab) return state;
      const targetAgentId = activeTab.sourceAgentId || activeTab.agent.id;
      return {
        agents: state.agents.some((a) => a.id === targetAgentId)
          ? state.agents.map((a) => (a.id === targetAgentId ? { ...a, method } : a))
          : state.agents,
        tabs: state.tabs.map((t) =>
          t.id === state.activeTabId ||
          t.sourceAgentId === targetAgentId ||
          t.agent.id === targetAgentId
            ? { ...t, agent: { ...t.agent, method }, isDirty: true }
            : t
        ),
      };
    }),

  setActiveBlockTab: (tab) => set({ activeBlockTab: tab }),
  setActiveResponseTab: (tab) => set({ activeResponseTab: tab }),
  setActiveRightTab: (tab) => set({ activeRightTab: tab }),
  setActiveConfigSection: (section) => set({ activeConfigSection: section }),
  openConfigSection: (section) =>
    set({ activeRightTab: 'config', activeConfigSection: section, rightPanelOpen: true }),

  toggleLeftPanel: () => set((state) => ({ leftPanelOpen: !state.leftPanelOpen })),
  toggleRightPanel: () => set((state) => ({ rightPanelOpen: !state.rightPanelOpen })),

  setRuntimeStatus: (status) =>
    set((state) => ({
      runtimeStatus: { ...state.runtimeStatus, ...status },
    })),

  startRun: () =>
    set({
      runState: {
        isRunning: true,
        output: '',
        rawJson: undefined,
        steps: [],
        error: undefined,
        latencyMs: undefined,
      },
    }),

  addRunStep: (step) =>
    set((state) => ({
      runState: {
        ...state.runState,
        steps: [...state.runState.steps, step],
      },
    })),

  finishRun: ({ output, rawJson, latencyMs, error, tokenStats }) =>
    set((state) => {
      const activeTab = state.tabs.find((t) => t.id === state.activeTabId);
      let nextHistory = state.runHistory;
      if (activeTab) {
        const entry: RunHistoryEntry = {
          id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          agentId: activeTab.agent.id,
          agentName: activeTab.agent.name,
          method: activeTab.agent.method,
          endpoint: activeTab.agent.endpoint || '/run',
          timestamp: Date.now(),
          latencyMs,
          status: error ? 'error' : 'ok',
        };
        nextHistory = [entry, ...state.runHistory].slice(0, 60);
        try {
          localStorage.setItem(RUN_HISTORY_KEY, JSON.stringify(nextHistory));
        } catch {
          // ignore storage errors
        }
      }
      return {
        runHistory: nextHistory,
        runState: {
          ...state.runState,
          isRunning: false,
          output,
          rawJson,
          latencyMs,
          error,
          tokenStats,
        },
      };
    }),
}));

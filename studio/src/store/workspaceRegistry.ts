import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

export interface McpToolDef {
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
  estTokens?: number;
}

export type McpSourceKind = 'custom' | 'remote' | 'provider';
export type McpProviderId = 'composio' | 'smithery' | 'github' | 'custom';

export interface McpSource {
  id: string;
  name: string;
  kind: McpSourceKind;
  provider?: McpProviderId;
  endpoint?: string;
  command?: string;
  connected: boolean;
  tools: McpToolDef[];
  enabledTools: string[];
  /** True when the entry is a local catalog template rather than a live OAuth connection. */
  isSample?: boolean;
  note?: string;
}

export type SkillSource = 'local' | 'skills.sh';

export interface SkillEntry {
  id: string;
  slug: string;
  title: string;
  summary: string;
  path: string;
  content: string;
  enabled: boolean;
  source: SkillSource;
}

export interface UiFlags {
  agui: boolean;
  a2ui: boolean;
  mcpApps: boolean;
}

export interface PayConfig {
  enabled: boolean;
  provider: 'mpp' | 'x402';
  maxUsdPerRun: number;
}

export interface IdentityConfig {
  enabled: boolean;
  agentMailAddress?: string;
  oidcIssuer?: string;
  ownerAttribution?: string;
}

export interface HostConfig {
  ahpSync: boolean;
  acpEnabled: boolean;
}

export interface AgentBinding {
  shipped: boolean;
  ui: UiFlags;
  delegates: string[];
  pay: PayConfig;
  identity: IdentityConfig;
  host: HostConfig;
}

export interface AgentBindingPatch {
  shipped?: boolean;
  ui?: Partial<UiFlags>;
  delegates?: string[];
  pay?: Partial<PayConfig>;
  identity?: Partial<IdentityConfig>;
  host?: Partial<HostConfig>;
}

export type SidebarPanelId =
  | 'collections'
  | 'hub'
  | 'environments'
  | 'specs'
  | 'datasets'
  | 'mocks'
  | 'monitors'
  | 'toolsets'
  | 'flows'
  | 'documents'
  | 'webhooks';

export const DEFAULT_VISIBLE_PANELS: Record<SidebarPanelId, boolean> = {
  collections: true,
  hub: true,
  environments: true,
  specs: true,
  datasets: true,
  mocks: true,
  monitors: true,
  toolsets: true,
  flows: true,
  documents: true,
  webhooks: true,
};

export const DEFAULT_AGENT_BINDING: AgentBinding = {
  shipped: false,
  ui: {
    agui: true,
    a2ui: false,
    mcpApps: false,
  },
  delegates: [],
  pay: {
    enabled: false,
    provider: 'mpp',
    maxUsdPerRun: 0.25,
  },
  identity: {
    enabled: false,
    agentMailAddress: '',
    oidcIssuer: '',
    ownerAttribution: '',
  },
  host: {
    ahpSync: false,
    acpEnabled: false,
  },
};

const SEED_MCP_SOURCES: McpSource[] = [
  {
    id: 'local-sqlite',
    name: 'Local SQLite',
    kind: 'custom',
    provider: 'custom',
    command: 'liate-mcp-sqlite ./workspace.db',
    connected: true,
    note: 'Local stdio server template backed by workspace SQLite.',
    tools: [
      {
        name: 'query_sql',
        description: 'Run a read-only SQL query against the local workspace SQLite database.',
        inputSchema: {
          type: 'object',
          properties: {
            sql: { type: 'string', description: 'SELECT statement to execute' },
          },
          required: ['sql'],
        },
        estTokens: 145,
      },
      {
        name: 'list_tables',
        description: 'List tables and views in the local SQLite database.',
        inputSchema: { type: 'object', properties: {} },
        estTokens: 60,
      },
      {
        name: 'describe_table',
        description: 'Return column definitions and indexes for a table.',
        inputSchema: {
          type: 'object',
          properties: {
            table: { type: 'string', description: 'Table name' },
          },
          required: ['table'],
        },
        estTokens: 95,
      },
    ],
    enabledTools: ['query_sql', 'list_tables'],
  },
  {
    id: 'composio-github',
    name: 'GitHub',
    kind: 'provider',
    provider: 'composio',
    endpoint: 'https://mcp.composio.dev/github',
    connected: false,
    isSample: true,
    note: 'Catalog sample — connect via managed OAuth in liate.dev/@ or supply a remote endpoint.',
    tools: [
      {
        name: 'create_issue',
        description: 'Create an issue in a GitHub repository.',
        inputSchema: {
          type: 'object',
          properties: {
            repo: { type: 'string', description: 'owner/name' },
            title: { type: 'string' },
            body: { type: 'string' },
          },
          required: ['repo', 'title'],
        },
        estTokens: 165,
      },
      {
        name: 'list_pull_requests',
        description: 'List open or closed pull requests for a repository.',
        inputSchema: {
          type: 'object',
          properties: {
            repo: { type: 'string', description: 'owner/name' },
            state: { type: 'string', enum: ['open', 'closed', 'all'] },
          },
          required: ['repo'],
        },
        estTokens: 140,
      },
      {
        name: 'get_repo',
        description: 'Fetch repository metadata and default branch details.',
        inputSchema: {
          type: 'object',
          properties: {
            repo: { type: 'string', description: 'owner/name' },
          },
          required: ['repo'],
        },
        estTokens: 90,
      },
    ],
    enabledTools: [],
  },
  {
    id: 'remote-fetch',
    name: 'Remote Fetch',
    kind: 'remote',
    provider: 'custom',
    endpoint: 'https://example.com/mcp/sse',
    connected: false,
    isSample: true,
    note: 'Remote SSE/HTTP template — replace endpoint with your live MCP server URL.',
    tools: [
      {
        name: 'fetch_url',
        description: 'Fetch a public URL over HTTP and return its body.',
        inputSchema: {
          type: 'object',
          properties: {
            url: { type: 'string', format: 'uri' },
          },
          required: ['url'],
        },
        estTokens: 110,
      },
      {
        name: 'extract_markdown',
        description: 'Fetch a web page and extract clean readable Markdown.',
        inputSchema: {
          type: 'object',
          properties: {
            url: { type: 'string', format: 'uri' },
          },
          required: ['url'],
        },
        estTokens: 120,
      },
    ],
    enabledTools: ['fetch_url'],
  },
];

const SEED_SKILLS: SkillEntry[] = [
  {
    id: 'skill-workspace-default',
    slug: 'workspace-guide',
    title: 'Workspace Guide',
    summary: 'Default agent instructions, tone, and structured output guidelines.',
    path: './SKILL.md',
    content: [
      '---',
      'name: workspace-guide',
      'description: Default instructions for this Liate agent collection.',
      '---',
      '',
      '# Workspace Guide',
      '',
      '- Be concise, accurate, and direct.',
      '- Prefer structured outputs and tool calls over guessing.',
      '- Cite tool outputs clearly when summarizing results.',
      '',
    ].join('\n'),
    enabled: true,
    source: 'local',
  },
];

export interface WorkspaceRegistryData {
  mcpSources: McpSource[];
  skills: SkillEntry[];
  bindings: Record<string, AgentBinding>;
  visiblePanels: Record<SidebarPanelId, boolean>;
}

export interface WorkspaceRegistryState extends WorkspaceRegistryData {
  toggleSidebarPanel: (id: SidebarPanelId) => void;
  setSidebarPanelVisible: (id: SidebarPanelId, visible: boolean) => void;
  toggleShipped: (agentId: string) => void;
  isShipped: (agentId: string) => boolean;
  getBinding: (agentId: string) => AgentBinding;
  updateBinding: (agentId: string, partial: AgentBindingPatch) => void;
  addMcpSource: (src: McpSource) => void;
  updateMcpSource: (id: string, partial: Partial<McpSource>) => void;
  removeMcpSource: (id: string) => void;
  toggleMcpConnected: (id: string, connected?: boolean) => void;
  toggleMcpTool: (sourceId: string, toolName: string) => void;
  addSkill: (skill: SkillEntry) => void;
  updateSkill: (id: string, partial: Partial<SkillEntry>) => void;
  removeSkill: (id: string) => void;
}

function mergeBinding(existing: AgentBinding | undefined, patch?: AgentBindingPatch): AgentBinding {
  const base = existing ?? DEFAULT_AGENT_BINDING;
  return {
    shipped: patch?.shipped ?? base.shipped,
    ui: {
      ...DEFAULT_AGENT_BINDING.ui,
      ...base.ui,
      ...(patch?.ui ?? {}),
    },
    delegates: patch?.delegates ? [...patch.delegates] : [...base.delegates],
    pay: {
      ...DEFAULT_AGENT_BINDING.pay,
      ...base.pay,
      ...(patch?.pay ?? {}),
    },
    identity: {
      ...DEFAULT_AGENT_BINDING.identity,
      ...base.identity,
      ...(patch?.identity ?? {}),
    },
    host: {
      ...DEFAULT_AGENT_BINDING.host,
      ...base.host,
      ...(patch?.host ?? {}),
    },
  };
}

function toMcpRef(src: McpSource): string {
  if (src.provider && src.provider !== 'custom') {
    const prefix = `${src.provider}-`;
    const suffix = src.id.startsWith(prefix) ? src.id.slice(prefix.length) : src.id;
    return `${src.provider}/${suffix}`;
  }
  return src.id;
}

/**
 * Writes thin `liate/v1` registry references into a manifest without mutating the input
 * and without dumping raw tool schemas or skill bodies inline.
 */
export function applyRegistryToManifest(
  manifest: Record<string, any>,
  agentId: string,
  state: Pick<WorkspaceRegistryState, 'mcpSources' | 'skills' | 'bindings'>
): Record<string, any> {
  const base = manifest && typeof manifest === 'object' ? JSON.parse(JSON.stringify(manifest)) : {};
  const { spec: _ignoredSpec, ...rest } = base;
  const binding = mergeBinding(state.bindings[agentId]);

  const baseA =
    rest.A && typeof rest.A === 'object' && !Array.isArray(rest.A)
      ? (rest.A as Record<string, any>)
      : {};
  const baseI =
    rest.I && typeof rest.I === 'object' && !Array.isArray(rest.I)
      ? (rest.I as Record<string, any>)
      : {};
  const baseT =
    rest.T && typeof rest.T === 'object' && !Array.isArray(rest.T)
      ? (rest.T as Record<string, any>)
      : {};
  const baseE =
    rest.E && typeof rest.E === 'object' && !Array.isArray(rest.E)
      ? (rest.E as Record<string, any>)
      : {};

  // Sync thin skill path refs while keeping custom unregistered paths intact.
  const registrySkillPaths = new Set(state.skills.map((s) => s.path));
  const existingSkillPaths = Array.isArray(baseA.skills)
    ? baseA.skills.filter((p: unknown): p is string => typeof p === 'string')
    : typeof baseA.skills === 'string' && baseA.skills.trim()
    ? [baseA.skills.trim()]
    : [];
  const customPaths = existingSkillPaths.filter((p) => !registrySkillPaths.has(p));
  const enabledSkillPaths = state.skills.filter((s) => s.enabled).map((s) => s.path);
  const mergedSkills = Array.from(new Set([...enabledSkillPaths, ...customPaths]));

  const nextA: Record<string, any> = {
    ...baseA,
    skills: mergedSkills,
    ui: {
      agui: binding.ui.agui,
      a2ui: binding.ui.a2ui,
      mcpApps: binding.ui.mcpApps,
    },
    delegates: [...binding.delegates],
  };

  // Thin MCP allowlist refs only — never inline inputSchema, descriptions, or token counts.
  const mcpRefs = state.mcpSources
    .filter((src) => src.connected || src.enabledTools.length > 0)
    .map((src) => ({
      ref: toMcpRef(src),
      enabled: src.connected,
      tools: [...src.enabledTools],
    }));

  const nextT: Record<string, any> = {
    ...baseT,
    mcp: mcpRefs,
    ...(Array.isArray(baseT.utcp) ? { utcp: baseT.utcp } : {}),
  };

  const nextIdentity: Record<string, any> = {
    enabled: binding.identity.enabled,
  };
  if (binding.identity.agentMailAddress?.trim()) {
    nextIdentity.agentMailAddress = binding.identity.agentMailAddress.trim();
  }
  if (binding.identity.oidcIssuer?.trim()) {
    nextIdentity.oidcIssuer = binding.identity.oidcIssuer.trim();
  }
  if (binding.identity.ownerAttribution?.trim()) {
    nextIdentity.ownerAttribution = binding.identity.ownerAttribution.trim();
  }

  const nextI: Record<string, any> = {
    ...baseI,
    identity: nextIdentity,
  };

  const nextE: Record<string, any> = {
    ...baseE,
    pay: {
      enabled: binding.pay.enabled,
      provider: binding.pay.provider,
      maxUsdPerRun: binding.pay.maxUsdPerRun,
    },
  };
  if (binding.host.ahpSync || binding.host.acpEnabled || baseE.host) {
    nextE.host = {
      ahpSync: binding.host.ahpSync,
      acpEnabled: binding.host.acpEnabled,
    };
  }

  return {
    spec: 'liate/v1',
    ...rest,
    I: nextI,
    A: nextA,
    T: nextT,
    E: nextE,
  };
}

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

const REGISTRY_STORAGE_KEY = 'liate_studio_registry_v1';

export const useWorkspaceRegistry = create<WorkspaceRegistryState>()(
  persist(
    (set, get) => ({
      mcpSources: SEED_MCP_SOURCES,
      skills: SEED_SKILLS,
      bindings: {},
      visiblePanels: { ...DEFAULT_VISIBLE_PANELS },

      toggleSidebarPanel: (id) =>
        set((state) => ({
          visiblePanels: {
            ...DEFAULT_VISIBLE_PANELS,
            ...state.visiblePanels,
            [id]: !(state.visiblePanels[id] ?? true),
          },
        })),

      setSidebarPanelVisible: (id, visible) =>
        set((state) => ({
          visiblePanels: {
            ...DEFAULT_VISIBLE_PANELS,
            ...state.visiblePanels,
            [id]: visible,
          },
        })),

      toggleShipped: (agentId) =>
        set((state) => {
          const current = mergeBinding(state.bindings[agentId]);
          return {
            bindings: {
              ...state.bindings,
              [agentId]: {
                ...current,
                shipped: !current.shipped,
              },
            },
          };
        }),

      isShipped: (agentId) => Boolean(get().bindings[agentId]?.shipped),

      getBinding: (agentId) => mergeBinding(get().bindings[agentId]),

      updateBinding: (agentId, partial) =>
        set((state) => ({
          bindings: {
            ...state.bindings,
            [agentId]: mergeBinding(state.bindings[agentId], partial),
          },
        })),

      addMcpSource: (src) =>
        set((state) => ({
          mcpSources: state.mcpSources.some((item) => item.id === src.id)
            ? state.mcpSources.map((item) => (item.id === src.id ? src : item))
            : [...state.mcpSources, src],
        })),

      updateMcpSource: (id, partial) =>
        set((state) => ({
          mcpSources: state.mcpSources.map((item) =>
            item.id === id ? { ...item, ...partial } : item
          ),
        })),

      removeMcpSource: (id) =>
        set((state) => ({
          mcpSources: state.mcpSources.filter((item) => item.id !== id),
        })),

      toggleMcpConnected: (id, connected) =>
        set((state) => ({
          mcpSources: state.mcpSources.map((item) =>
            item.id === id
              ? { ...item, connected: connected !== undefined ? connected : !item.connected }
              : item
          ),
        })),

      toggleMcpTool: (sourceId, toolName) =>
        set((state) => ({
          mcpSources: state.mcpSources.map((item) => {
            if (item.id !== sourceId) return item;
            const exists = item.enabledTools.includes(toolName);
            return {
              ...item,
              enabledTools: exists
                ? item.enabledTools.filter((t) => t !== toolName)
                : [...item.enabledTools, toolName],
            };
          }),
        })),

      addSkill: (skill) =>
        set((state) => ({
          skills: state.skills.some((item) => item.id === skill.id)
            ? state.skills.map((item) => (item.id === skill.id ? skill : item))
            : [...state.skills, skill],
        })),

      updateSkill: (id, partial) =>
        set((state) => ({
          skills: state.skills.map((item) =>
            item.id === id ? { ...item, ...partial } : item
          ),
        })),

      removeSkill: (id) =>
        set((state) => ({
          skills: state.skills.filter((item) => item.id !== id),
        })),
    }),
    {
      name: REGISTRY_STORAGE_KEY,
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? window.localStorage : noopStorage
      ),
      partialize: (state) => ({
        mcpSources: state.mcpSources,
        skills: state.skills,
        bindings: state.bindings,
        visiblePanels: state.visiblePanels,
      }),
      merge: (persisted, current) => {
        const data = (persisted ?? {}) as Partial<WorkspaceRegistryData>;
        return {
          ...current,
          mcpSources: Array.isArray(data.mcpSources) ? data.mcpSources : current.mcpSources,
          skills: Array.isArray(data.skills) ? data.skills : current.skills,
          bindings: data.bindings && typeof data.bindings === 'object' ? data.bindings : current.bindings,
          visiblePanels: {
            ...DEFAULT_VISIBLE_PANELS,
            ...(data.visiblePanels && typeof data.visiblePanels === 'object' ? data.visiblePanels : {}),
          },
        };
      },
    }
  )
);

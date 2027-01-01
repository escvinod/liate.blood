import type { AgentSpec, AgentViewProtocol, TabProtocol } from '../../store/studioStore';

export type AgentTreeNodeKind =
  | 'folder'
  | 'agent'
  | 'view'
  | 'capability';

export interface AgentTreeNode {
  id: string;
  name: string;
  kind: AgentTreeNodeKind;
  agent?: AgentSpec;
  parentAgentId?: string;
  view?: AgentViewProtocol;
  protocol?: TabProtocol;
  badge?: string;
  tooltip?: string;
  iconKey?:
    | 'page'
    | 'spec'
    | 'api'
    | 'skills'
    | 'knowledge'
    | 'mcp'
    | 'utcp'
    | 'workflow'
    | 'schedule'
    | 'approvals'
    | 'a2a'
    | 'agui'
    | 'a2ui'
    | 'mcp-apps'
    | 'agent-id'
    | 'pay'
    | 'ahp'
    | 'dataset';
  children?: AgentTreeNode[];
}

function extractRawA(agent: AgentSpec): Record<string, any> {
  const m = agent.rawManifest;
  if (!m || typeof m !== 'object') return {};
  return ((m.A ?? m.agent) as Record<string, any>) || {};
}

function extractRawI(agent: AgentSpec): Record<string, any> {
  const m = agent.rawManifest;
  if (!m || typeof m !== 'object') return {};
  return ((m.I ?? m.integration) as Record<string, any>) || {};
}

function countMcpRefs(agent: AgentSpec): number {
  const fromCfg = agent.toolsConfig?.mcpServers?.length || 0;
  if (fromCfg > 0) return fromCfg;
  const rawT = agent.rawManifest?.T ?? agent.rawManifest?.tools;
  if (Array.isArray(rawT)) {
    return rawT.filter((item) => typeof item === 'string' && item.startsWith('mcp:')).length;
  }
  if (rawT && typeof rawT === 'object' && rawT.mcp) {
    return Array.isArray(rawT.mcp) ? rawT.mcp.length : Object.keys(rawT.mcp).length;
  }
  return 0;
}

/**
 * Builds the calm Notion-style Agent Tree for a single agent.
 * Only Page, liate.json, and API appear by default; additional capabilities
 * expand strictly when configured in liate.json or added by the user.
 */
export function buildAgentTreeChildren(agent: AgentSpec): AgentTreeNode[] {
  const rawA = extractRawA(agent);
  const rawI = extractRawI(agent);
  const rawProtocols = (agent.rawManifest?.protocols ?? rawA.protocols ?? {}) as Record<string, any>;

  const children: AgentTreeNode[] = [
    {
      id: `${agent.id}::node::page`,
      name: 'Page',
      kind: 'view',
      parentAgentId: agent.id,
      view: 'lapi',
      iconKey: 'page',
      tooltip: 'Living Agent Page (inline output, Trace & Notes)',
    },
    {
      id: `${agent.id}::node::spec`,
      name: 'liate.json',
      kind: 'view',
      parentAgentId: agent.id,
      view: 'agent-spec',
      iconKey: 'spec',
      tooltip: 'Pure L·I·A·T·E agent definition',
    },
    {
      id: `${agent.id}::node::api`,
      name: 'API',
      kind: 'view',
      parentAgentId: agent.id,
      view: 'agents-api',
      iconKey: 'api',
      tooltip: 'Headless /run, /stream, /a2a endpoint',
    },
  ];

  // Context: Skills
  const skillCount =
    (agent.identityConfig?.skills?.length || 0) ||
    (Array.isArray(rawA.skills) ? rawA.skills.length : 0);
  if (skillCount > 0) {
    children.push({
      id: `${agent.id}::node::skills`,
      name: 'SKILL.md',
      kind: 'capability',
      parentAgentId: agent.id,
      protocol: 'doc',
      iconKey: 'skills',
      badge: skillCount > 0 ? String(skillCount) : undefined,
      tooltip: 'Context & skill instructions',
    });
  }

  // Context: Knowledge
  const knowledgeList = agent.integrationConfig?.knowledge || rawI.knowledge;
  const hasKnowledge = Array.isArray(knowledgeList)
    ? knowledgeList.length > 0
    : typeof knowledgeList === 'string' && knowledgeList.trim().length > 0;
  if (hasKnowledge) {
    children.push({
      id: `${agent.id}::node::knowledge`,
      name: 'Knowledge',
      kind: 'capability',
      parentAgentId: agent.id,
      protocol: 'doc',
      iconKey: 'knowledge',
      badge: Array.isArray(knowledgeList) ? String(knowledgeList.length) : undefined,
      tooltip: 'Auto-recalled knowledge docs',
    });
  }

  // Tools: MCP
  const mcpCount = countMcpRefs(agent);
  if (mcpCount > 0) {
    children.push({
      id: `${agent.id}::node::mcp`,
      name: 'MCP',
      kind: 'view',
      parentAgentId: agent.id,
      view: 'agent-spec',
      iconKey: 'mcp',
      badge: mcpCount > 0 ? String(mcpCount) : undefined,
      tooltip: 'MCP servers declared in liate.json',
    });
  }

  // Orchestration: Workflow / DAG / Graph / Team / Plan
  const hasFlow = Boolean(
    rawA.dag ||
      rawA.graph ||
      (Array.isArray(rawA.workflow) && rawA.workflow.length > 0) ||
      rawA.team ||
      (Array.isArray(rawA.subAgents) && rawA.subAgents.length > 0) ||
      rawA.plan
  );
  if (hasFlow) {
    const label = rawA.dag
      ? 'DAG'
      : rawA.graph
      ? 'Graph'
      : rawA.team || (Array.isArray(rawA.subAgents) && rawA.subAgents.length > 0)
      ? 'Team'
      : rawA.plan
      ? 'Plan'
      : 'Workflow';
    children.push({
      id: `${agent.id}::node::flow`,
      name: label,
      kind: 'capability',
      parentAgentId: agent.id,
      protocol: 'flow',
      iconKey: 'workflow',
      tooltip: 'Declarative orchestration flow',
    });
  }

  // Runtime: Schedule / Cron
  if (rawA.schedule) {
    const expr =
      typeof rawA.schedule === 'string'
        ? rawA.schedule
        : String(rawA.schedule.expression || rawA.schedule.cron || 'cron');
    children.push({
      id: `${agent.id}::node::schedule`,
      name: 'Schedule',
      kind: 'view',
      parentAgentId: agent.id,
      view: 'agent-spec',
      iconKey: 'schedule',
      badge: expr,
      tooltip: `Cron schedule: ${expr}`,
    });
  }

  // Runtime: HITL Approvals
  if (rawA.approvals || agent.executionConfig?.hitlApproval) {
    children.push({
      id: `${agent.id}::node::approvals`,
      name: 'Approvals',
      kind: 'view',
      parentAgentId: agent.id,
      view: 'agent-spec',
      iconKey: 'approvals',
      tooltip: 'Human-in-the-loop approval policy',
    });
  }

  // Optional open protocols declared in liate.json — open directly in liate.json editor (no bloated stub pages)
  const optionalCaps: Array<{
    key: string;
    name: string;
    iconKey: NonNullable<AgentTreeNode['iconKey']>;
    active: boolean;
  }> = [
    { key: 'utcp', name: 'UTCP', iconKey: 'utcp', active: Boolean(rawProtocols.utcp) },
    { key: 'ag-ui', name: 'AG-UI', iconKey: 'agui', active: Boolean(rawProtocols.agui || rawProtocols['ag-ui']) },
    { key: 'a2ui', name: 'A2UI', iconKey: 'a2ui', active: Boolean(rawProtocols.a2ui) },
    { key: 'mcp-apps', name: 'MCP UI', iconKey: 'mcp-apps', active: Boolean(rawProtocols.mcpApps || rawProtocols['mcp-apps']) },
    { key: 'a2a', name: 'A2A', iconKey: 'a2a', active: Boolean(rawProtocols.a2a) },
    { key: 'ahp', name: 'AHP', iconKey: 'ahp', active: Boolean(rawProtocols.ahp) },
    { key: 'agent-id', name: 'AgentID', iconKey: 'agent-id', active: Boolean(rawI.agentId || rawProtocols.agentId) },
    { key: 'agent-pay', name: 'Pay', iconKey: 'pay', active: Boolean(agent.rawManifest?.E?.pay || agent.rawManifest?.environment?.pay) },
  ];

  for (const cap of optionalCaps) {
    if (!cap.active) continue;
    children.push({
      id: `${agent.id}::node::${cap.key}`,
      name: cap.name,
      kind: 'view',
      parentAgentId: agent.id,
      view: 'agent-spec',
      iconKey: cap.iconKey,
    });
  }

  if (rawA.evals || rawA.checks) {
    children.push({
      id: `${agent.id}::node::dataset`,
      name: 'Checks',
      kind: 'capability',
      parentAgentId: agent.id,
      protocol: 'dataset',
      iconKey: 'dataset',
    });
  }

  return children;
}

import { AgentSpec } from '../../store/studioStore';

/**
 * Real Canonical Liate Starter Agent
 * Maps directly to native liate.cpp on http://127.0.0.1:7071/run
 */
export const PRESET_COLLECTIONS: AgentSpec[] = [
  {
    id: 'starter-agent',
    name: 'Hello Agent',
    endpoint: '/run',
    method: 'POST',
    description: 'Autonomous Liate agent connecting to local liate.cpp on http://127.0.0.1:7071',
    payload: JSON.stringify(
      {
        prompt: 'Hello AI Agent World!',
      },
      null,
      2
    ),
    headers: { 'Content-Type': 'application/json' },
    auth: { type: 'none', token: '' },
    params: [],
    modelConfig: {
      provider: 'sarvam',
      model: 'sarvam-105b',
      temperature: 0.7,
      maxTokens: 4096,
    },
    promptConfig: {
      systemPrompt: 'You are HelloAgent, an autonomous AI backend agent built on Liate. When greeted, respond with: Hello AI Agent World! For all other requests, answer intelligently and concisely.',
      rules: ['Class is an Agent, Agent is an API', 'Execute commands accurately'],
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
  },
];

/**
 * Creates an authentic Liate Class Agent
 */
export function createClassAgent(name: string = 'MyAgent'): AgentSpec {
  const id = `agent-${Date.now()}`;
  return {
    id,
    name,
    endpoint: '/run',
    method: 'POST',
    description: `Class ${name} extends LiateAgent`,
    payload: JSON.stringify(
      {
        prompt: 'Execute autonomous task on liate.cpp runtime',
      },
      null,
      2
    ),
    headers: { 'Content-Type': 'application/json' },
    auth: { type: 'none', token: '' },
    params: [],
    modelConfig: {
      provider: 'sarvam',
      model: 'sarvam-105b',
      temperature: 0.7,
      maxTokens: 4096,
    },
    promptConfig: {
      systemPrompt: 'You are an autonomous AI backend agent built on Liate. Class is an Agent. Agent is an API.',
      rules: ['Execute commands accurately', 'Class is an Agent, Agent is an API'],
    },
    identityConfig: {
      name,
      role: 'Autonomous Class Agent',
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
}

/**
 * Parses any declarative liate.json into an AgentSpec
 */
export function parseLiateJson(raw: any, fileName: string = 'liate.json'): AgentSpec {
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const id = `agent-${Date.now()}`;
  const modelStr = typeof parsed.L === 'string' ? parsed.L : parsed.L?.model || 'sarvam/sarvam-105b';
  const [provider, model] = modelStr.includes('/') ? modelStr.split('/') : ['sarvam', modelStr];

  const agentName = parsed.A?.name || fileName.replace(/\.json$/, '') || 'LiateAgent';
  const tools = Array.isArray(parsed.T)
    ? parsed.T
    : typeof parsed.T === 'object' && parsed.T
    ? Object.keys(parsed.T)
    : [];

  return {
    id,
    name: agentName,
    endpoint: '/run',
    method: 'POST',
    description: parsed.A?.intent || `Imported from ${fileName}`,
    payload: JSON.stringify(
      {
        prompt: `Hello from ${agentName}!`,
      },
      null,
      2
    ),
    headers: { 'Content-Type': 'application/json' },
    auth: { type: 'none', token: '' },
    params: [],
    modelConfig: {
      provider: provider || 'sarvam',
      model: model || 'sarvam-105b',
      temperature: 0.7,
      maxTokens: 4096,
    },
    promptConfig: {
      systemPrompt:
        parsed.I?.system ||
        parsed.A?.intent ||
        'You are an autonomous AI backend agent built on Liate.',
      rules: Array.isArray(parsed.I?.rules)
        ? parsed.I.rules
        : ['Class is an Agent, Agent is an API'],
    },
    identityConfig: {
      name: agentName,
      role: parsed.A?.intent || 'Autonomous Agent',
      subagents: Array.isArray(parsed.A?.subagents) ? parsed.A.subagents : [],
      rules: Array.isArray(parsed.I?.rules) ? parsed.I.rules : ['Class is an Agent, Agent is an API'],
    },
    toolsConfig: {
      enabledTools: tools,
      mockTools: false,
      mcpServers: [],
    },
    executionConfig: {
      maxTurns: Number(parsed.E?.MAX_TURNS) || 5,
      timeoutSeconds: Number(parsed.E?.TIMEOUT_SECONDS) || 30,
      hitlApproval: false,
    },
  };
}

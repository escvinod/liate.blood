import type { AgentVerb } from './agentVerbs';

export interface LapiStreamEvent {
  type?: 'think' | 'act' | 'observe' | 'step' | 'token' | 'done' | 'error';
  content?: string;
  delta?: string;
  thought?: string;
  text?: string;
  step?: number;
  error?: string;
  [key: string]: unknown;
}

export interface LapiHealthResponse {
  status?: string;
  protocol?: string;
  runtime?: string;
  version?: string;
  agent?: string;
  mountedAgents?: number;
  uptime?: string | number;
  [key: string]: unknown;
}

export interface LapiRunResponse {
  ok?: boolean;
  output?: string;
  text?: string;
  model?: string;
  runtime?: string;
  runId?: string;
  traceId?: string;
  mcpToolsLoaded?: number;
  builtinToolsLoaded?: number;
  traces?: string[];
  steps?: Array<{
    step?: number;
    thought?: string;
    output?: string;
    timestamp?: number;
    toolCalls?: Array<{
      id?: string;
      name?: string;
      arguments?: unknown;
      function?: { name?: string; arguments?: unknown };
    }>;
    toolResults?: Array<{
      toolCallId?: string;
      toolName?: string;
      name?: string;
      result?: unknown;
    }>;
  }>;
  [key: string]: unknown;
}

export interface LapiSpecResponse {
  [key: string]: unknown;
}

export interface RunStep {
  id: string;
  type: 'think' | 'act' | 'observe' | 'step' | 'token' | 'done' | 'error';
  content: string;
  toolName?: string;
  durationMs?: number;
  timestamp: number;
}

export interface MountedAgentInfo {
  slug: string;
  name: string;
  version?: string;
  model?: string;
  strategy?: string;
  sdk?: string;
  framework?: string;
  endpoints?: {
    run?: string;
    stream?: string;
    resume?: string;
    a2a?: string;
    card?: string;
  };
}

export interface RunAgentParams {
  agentName: string;
  endpoint: string;
  method: AgentVerb;
  payload: string;
  runtimeUrl?: string;
  headers?: Record<string, string>;
  auth?: {
    type: 'bearer' | 'apiKey' | 'none';
    token: string;
    keyName?: string;
  };
  params?: Array<{ key: string; value: string; enabled: boolean }>;
  modelConfig?: {
    provider?: string;
    model?: string;
    temperature?: number;
    maxTokens?: number;
  };
  intent?: string;
  spec?: Record<string, unknown>;
  skills?: string[];
  runtimeKeys?: Record<string, string>;
  tools?: string[];
  maxTurns?: number;
}

export interface RunAgentResult {
  success: boolean;
  output: string;
  rawJson?: string;
  steps: RunStep[];
  latencyMs: number;
  tokenStats?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  error?: string;
}

import { studioFetch } from './studioAdapter';

export class LapiClient {
  private baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || '';
  }

  private resolveLapiBase(): string {
    return this.baseUrl || '/api/lapi';
  }

  async checkHealth(runtimeUrlOverride?: string): Promise<{
    connected: boolean;
    latencyMs?: number;
    runtimeUrl?: string;
    protocol?: string;
    data?: LapiHealthResponse;
    error?: string;
  }> {
    try {
      const headers: Record<string, string> = {};
      if (runtimeUrlOverride && /^https?:\/\//i.test(runtimeUrlOverride.trim())) {
        headers['x-liate-runtime-url'] = runtimeUrlOverride.trim();
      }
      const res = await studioFetch('/api/health', { headers });
      if (!res.ok) {
        return { connected: false, error: `HTTP ${res.status}: ${res.statusText}` };
      }
      const json = await res.json();
      return {
        connected: json.runtime?.connected ?? false,
        latencyMs: json.runtime?.latencyMs,
        runtimeUrl: json.runtime?.runtimeUrl || 'http://127.0.0.1:7071',
        protocol: json.runtime?.data?.runtime || json.runtime?.protocol || 'liate.blood',
        data: json.runtime?.data,
      };
    } catch (err) {
      return { connected: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  async runAgent(
    params: RunAgentParams,
    onStep?: (step: RunStep) => void
  ): Promise<RunAgentResult> {
    const startTime = performance.now();
    const steps: RunStep[] = [];

    const addStep = (step: RunStep) => {
      steps.push(step);
      onStep?.(step);
    };

    try {
      let parsedPayload: Record<string, unknown> = {};
      try {
        parsedPayload = JSON.parse(params.payload);
      } catch {
        parsedPayload = { prompt: params.payload };
      }

      const modelTag =
        params.modelConfig?.provider && params.modelConfig?.model
          ? `${params.modelConfig.provider}/${params.modelConfig.model}`
          : undefined;

      const attachedSkills = Array.isArray(params.skills)
        ? params.skills.filter((s) => typeof s === 'string' && s.trim().length > 0)
        : [];

      const trimmedRuntimeUrl = (params.runtimeUrl || '').trim().replace(/\/+$/, '');
      const isRemoteRuntimeUrl =
        /^https?:\/\//i.test(trimmedRuntimeUrl) &&
        !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmedRuntimeUrl);
      const isFullRemoteUrl = /^https?:\/\//i.test(params.endpoint.trim()) || isRemoteRuntimeUrl;
      const trimmedIntent = typeof params.intent === 'string' ? params.intent.trim() : '';

      // For stateless remote URLs (e.g. https://agent.openliate.tech/run),
      // auto-attach the active [L][I][A][T][E] tabs unless overridden in Payload (Body).
      const remoteSpec: Record<string, unknown> =
        isFullRemoteUrl && params.spec
          ? {
              ...(parsedPayload.L === undefined && parsedPayload.llm === undefined && params.spec.L !== undefined
                ? { L: params.spec.L }
                : {}),
              ...(parsedPayload.I === undefined && parsedPayload.integration === undefined && params.spec.I !== undefined
                ? { I: params.spec.I }
                : {}),
              ...(parsedPayload.A === undefined && parsedPayload.agent === undefined && params.spec.A !== undefined
                ? { A: params.spec.A }
                : {}),
              ...(parsedPayload.T === undefined && parsedPayload.tools === undefined && params.spec.T !== undefined
                ? {
                    T: Array.isArray(params.spec.T)
                      ? params.spec.T
                      : params.spec.T && typeof params.spec.T === 'object'
                      ? Object.entries(params.spec.T as Record<string, unknown>).flatMap<unknown>(([k, v]) => {
                          if (
                            v === true &&
                            (k.startsWith('builtin:') || k === 'math' || k === 'datetime' || k === 'fs')
                          ) {
                            return [k];
                          }
                          if (v && typeof v === 'object' && !Array.isArray(v)) {
                            const obj = v as Record<string, unknown>;
                            if (typeof obj.url === 'string' && /^https?:\/\//i.test(obj.url.trim())) {
                              return [
                                {
                                  name: typeof obj.name === 'string' ? obj.name : k,
                                  transport:
                                    typeof obj.transport === 'string'
                                      ? obj.transport
                                      : /\/sse(\?|$)/i.test(obj.url)
                                      ? 'sse'
                                      : 'http',
                                  url: obj.url.trim(),
                                  ...(obj.headers && typeof obj.headers === 'object'
                                    ? { headers: obj.headers }
                                    : {}),
                                  ...(Array.isArray(obj.tools) && obj.tools.length > 0
                                    ? { tools: obj.tools }
                                    : {}),
                                },
                              ];
                            }
                          }
                          return [];
                        })
                      : [],
                  }
                : {}),
              ...(parsedPayload.E === undefined && parsedPayload.environment === undefined && params.spec.E !== undefined
                ? { E: params.spec.E }
                : {}),
            }
          : {};

      const explicitRuntimeKeys: Record<string, string> = {};
      if (params.runtimeKeys) {
        for (const [k, v] of Object.entries(params.runtimeKeys)) {
          if (k.trim() && typeof v === 'string' && v.trim()) {
            explicitRuntimeKeys[k.trim()] = v.trim();
          }
        }
      }
      const payloadKeys =
        parsedPayload.keys && typeof parsedPayload.keys === 'object' && !Array.isArray(parsedPayload.keys)
          ? (parsedPayload.keys as Record<string, unknown>)
          : {};
      const mergedKeys = { ...explicitRuntimeKeys, ...payloadKeys };

      const fallbackSpec: Record<string, unknown> = {
        specVersion: '1.0',
        L: modelTag || 'sarvam/sarvam-105b',
        I: {
          ...(trimmedIntent
            ? { system: `You are ${params.agentName || 'LiateAgent'}. ${trimmedIntent}` }
            : {}),
        },
        A: {
          name: params.agentName || 'LiateAgent',
          ...(trimmedIntent ? { intent: trimmedIntent } : {}),
          ...(typeof params.maxTurns === 'number' ? { maxSteps: params.maxTurns } : {}),
        },
        T: {},
        E: {},
      };
      const normalizeAgentBlock = (rawA: unknown): unknown => {
        if (!rawA || typeof rawA !== 'object' || Array.isArray(rawA)) return rawA;
        const obj = { ...(rawA as Record<string, unknown>) };
        if (typeof obj.skills === 'string') {
          obj.skills = obj.skills.trim() ? [obj.skills.trim()] : [];
        }
        return obj;
      };
      const localSpec: Record<string, unknown> =
        params.spec && typeof params.spec === 'object'
          ? {
              specVersion: '1.0',
              ...(params.spec.L !== undefined ? { L: params.spec.L } : { L: modelTag || 'sarvam/sarvam-105b' }),
              ...(params.spec.I !== undefined ? { I: params.spec.I } : fallbackSpec.I),
              ...(params.spec.A !== undefined ? { A: normalizeAgentBlock(params.spec.A) } : fallbackSpec.A),
              ...(params.spec.T !== undefined ? { T: params.spec.T } : { T: {} }),
              ...(params.spec.E !== undefined ? { E: params.spec.E } : { E: {} }),
            }
          : fallbackSpec;

      const hasExplicitSpec =
        parsedPayload.spec !== undefined ||
        parsedPayload.module !== undefined ||
        parsedPayload.path !== undefined ||
        parsedPayload.L !== undefined ||
        parsedPayload.llm !== undefined;

      const requestBody = isFullRemoteUrl
        ? {
            ...remoteSpec,
            ...parsedPayload,
            ...(Object.keys(mergedKeys).length > 0 ? { keys: mergedKeys } : {}),
            endpoint: params.endpoint,
            method: params.method,
            ...(attachedSkills.length > 0 ? { skills: attachedSkills } : {}),
          }
        : {
            agent: params.agentName,
            endpoint: params.endpoint,
            method: params.method,
            ...(!hasExplicitSpec ? { spec: localSpec } : {}),
            ...parsedPayload,
            ...(modelTag ? { modelTag } : {}),
            ...(trimmedIntent
              ? { systemPrompt: `You are ${params.agentName || 'LiateAgent'}. ${trimmedIntent}` }
              : {}),
            ...(typeof params.modelConfig?.temperature === 'number'
              ? { temperature: params.modelConfig.temperature }
              : {}),
            ...(typeof params.modelConfig?.maxTokens === 'number'
              ? { maxTokens: params.modelConfig.maxTokens }
              : {}),
            ...(attachedSkills.length > 0 ? { skills: attachedSkills } : {}),
            model: params.modelConfig,
            tools: params.tools,
            maxTurns: params.maxTurns,
          };

      if (attachedSkills.length > 0) {
        addStep({
          id: `skills-${Date.now()}`,
          type: 'observe',
          content: `Injecting ${attachedSkills.length} skill(s): ${attachedSkills.join(', ')}`,
          timestamp: Date.now(),
        });
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
        ...(params.headers || {}),
      };

      if (params.auth?.type === 'bearer' && params.auth.token?.trim()) {
        headers['Authorization'] = `Bearer ${params.auth.token.trim()}`;
      } else if (params.auth?.type === 'apiKey' && params.auth.token?.trim()) {
        headers[params.auth.keyName?.trim() || 'x-api-key'] = params.auth.token.trim();
      }

      if (params.runtimeUrl && /^https?:\/\//i.test(params.runtimeUrl.trim())) {
        headers['x-liate-runtime-url'] = params.runtimeUrl.trim();
      }

      const query = new URLSearchParams();
      for (const p of params.params || []) {
        if (p.enabled && p.key.trim()) {
          query.set(p.key.trim(), p.value);
        }
      }
      const qs = query.toString();
      const base = this.resolveLapiBase();
      const directRemoteUrl = /^https?:\/\//i.test(params.endpoint.trim())
        ? params.endpoint.trim()
        : isRemoteRuntimeUrl
          ? `${trimmedRuntimeUrl}/v1/agent/run`
          : '';
      const targetUrl = directRemoteUrl
        ? (qs ? `${directRemoteUrl}?${qs}` : directRemoteUrl)
        : (qs ? `${base}/run?${qs}` : `${base}/run`);

      const res = await studioFetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody),
      });

      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({ error: res.statusText }));
        const errorMessage =
          errorBody.message || errorBody.error || `HTTP ${res.status}: Liate Runtime returned error`;
        addStep({
          id: `step-${Date.now()}`,
          type: 'error',
          content: errorMessage,
          timestamp: Date.now(),
        });
        return {
          success: false,
          output: '',
          steps,
          latencyMs: Math.round(performance.now() - startTime),
          error: errorMessage,
        };
      }

      // Check for SSE stream from liate.cpp (or legacy LAPI)
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let fullOutput = '';
        let buffer = '';
        let currentEvent = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) {
              currentEvent = '';
              continue;
            }
            if (trimmed.startsWith('event:')) {
              currentEvent = trimmed.replace(/^event:\s*/, '');
              continue;
            }
            if (trimmed.startsWith('data:')) {
              const dataStr = trimmed.replace(/^data:\s*/, '');
              if (dataStr === '[DONE]') continue;
              try {
                const parsed = JSON.parse(dataStr) as LapiStreamEvent;
                if (parsed.type) {
                  addStep({
                    id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    type: parsed.type,
                    content: parsed.content || '',
                    timestamp: Date.now(),
                  });
                  if (parsed.type === 'token' || parsed.type === 'done') {
                    fullOutput += parsed.content || '';
                  }
                } else if (currentEvent === 'token' && typeof parsed.delta === 'string') {
                  fullOutput += parsed.delta;
                } else if (currentEvent === 'step') {
                  addStep({
                    id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    type: 'step',
                    content: parsed.thought || JSON.stringify(parsed),
                    timestamp: Date.now(),
                  });
                } else if (currentEvent === 'done') {
                  if (typeof parsed.text === 'string' && !fullOutput) {
                    fullOutput = parsed.text;
                  }
                  addStep({
                    id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    type: 'done',
                    content: 'liate.cpp stream completed',
                    timestamp: Date.now(),
                  });
                } else if (currentEvent === 'error') {
                  addStep({
                    id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    type: 'error',
                    content: parsed.error || JSON.stringify(parsed),
                    timestamp: Date.now(),
                  });
                }
              } catch {
                fullOutput += dataStr;
              }
            }
          }
        }

        return {
          success: true,
          output: fullOutput,
          steps,
          latencyMs: Math.round(performance.now() - startTime),
        };
      }

      // Standard JSON response (supports native liate.cpp `text` and legacy LAPI `output`)
      const data = (await res.json()) as LapiRunResponse;
      const rawJson = JSON.stringify(data, null, 2);
      const outputText =
        typeof data.output === 'string' && data.output.length > 0
          ? data.output
          : typeof data.text === 'string' && data.text.length > 0
          ? data.text
          : typeof data.result === 'string' && data.result.length > 0
          ? data.result
          : rawJson;

      if (Array.isArray(data.steps) && data.steps.length > 0) {
        data.steps.forEach((st, i) => {
          const ts = typeof st.timestamp === 'number' ? st.timestamp : Date.now();
          if (typeof st.thought === 'string' && st.thought.trim()) {
            addStep({
              id: `step-${i}-think`,
              type: 'think',
              content: st.thought.trim(),
              timestamp: ts,
            });
          }
          if (Array.isArray(st.toolCalls)) {
            st.toolCalls.forEach((tc, j) => {
              const name = tc?.name || tc?.function?.name || 'tool';
              const rawArgs = tc?.arguments ?? tc?.function?.arguments;
              const argsText =
                typeof rawArgs === 'string'
                  ? rawArgs
                  : rawArgs !== undefined
                    ? JSON.stringify(rawArgs)
                    : '{}';
              addStep({
                id: `step-${i}-call-${j}`,
                type: 'act',
                toolName: name,
                content: argsText,
                timestamp: ts,
              });
            });
          }
          if (Array.isArray(st.toolResults)) {
            st.toolResults.forEach((tr, j) => {
              const name = tr?.toolName || tr?.name || 'tool';
              const rawRes =
                typeof tr?.result === 'string'
                  ? tr.result
                  : JSON.stringify(tr?.result ?? '');
              const preview = rawRes.length > 600 ? `${rawRes.slice(0, 600)}…` : rawRes;
              addStep({
                id: `step-${i}-result-${j}`,
                type: 'observe',
                toolName: name,
                content: preview,
                timestamp: ts,
              });
            });
          }
        });
      } else if (Array.isArray(data.traces)) {
        data.traces.forEach((tr, i) => {
          addStep({
            id: `trace-${i}`,
            type: 'step',
            content: tr,
            timestamp: Date.now(),
          });
        });
      }

      const meta = [
        data.runtime ? data.runtime : '',
        data.model ? `model=${data.model}` : '',
        typeof data.mcpToolsLoaded === 'number' && data.mcpToolsLoaded > 0
          ? `${data.mcpToolsLoaded} MCP tool${data.mcpToolsLoaded === 1 ? '' : 's'}`
          : '',
        data.runId ? `runId=${data.runId}` : '',
        data.traceId ? `traceId=${data.traceId}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      addStep({
        id: `step-${Date.now()}`,
        type: 'done',
        content: meta ? `Completed (${meta})` : 'Execution completed successfully',
        timestamp: Date.now(),
      });

      return {
        success: true,
        output: outputText,
        rawJson,
        steps,
        latencyMs: Math.round(performance.now() - startTime),
      };
    } catch (err) {
      const errorMsg =
        err instanceof Error ? err.message : 'Unknown error connecting to liate.cpp runtime';
      addStep({
        id: `step-${Date.now()}`,
        type: 'error',
        content: errorMsg,
        timestamp: Date.now(),
      });
      return {
        success: false,
        output: '',
        steps,
        latencyMs: Math.round(performance.now() - startTime),
        error: errorMsg,
      };
    }
  }

  async fetchAgents(runtimeUrlOverride?: string): Promise<MountedAgentInfo[]> {
    try {
      const headers: Record<string, string> = {};
      if (runtimeUrlOverride && /^https?:\/\//i.test(runtimeUrlOverride.trim())) {
        headers['x-liate-runtime-url'] = runtimeUrlOverride.trim();
      }
      const res = await studioFetch('/api/agents', { headers });
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data.agents) ? (data.agents as MountedAgentInfo[]) : [];
      }
      return [];
    } catch {
      return [];
    }
  }

  async fetchSkills(): Promise<string[]> {
    try {
      const res = await studioFetch(`${this.resolveLapiBase()}/skills`);
      if (res.ok) {
        const data = await res.json();
        return Array.isArray(data.skills) ? data.skills : [];
      }
      return [];
    } catch {
      return [];
    }
  }

  async fetchSpec(): Promise<LapiSpecResponse | null> {
    try {
      const res = await studioFetch(`${this.resolveLapiBase()}/spec`);
      if (res.ok) {
        return (await res.json()) as LapiSpecResponse;
      }
      return null;
    } catch {
      return null;
    }
  }
}

export const defaultLapiClient = new LapiClient();

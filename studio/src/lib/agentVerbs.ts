import cronstrue from 'cronstrue';
import { StatusCodes, getReasonPhrase } from 'http-status-codes';

export type AgentVerb = 'RUN' | 'STREAM' | 'CHAT' | 'SCHEDULE' | 'CARD' | 'POST' | 'GET';

export interface VerbMeta {
  label: AgentVerb;
  colorClass: string;
  desc: string;
  httpMethod: 'POST' | 'GET';
  defaultPath: string;
  group: 'agent' | 'http';
}

export const AGENT_VERBS: VerbMeta[] = [
  { label: 'RUN', colorClass: 'text-[#60a5fa]', desc: 'Single execution', httpMethod: 'POST', defaultPath: '/run', group: 'agent' },
  { label: 'STREAM', colorClass: 'text-[#a78bfa]', desc: 'SSE event stream', httpMethod: 'POST', defaultPath: '/stream', group: 'agent' },
  { label: 'CHAT', colorClass: 'text-[#22d3ee]', desc: 'Multi-turn session', httpMethod: 'POST', defaultPath: '/chat', group: 'agent' },
  { label: 'SCHEDULE', colorClass: 'text-[#818cf8]', desc: 'Cron / delayed run', httpMethod: 'POST', defaultPath: '/schedule', group: 'agent' },
  { label: 'CARD', colorClass: 'text-[#34d399]', desc: 'Agent metadata card', httpMethod: 'GET', defaultPath: '/.well-known/agent-card.json', group: 'agent' },
  { label: 'POST', colorClass: 'text-[#60a5fa]', desc: 'Raw HTTP POST', httpMethod: 'POST', defaultPath: '/run', group: 'http' },
  { label: 'GET', colorClass: 'text-[#34d399]', desc: 'Raw HTTP GET', httpMethod: 'GET', defaultPath: '/health', group: 'http' },
];

export function verbColorClass(verb: string): string {
  const match = AGENT_VERBS.find((v) => v.label === verb);
  return match?.colorClass || 'text-[#60a5fa]';
}

export function describeCron(expr: string): { ok: boolean; text: string } {
  const clean = expr.trim();
  if (!clean) return { ok: false, text: 'Enter a cron expression' };
  try {
    return { ok: true, text: cronstrue.toString(clean) };
  } catch {
    return { ok: false, text: 'Invalid cron expression' };
  }
}

export function formatStatusLabel(code: number): string {
  try {
    return `${code} ${getReasonPhrase(code)}`;
  } catch {
    return String(code);
  }
}

export { StatusCodes };

import React, { useEffect, useRef, useState } from 'react';
import { toLiateJson, useStudioStore, type AgentSpec } from '../../store/studioStore';
import { defaultLapiClient } from '../../lib/lapiClient';
import { HugeiconsIcon } from '@hugeicons/react';
import SparklesIcon from '@hugeicons/core-free-icons/SparklesIcon';
import SentIcon from '@hugeicons/core-free-icons/SentIcon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import Copy01Icon from '@hugeicons/core-free-icons/Copy01Icon';
import CheckmarkSquare01Icon from '@hugeicons/core-free-icons/CheckmarkSquare01Icon';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  latencyMs?: number;
  error?: boolean;
}

const CREDITS_KEY = 'liate_ask_credits_used_v1';
const FREE_CREDITS_LIMIT = 25;

function loadCreditsUsed(): number {
  try {
    const raw = localStorage.getItem(CREDITS_KEY);
    return raw ? Math.max(0, Number(raw) || 0) : 0;
  } catch {
    return 0;
  }
}

const QUICK_PROMPTS = [
  'Explain the last run',
  'Suggest MCP tools for this agent',
  'Draft a clean SKILL.md',
  'Write 3 evals.jsonl test cases',
];

interface AskLiatePanelProps {
  agent?: AgentSpec;
  onOpenConfig: () => void;
}

export const AskLiatePanel: React.FC<AskLiatePanelProps> = ({ agent, onOpenConfig }) => {
  const runtimeStatus = useStudioStore((s) => s.runtimeStatus);
  const runState = useStudioStore((s) => s.runState);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [creditsUsed, setCreditsUsed] = useState<number>(loadCreditsUsed);
  const listEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const hasCustomKey = Boolean(
    agent?.executionConfig?.envVars &&
      Object.keys(agent.executionConfig.envVars).some((k) => /KEY|TOKEN/i.test(k))
  );
  const isByok = hasCustomKey || agent?.modelConfig?.provider === 'cloudflare';
  const pct = Math.min(100, Math.round((creditsUsed / FREE_CREDITS_LIMIT) * 100));
  const showCreditBanner = !isByok && pct >= 75;

  const sendMessage = async (rawPrompt?: string) => {
    const text = (rawPrompt ?? draft).trim();
    if (!text || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!rawPrompt) setDraft('');
    setSending(true);

    try {
      const contextSpec = agent ? JSON.stringify(toLiateJson(agent), null, 2) : '{}';
      const lastRunSummary = runState.error
        ? `Last run ERROR: ${runState.error}`
        : runState.output
        ? `Last run OUTPUT (${runState.latencyMs ?? 0}ms): ${runState.output.slice(0, 800)}`
        : 'No run executed yet.';

      const promptWithContext = [
        'You are Ask liate, the concise AI copilot inside OpenLiate ADE.',
        'Help the developer build, debug, and improve the active liate.json agent.',
        `Active agent spec:\n${contextSpec.slice(0, 2500)}`,
        lastRunSummary,
        `User request: ${text}`,
      ].join('\n\n');

      const targetUrl = runtimeStatus.runtimeUrl || 'http://127.0.0.1:7071';
      const result = await defaultLapiClient.runAgent({
        agentName: agent?.name || 'ask-liate',
        endpoint: '/run',
        method: 'POST',
        payload: JSON.stringify({ prompt: promptWithContext }),
        runtimeUrl: targetUrl,
        headers: { 'Content-Type': 'application/json' },
        auth: { type: 'none', token: '' },
        params: [],
        modelConfig: agent?.modelConfig || {
          provider: 'cloudflare',
          model: '@cf/google/gemma-4-26b-a4b-it',
          temperature: 0.4,
          maxTokens: 2048,
        },
        intent: 'OpenLiate ADE assistant',
        spec: agent ? toLiateJson(agent) : undefined,
        maxTurns: 3,
      });

      if (!isByok) {
        const nextUsed = creditsUsed + 1;
        setCreditsUsed(nextUsed);
        try {
          localStorage.setItem(CREDITS_KEY, String(nextUsed));
        } catch {
          // ignore storage errors
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: result.error
            ? result.error
            : result.output || 'No output returned from the connected runtime.',
          latencyMs: result.latencyMs,
          error: Boolean(result.error),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Runtime unreachable.',
          error: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const copyText = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const modelLabel = agent?.modelConfig?.model
    ? agent.modelConfig.model.split('/').pop()
    : 'Auto';

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full select-none">
      {/* Sub-header */}
      <div className="h-8 px-3 border-b border-border/60 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <HugeiconsIcon icon={SparklesIcon} size={13} className="text-text-primary shrink-0" />
          <span className="text-[12px] font-semibold text-text-primary truncate">Ask liate</span>
          {!runtimeStatus.connected && (
            <span className="text-[9.5px] font-mono px-1.5 py-px rounded bg-element text-text-secondary shrink-0">
              offline
            </span>
          )}
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            title="New chat"
            className="w-5.5 h-5.5 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-element transition cursor-pointer"
          >
            <HugeiconsIcon icon={PlusSignIcon} size={12} />
          </button>
        )}
      </div>

      {/* Messages / Empty state */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0 select-text">
        {messages.length === 0 ? (
          <div className="py-6 space-y-4">
            <div className="space-y-1">
              <p className="text-[12.5px] font-medium text-text-primary">
                Build or debug {agent ? agent.name : 'your agent'}
              </p>
              <p className="text-[11px] text-text-secondary leading-relaxed">
                Uses your connected runtime and active <span className="font-mono">liate.json</span> context.
              </p>
            </div>
            <div className="space-y-1">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendMessage(q)}
                  className="w-full px-2.5 py-1.5 rounded-md bg-element/60 hover:bg-element text-left text-[11.5px] text-text-primary transition cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="space-y-1">
              {m.role === 'user' ? (
                <div className="px-2.5 py-2 rounded-md bg-element text-[11.5px] text-text-primary leading-relaxed">
                  {m.text}
                </div>
              ) : (
                <div className="group space-y-1">
                  <div
                    className={`text-[11.5px] leading-relaxed whitespace-pre-wrap ${
                      m.error ? 'text-status-error font-mono text-[11px]' : 'text-text-primary'
                    }`}
                  >
                    {m.text}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-text-secondary">
                    <span>{m.latencyMs ? `${Math.round(m.latencyMs)}ms` : ''}</span>
                    <button
                      type="button"
                      onClick={() => copyText(m.id, m.text)}
                      className="flex items-center gap-1 hover:text-text-primary transition cursor-pointer"
                    >
                      <HugeiconsIcon
                        icon={copiedId === m.id ? CheckmarkSquare01Icon : Copy01Icon}
                        size={11}
                      />
                      <span>{copiedId === m.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}

        {sending && (
          <div className="text-[11px] text-text-secondary font-mono animate-pulse">
            Thinking...
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Calm Credit Notice (BYOK / Cloudflare free = unlimited; hosted credits = PLG hook at 75%) */}
      {showCreditBanner && (
        <div className="mx-3 mb-2 p-2.5 rounded-lg bg-element border border-border space-y-1.5 shrink-0 select-none">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="font-medium text-text-primary">
              {pct}% of free Ask liate credits used
            </span>
            <span className="font-mono text-text-secondary">
              {creditsUsed}/{FREE_CREDITS_LIMIT}
            </span>
          </div>
          <p className="text-[10.5px] text-text-secondary leading-snug">
            Connect Cloudflare (free), add your API key, or upgrade to Pro for hosted credits.
          </p>
          <button
            type="button"
            onClick={onOpenConfig}
            className="h-6 px-2.5 rounded bg-btn-primary hover:bg-btn-primary-hover text-btn-primary-text text-[10.5px] font-medium cursor-pointer transition"
          >
            Connect key / model
          </button>
        </div>
      )}

      {/* Composer */}
      <div className="p-2.5 border-t border-border/60 shrink-0">
        <div className="rounded-lg bg-panel border border-border p-2 space-y-2 focus-within:border-text-secondary/50 transition">
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder="Describe what you need..."
            className="w-full bg-transparent text-[11.5px] text-text-primary placeholder:text-text-secondary/60 focus:outline-none resize-none select-text"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenConfig}
              title="Change model in Agent Config"
              className="h-5.5 px-1.5 rounded text-[10.5px] font-mono text-text-secondary hover:text-text-primary hover:bg-element truncate max-w-[180px] transition cursor-pointer"
            >
              {modelLabel}
            </button>
            <button
              type="button"
              disabled={!draft.trim() || sending}
              onClick={() => void sendMessage()}
              title="Send (Enter)"
              className="w-6 h-6 rounded bg-btn-primary hover:bg-btn-primary-hover text-btn-primary-text flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              <HugeiconsIcon icon={SentIcon} size={12} />
            </button>
          </div>
        </div>
        <div className="pt-1.5 px-0.5 flex items-center justify-between text-[9.5px] text-text-secondary/80">
          <span>{isByok ? 'BYOK / Cloudflare · Unlimited' : `${creditsUsed}/${FREE_CREDITS_LIMIT} free credits`}</span>
          <span>Enter to send</span>
        </div>
      </div>
    </div>
  );
};

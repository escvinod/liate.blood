import React, { useState } from 'react';
import { toast } from 'sonner';
import { studioFetch } from '../../lib/studioAdapter';
import { useStudioStore, type AgentSpec } from '../../store/studioStore';
import { AgentAvatar } from '../ui/AgentAvatar';
import { HugeiconsIcon } from '@hugeicons/react';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import Globe02Icon from '@hugeicons/core-free-icons/Globe02Icon';
import Key01Icon from '@hugeicons/core-free-icons/Key01Icon';
import PuzzleIcon from '@hugeicons/core-free-icons/PuzzleIcon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';

interface DiscoveredCard {
  name: string;
  description: string;
  version: string;
  cardUrl: string;
  originUrl: string;
  endpointUrl: string;
  protocolBinding: string;
  protocolVersion: string;
  capabilities: {
    streaming: boolean;
    pushNotifications: boolean;
    extendedAgentCard: boolean;
  };
  skills: Array<{ id: string; name: string; description?: string; tags?: string[] }>;
  securitySchemes: Record<string, unknown>;
  requiredEnvKeys: string[];
}

interface ImportA2AModalProps {
  open: boolean;
  onClose: () => void;
}

export const ImportA2AModal: React.FC<ImportA2AModalProps> = ({ open, onClose }) => {
  const agents = useStudioStore((s) => s.agents);
  const addAgent = useStudioStore((s) => s.addAgent);
  const openTab = useStudioStore((s) => s.openTab);

  const [url, setUrl] = useState('http://127.0.0.1:2000');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [card, setCard] = useState<DiscoveredCard | null>(null);

  if (!open) return null;

  const handleFetch = async () => {
    const clean = url.trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    setCard(null);
    try {
      const res = await studioFetch('/api/a2a/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: clean }),
      });
      const data = (await res.json()) as { ok: boolean; card?: DiscoveredCard; error?: string };
      if (!data.ok || !data.card) {
        setError(data.error || 'Could not load A2A v1.0 Agent Card.');
        return;
      }
      setCard(data.card);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reach Studio gateway.');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = () => {
    if (!card) return;
    const slug =
      card.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'a2a-agent';
    const sourceSlug = `a2a:${slug}`;
    const existing = agents.find(
      (a) =>
        a.sourceSlug?.startsWith('a2a:') &&
        (a.sourceSlug === sourceSlug || a.endpoint === card.endpointUrl)
    );
    const id = existing?.id || `a2a-${slug}`;

    const envVars: Record<string, string> = {};
    for (const key of card.requiredEnvKeys) {
      envVars[key] = existing?.executionConfig?.envVars?.[key] || '';
    }

    const rawManifest: Record<string, unknown> = {
      spec: 'liate/v1',
      A: {
        name: card.name,
        version: card.version,
        intent: card.description,
        type: 'a2a',
        protocolVersion: card.protocolVersion,
        protocolBinding: card.protocolBinding,
        url: card.endpointUrl,
        cardUrl: card.cardUrl,
        skills: card.skills.map((s) => s.name),
      },
      ...(card.requiredEnvKeys.length > 0
        ? {
            E: Object.fromEntries(card.requiredEnvKeys.map((k) => [k, `$${k}`])),
          }
        : {}),
    };

    const spec: AgentSpec = {
      id,
      name: card.name,
      description: card.description,
      endpoint: card.endpointUrl,
      method: 'RUN',
      headers: {
        'Content-Type': 'application/json',
        'A2A-Version': card.protocolVersion || '1.0',
      },
      auth: { type: 'none', token: '' },
      params: [],
      payload: JSON.stringify({ prompt: `Hello ${card.name}!` }, null, 2),
      promptConfig: {
        systemPrompt: card.description,
        rules: [],
      },
      identityConfig: {
        name: card.name,
        role: card.description,
        subagents: [],
        skills: card.skills.map((s) => s.name),
      },
      modelConfig: {
        provider: 'a2a',
        model: `A2A v${card.protocolVersion || '1.0'}`,
        temperature: 0,
        maxTokens: 0,
      },
      toolsConfig: {
        enabledTools: [],
        mockTools: false,
        mcpServers: [],
      },
      executionConfig: {
        maxTurns: 1,
        timeoutSeconds: 60,
        hitlApproval: false,
        envVars,
      },
      sourceSlug,
      rawManifest,
    };

    addAgent(spec);
    openTab(spec);
    toast.success(
      existing
        ? `Updated ${card.name} (A2A v${card.protocolVersion})`
        : `Imported ${card.name} (A2A v${card.protocolVersion})`
    );
    setCard(null);
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-panel border border-border rounded-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-10 px-4 border-b border-border/60 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-text-primary">
            <HugeiconsIcon icon={Globe02Icon} size={14} className="text-text-secondary" />
            <span>Import A2A v1.0 Agent</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-element cursor-pointer"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={13} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5">
          <p className="text-[11.5px] text-text-secondary leading-relaxed">
            Paste any A2A v1.0 agent URL. Liate reads{' '}
            <span className="font-mono text-text-primary">/.well-known/agent-card.json</span> and
            builds its Agent Page automatically.
          </p>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleFetch();
              }}
              placeholder="https://agent.example.com"
              className="flex-1 min-w-0 h-8 px-3 rounded-md bg-element font-mono text-[11.5px] text-text-primary placeholder:text-text-secondary/50 focus:outline-none select-text"
            />
            <button
              type="button"
              onClick={() => void handleFetch()}
              disabled={loading || !url.trim()}
              className="h-8 px-3 rounded-md bg-btn-primary hover:bg-btn-primary-hover text-btn-primary-text text-[11.5px] font-medium shrink-0 transition cursor-pointer disabled:opacity-45"
            >
              {loading ? 'Checking...' : 'Fetch Card'}
            </button>
          </div>

          {error && (
            <div className="px-3 py-2 rounded-md bg-element text-[11.5px] text-status-error select-text">
              {error}
            </div>
          )}

          {card && (
            <div className="pt-3 border-t border-border/60 space-y-3">
              <div className="flex items-start gap-2.5">
                <AgentAvatar seed={`a2a:${card.name}`} size={32} rounded="full" className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[13px] font-semibold text-text-primary truncate">
                      {card.name}
                    </span>
                    <span className="px-1.5 py-px rounded bg-element text-[9.5px] font-mono text-text-secondary">
                      v{card.version}
                    </span>
                    <span className="px-1.5 py-px rounded bg-element text-[9.5px] font-mono text-text-primary">
                      A2A v{card.protocolVersion} · {card.protocolBinding}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-text-secondary leading-snug mt-0.5 line-clamp-2">
                    {card.description}
                  </p>
                </div>
              </div>

              <div className="text-[10.5px] font-mono text-text-secondary truncate">
                {card.endpointUrl}
              </div>

              {card.skills.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <HugeiconsIcon icon={PuzzleIcon} size={11} className="text-text-secondary shrink-0" />
                  {card.skills.slice(0, 6).map((s) => (
                    <span
                      key={s.id}
                      className="px-1.5 py-0.5 rounded bg-element text-[10.5px] text-text-primary"
                    >
                      {s.name}
                    </span>
                  ))}
                  {card.skills.length > 6 && (
                    <span className="text-[10px] text-text-secondary">
                      +{card.skills.length - 6} more
                    </span>
                  )}
                </div>
              )}

              {card.requiredEnvKeys.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap text-[10.5px] text-text-secondary">
                  <HugeiconsIcon icon={Key01Icon} size={11} className="shrink-0" />
                  <span>Auth vars (set in Environment):</span>
                  {card.requiredEnvKeys.map((k) => (
                    <span key={k} className="font-mono text-text-primary">
                      ${k}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-7 px-3 rounded-md hover:bg-element text-[11.5px] text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleImport}
                  className="h-7 px-3 rounded-md bg-btn-primary hover:bg-btn-primary-hover text-btn-primary-text text-[11.5px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <HugeiconsIcon icon={PlusSignIcon} size={11} />
                  <span>Import Agent</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

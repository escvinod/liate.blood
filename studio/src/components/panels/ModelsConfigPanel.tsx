import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { type AgentSpec } from '../../store/studioStore';
import { studioFetch } from '../../lib/studioAdapter';
import { ThemeSelect } from '../ui/ThemeSelect';
import { HugeiconsIcon } from '@hugeicons/react';
import RefreshIcon from '@hugeicons/core-free-icons/RefreshIcon';

interface LiveModelSpec {
  id: string;
  label: string;
  provider?: string;
  badge?: string;
  summary?: string;
  capabilities?: string[];
}

const PROVIDER_LABELS: Record<string, string> = {
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google',
  gemini: 'Gemini',
  groq: 'Groq',
  openrouter: 'OpenRouter',
  cloudflare: 'Cloudflare',
  deepgram: 'Deepgram',
  sarvam: 'Sarvam AI',
  mastra: 'Mastra',
  vercel: 'Vercel AI',
  neon: 'Neon AI',
  ollama: 'Ollama',
  local: 'Local',
};

function getProviderKey(m: LiveModelSpec): string {
  if (m.provider && m.provider.trim()) return m.provider.trim().toLowerCase();
  if (m.id.includes('/')) return m.id.split('/')[0].toLowerCase();
  return 'local';
}

function formatProvider(key: string): string {
  return PROVIDER_LABELS[key] || key.charAt(0).toUpperCase() + key.slice(1);
}

interface ModelsConfigPanelProps {
  agent: AgentSpec;
  onPatchAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
  headerSlot?: HTMLElement | null;
}

export const ModelsConfigPanel: React.FC<ModelsConfigPanelProps> = ({
  agent,
  onPatchAgent,
  headerSlot,
}) => {
  const [models, setModels] = useState<LiveModelSpec[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadModels = async (refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await studioFetch(`/api/models${refresh ? '?refresh=1' : ''}`);
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.models)) {
        setModels(data.models as LiveModelSpec[]);
      } else {
        setError(data?.error || `HTTP ${res.status}`);
      }
    } catch {
      setError('Studio server offline');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadModels(false);
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, LiveModelSpec[]>();
    for (const m of models) {
      const key = getProviderKey(m);
      const list = map.get(key) || [];
      list.push(m);
      map.set(key, list);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, items]) => ({ key, items }));
  }, [models]);

  const currentProvider = (agent.modelConfig?.provider || '').trim().toLowerCase();
  const currentModelId = (agent.modelConfig?.model || '').trim();
  const fullCurrentId =
    currentProvider && currentModelId && !currentModelId.startsWith(`${currentProvider}/`)
      ? `${currentProvider}/${currentModelId}`
      : currentModelId;

  const matchedModel = models.find(
    (m) => m.id === fullCurrentId || m.id === currentModelId || m.label === currentModelId
  );
  const activeProvider = matchedModel
    ? getProviderKey(matchedModel)
    : grouped.some((g) => g.key === currentProvider)
    ? currentProvider
    : grouped[0]?.key || '';

  const providerModels = useMemo(
    () => grouped.find((g) => g.key === activeProvider)?.items || [],
    [grouped, activeProvider]
  );

  const applyModelId = (rawId: string) => {
    const found = models.find((m) => m.id === rawId);
    const prov = found ? getProviderKey(found) : activeProvider;
    const modelOnly =
      prov && rawId.toLowerCase().startsWith(`${prov}/`) ? rawId.slice(prov.length + 1) : rawId;
    onPatchAgent((ag) => ({
      ...ag,
      modelConfig: {
        ...ag.modelConfig,
        provider: prov,
        model: modelOnly,
      },
    }));
  };

  const handleProviderChange = (nextProv: string) => {
    const group = grouped.find((g) => g.key === nextProv);
    if (group && group.items.length > 0) {
      applyModelId(group.items[0].id);
    } else {
      onPatchAgent((ag) => ({
        ...ag,
        modelConfig: { ...ag.modelConfig, provider: nextProv },
      }));
    }
  };

  return (
    <div className="p-3.5 space-y-3.5">
      {headerSlot &&
        createPortal(
          <div className="flex items-center gap-2">
            <span className="text-[10.5px] font-mono text-text-secondary hidden sm:inline">
              {loading ? 'loading...' : `${models.length} live`}
            </span>
            <button
              type="button"
              onClick={() => void loadModels(true)}
              title="Refresh models from configured provider APIs"
              className="w-5.5 h-5.5 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-element transition cursor-pointer"
            >
              <HugeiconsIcon
                icon={RefreshIcon}
                size={11}
                className={loading ? 'animate-spin' : ''}
              />
            </button>
          </div>,
          headerSlot
        )}

      {error && (
        <div className="px-2 py-1.5 rounded bg-element text-[10.5px] font-mono text-status-error">
          {error}
        </div>
      )}

      {/* Live split Provider + Model dropdowns (zero hardcoded models) */}
      <div className="space-y-1.5">
        <label className="text-[10.5px] font-medium text-text-secondary">Provider</label>
        <ThemeSelect
          value={activeProvider}
          onChange={handleProviderChange}
          placeholder={
            loading ? 'Loading providers...' : grouped.length === 0 ? 'No providers configured' : 'Select provider'
          }
          options={grouped.map((g) => ({
            value: g.key,
            label: `${formatProvider(g.key)} (${g.items.length})`,
          }))}
          className="w-full"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-[10.5px] font-medium text-text-secondary">Model</label>
        <ThemeSelect
          value={matchedModel?.id || ''}
          onChange={applyModelId}
          searchable={providerModels.length > 8}
          placeholder={
            loading
              ? 'Fetching live models...'
              : providerModels.length === 0
              ? currentModelId || 'No live models found'
              : 'Select model...'
          }
          options={providerModels.map((m) => ({
            value: m.id,
            label: m.label || m.id,
          }))}
          className="w-full font-mono"
        />
        {matchedModel?.summary && (
          <p className="text-[10px] text-text-secondary leading-snug line-clamp-2">
            {matchedModel.summary}
          </p>
        )}
      </div>

      {/* Temperature & Max Tokens */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10.5px]">
            <label className="font-medium text-text-secondary">Temperature</label>
            <span className="font-mono text-text-primary">
              {(agent.modelConfig?.temperature ?? 0.7).toFixed(1)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={2}
            step={0.1}
            value={agent.modelConfig?.temperature ?? 0.7}
            onChange={(e) =>
              onPatchAgent((ag) => ({
                ...ag,
                modelConfig: { ...ag.modelConfig, temperature: Number(e.target.value) },
              }))
            }
            className="w-full accent-text-primary cursor-pointer"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10.5px] font-medium text-text-secondary">Max tokens</label>
          <input
            type="number"
            min={64}
            max={128000}
            step={256}
            value={agent.modelConfig?.maxTokens ?? 4096}
            onChange={(e) =>
              onPatchAgent((ag) => ({
                ...ag,
                modelConfig: {
                  ...ag.modelConfig,
                  maxTokens: Math.max(64, Number(e.target.value) || 4096),
                },
              }))
            }
            className="w-full h-7 px-2.5 rounded-md bg-element text-[11px] font-mono text-text-primary focus:outline-none select-text"
          />
        </div>
      </div>

      {/* System Prompt */}
      <div className="space-y-1">
        <label className="text-[10.5px] font-medium text-text-secondary">System Prompt</label>
        <textarea
          rows={6}
          value={agent.promptConfig?.systemPrompt || ''}
          onChange={(e) =>
            onPatchAgent((ag) => ({
              ...ag,
              promptConfig: { ...ag.promptConfig, systemPrompt: e.target.value },
            }))
          }
          placeholder="You are a helpful AI agent..."
          className="w-full p-2.5 rounded-md bg-element text-[11.5px] leading-relaxed text-text-primary placeholder:text-text-secondary/55 focus:outline-none resize-y select-text"
        />
      </div>
    </div>
  );
};

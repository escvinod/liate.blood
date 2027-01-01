import React, { useEffect, useMemo, useState } from 'react';
import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  useDismiss,
  useFloating,
  useInteractions,
} from '@floating-ui/react';
import { AgentSpec } from '../../../store/studioStore';
import { studioFetch } from '../../../lib/studioAdapter';
import { ThemedNumberInput } from '../../ui/ThemedNumberInput';
import { HugeiconsIcon } from '@hugeicons/react';
import Search01Icon from '@hugeicons/core-free-icons/Search01Icon';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';
import Tick02Icon from '@hugeicons/core-free-icons/Tick02Icon';

export type ModelCapability =
  | 'text'
  | 'decision'
  | 'voice'
  | 'stt'
  | 'tts'
  | 'vision'
  | 'embeddings';

interface LiveModelSpec {
  id: string;
  label: string;
  provider: string;
  badge: string;
  summary: string;
  capabilities: ModelCapability[];
}

interface LlmLayerProps {
  agent: AgentSpec;
  updateActiveAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
}

const CATEGORIES: Array<{ id: 'all' | ModelCapability; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'text', label: 'Text' },
  { id: 'decision', label: 'Decision' },
  { id: 'stt', label: 'STT' },
  { id: 'tts', label: 'TTS' },
  { id: 'voice', label: 'Voice' },
  { id: 'vision', label: 'Vision' },
  { id: 'embeddings', label: 'Embeddings' },
];

export const LlmLayer: React.FC<LlmLayerProps> = ({ agent, updateActiveAgent }) => {
  const [models, setModels] = useState<LiveModelSpec[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<'all' | ModelCapability>('all');
  const [providerFilter, setProviderFilter] = useState('all');
  const [providerMenuOpen, setProviderMenuOpen] = useState(false);
  const [query, setQuery] = useState('');

  const { refs: provRefs, floatingStyles: provStyles, context: provCtx } = useFloating({
    open: providerMenuOpen,
    onOpenChange: setProviderMenuOpen,
    placement: 'bottom-end',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip(), shift({ padding: 8 })],
  });
  const provDismiss = useDismiss(provCtx);
  const { getReferenceProps: getProvRefProps, getFloatingProps: getProvFloatProps } =
    useInteractions([provDismiss]);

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

  const currentTag =
    agent.modelConfig.provider && agent.modelConfig.model
      ? `${agent.modelConfig.provider}/${agent.modelConfig.model}`
      : agent.modelConfig.model || '';

  const providers = useMemo(() => {
    const set = new Set<string>();
    for (const m of models) set.add(m.provider);
    return Array.from(set).sort();
  }, [models]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: models.length };
    for (const cat of CATEGORIES) {
      if (cat.id === 'all') continue;
      counts[cat.id] = models.filter((m) => m.capabilities.includes(cat.id as ModelCapability)).length;
    }
    return counts;
  }, [models]);

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter((m) => {
      if (category !== 'all' && !m.capabilities.includes(category)) return false;
      if (providerFilter !== 'all' && m.provider !== providerFilter) return false;
      if (q) {
        const hay = `${m.id} ${m.label} ${m.provider} ${m.summary} ${m.capabilities.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [models, category, providerFilter, query]);

  const selectModel = (spec: LiveModelSpec) => {
    const slash = spec.id.indexOf('/');
    const provider = slash >= 0 ? spec.id.slice(0, slash) : spec.provider;
    const model = slash >= 0 ? spec.id.slice(slash + 1) : spec.id;
    updateActiveAgent((ag) => ({
      ...ag,
      modelConfig: { ...ag.modelConfig, provider, model },
    }));
  };

  return (
    <div className="space-y-3 font-sans text-xs">
      {/* Manual L Inputs */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-[11px] text-text-secondary block mb-1">Provider (LiateLlm)</label>
          <input
            type="text"
            value={agent.modelConfig.provider}
            onChange={(e) =>
              updateActiveAgent((ag) => ({
                ...ag,
                modelConfig: { ...ag.modelConfig, provider: e.target.value },
              }))
            }
            placeholder="e.g. sarvam, cloudflare, openrouter, neon"
            className="w-full bg-element/40 px-3 py-1.5 rounded font-mono text-xs text-text-primary focus:outline-none"
          />
        </div>
        <div>
          <label className="text-[11px] text-text-secondary block mb-1">Model Identifier</label>
          <input
            type="text"
            value={agent.modelConfig.model}
            onChange={(e) =>
              updateActiveAgent((ag) => ({
                ...ag,
                modelConfig: { ...ag.modelConfig, model: e.target.value },
              }))
            }
            placeholder="e.g. sarvam-105b"
            className="w-full bg-element/40 px-3 py-1.5 rounded font-mono text-xs text-text-primary focus:outline-none"
          />
        </div>
      </div>

      {/* Temperature & Max Tokens */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] text-text-secondary">Temperature</label>
            <span className="font-mono text-xs text-text-primary">{agent.modelConfig.temperature}</span>
          </div>
          <input
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={agent.modelConfig.temperature}
            onChange={(e) =>
              updateActiveAgent((ag) => ({
                ...ag,
                modelConfig: { ...ag.modelConfig, temperature: parseFloat(e.target.value) },
              }))
            }
            className="w-full accent-[#EDEDED] cursor-pointer h-1.5 bg-element rounded-lg appearance-none"
          />
        </div>
        <div>
          <label className="text-[11px] text-text-secondary block mb-1">Max Tokens</label>
          <ThemedNumberInput
            value={agent.modelConfig.maxTokens || 4096}
            onChange={(val) =>
              updateActiveAgent((ag) => ({
                ...ag,
                modelConfig: { ...ag.modelConfig, maxTokens: val },
              }))
            }
            min={1}
            max={128000}
            step={128}
          />
        </div>
      </div>

      {/* Dynamic Multi-Provider Live Model Picker */}
      <div className="space-y-2 pt-2 border-t border-border/40">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-[11px] text-text-secondary">
              Live Provider Models <span className="font-mono text-text-secondary/70">(/api/models)</span>
            </label>
            <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-element text-text-secondary">
              {loading ? 'loading...' : `${filteredModels.length}/${models.length} models`}
            </span>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadModels(true)}
            className="px-2 py-0.5 rounded bg-element hover:bg-element-hover text-[10px] font-mono text-text-secondary hover:text-text-primary transition cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {/* Category Pills (All | Text | Decision | STT | TTS | Voice | Vision | Embeddings) */}
        <div className="flex items-center gap-1 flex-wrap">
          {CATEGORIES.map((cat) => {
            const count = categoryCounts[cat.id] || 0;
            const active = category === cat.id;
            if (cat.id !== 'all' && count === 0 && models.length > 0) return null;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`h-6 px-2 rounded text-[10.5px] font-mono transition cursor-pointer ${
 active
 ? 'bg-[#EDEDED] text-[#141414] font-medium'
 : 'bg-element text-text-secondary hover:text-text-primary hover:bg-element-hover'
 }`}
              >
                {cat.label}
                {models.length > 0 && (
                  <span className={`ml-1 ${active ? 'text-[#141414]/70' : 'text-text-secondary/70'}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search + Provider Filter */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 flex items-center">
            <HugeiconsIcon
              icon={Search01Icon}
              size={12}
              className="absolute left-2.5 text-text-secondary"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter live models..."
              className="w-full h-7 pl-7 pr-2.5 rounded bg-element/40 text-[11px] font-mono text-text-primary focus:outline-none"
            />
          </div>
          <button
            ref={provRefs.setReference}
            type="button"
            {...getProvRefProps({
              onClick: () => setProviderMenuOpen((v) => !v),
            })}
            className="h-7 px-2.5 rounded-md bg-[#262626] hover:bg-[#303030] text-[11px] font-mono text-text-primary flex items-center gap-1.5 transition cursor-pointer shrink-0 outline-none focus:outline-none"
          >
            <span>
              {providerFilter === 'all' ? `All providers (${providers.length})` : providerFilter}
            </span>
            <HugeiconsIcon
              icon={ArrowDown01Icon}
              size={11}
              className={`text-text-secondary transition-transform ${
                providerMenuOpen ? 'rotate-180 text-text-primary' : ''
              }`}
            />
          </button>

          {providerMenuOpen && (
            <FloatingPortal>
              <div
                ref={provRefs.setFloating}
                style={provStyles}
                {...getProvFloatProps()}
                className="w-48 max-h-56 overflow-y-auto bg-[#2a2a2a] rounded-lg p-1 space-y-0.5 z-[90] select-none outline-none focus:outline-none"
              >
                <button
                  type="button"
                  onClick={() => {
                    setProviderFilter('all');
                    setProviderMenuOpen(false);
                  }}
                  className={`w-full h-7 px-2.5 rounded-md flex items-center justify-between gap-2 text-left font-mono text-[11px] shrink-0 transition cursor-pointer outline-none focus:outline-none ${
                    providerFilter === 'all'
                      ? 'bg-[#383838] text-white'
                      : 'text-[#d4d4d4] hover:bg-[#323232] hover:text-white'
                  }`}
                >
                  <span className="truncate">All providers ({providers.length})</span>
                  {providerFilter === 'all' && <HugeiconsIcon icon={Tick02Icon} size={12} className="shrink-0" />}
                </button>
                {providers.map((p) => {
                  const selected = providerFilter === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setProviderFilter(p);
                        setProviderMenuOpen(false);
                      }}
                      className={`w-full h-7 px-2.5 rounded-md flex items-center justify-between gap-2 text-left font-mono text-[11px] shrink-0 transition cursor-pointer outline-none focus:outline-none ${
                        selected
                          ? 'bg-[#383838] text-white'
                          : 'text-[#d4d4d4] hover:bg-[#323232] hover:text-white'
                      }`}
                    >
                      <span className="truncate">{p}</span>
                      {selected && <HugeiconsIcon icon={Tick02Icon} size={12} className="shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </FloatingPortal>
          )}
        </div>

        {error && (
          <div className="px-2.5 py-1.5 rounded bg-[#232323] text-[10.5px] font-mono text-status-error">
            {error}
          </div>
        )}

        {/* Models List (borderless matte container, crisp inset hover strips) */}
        <div className="rounded-lg bg-[#232323] p-1 space-y-0.5 max-h-64 overflow-y-auto">
          {loading && models.length === 0 ? (
            <div className="py-5 text-center text-[11px] font-mono text-text-secondary">
              Discovering live models from configured provider keys in liate.cpp/.env...
            </div>
          ) : filteredModels.length > 0 ? (
            filteredModels.map((m) => {
              const isSelected = currentTag === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectModel(m)}
                  className={`w-full px-2.5 py-1.5 rounded-md flex items-center justify-between gap-3 text-left shrink-0 transition cursor-pointer outline-none focus:outline-none ${
                    isSelected ? 'bg-[#343434]' : 'hover:bg-[#2c2c2c]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`font-mono text-[11px] truncate ${
                          isSelected ? 'text-text-primary font-semibold' : 'text-text-primary'
                        }`}
                      >
                        {m.id}
                      </span>
                      {isSelected && (
                        <span className="px-1.5 py-0.2 rounded bg-[#EDEDED] text-[#141414] text-[9px] font-mono font-medium shrink-0">
                          active
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-text-secondary truncate">{m.summary}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="px-1.5 py-0.5 rounded bg-element text-[9px] font-mono text-text-secondary">
                      {m.provider}
                    </span>
                    {m.capabilities.slice(0, 2).map((cap) => (
                      <span
                        key={cap}
                        className="px-1.5 py-0.5 rounded bg-ovl text-[9px] font-mono text-text-secondary"
                      >
                        {cap}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })
          ) : (
            <div className="py-5 text-center text-[11px] text-text-secondary">
              {models.length === 0
                ? 'No live models discovered. Add provider API keys to liate.cpp/.env and click Refresh.'
                : 'No models match this category/filter.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

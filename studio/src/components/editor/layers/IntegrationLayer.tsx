import React, { useEffect, useState } from 'react';
import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  size as floatingSize,
  useDismiss,
  useFloating,
  useInteractions,
} from '@floating-ui/react';
import { AgentIntegrationConfig, AgentSpec } from '../../../store/studioStore';
import { studioFetch } from '../../../lib/studioAdapter';
import { SlidingCapsules } from '../../ui/SlidingCapsules';
import { HugeiconsIcon } from '@hugeicons/react';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';

interface IntegrationLayerProps {
  agent: AgentSpec;
  updateActiveAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
}

type MemoryMode = 'ephemeral' | 'file' | 'sqlite' | 'libsql';

function detectMemoryMode(mem: string): MemoryMode {
  const m = mem.trim().toLowerCase();
  if (!m || m === 'ephemeral' || m === ':memory:') return 'ephemeral';
  if (m.startsWith('libsql://')) return 'libsql';
  if (m.startsWith('sqlite://') || m.endsWith('.db') || m.endsWith('.sqlite')) return 'sqlite';
  return 'file';
}

const EMBED_PRESETS = [
  { id: 'cloudflare/@cf/baai/bge-base-en-v1.5', label: 'cf bge-base' },
  { id: 'cloudflare/@cf/baai/bge-small-en-v1.5', label: 'cf bge-small' },
  { id: 'ollama/nomic-embed-text', label: 'ollama nomic' },
];

export const IntegrationLayer: React.FC<IntegrationLayerProps> = ({ agent, updateActiveAgent }) => {
  const [newKnowledge, setNewKnowledge] = useState('');
  const [newCustomKey, setNewCustomKey] = useState('');
  const [newCustomVal, setNewCustomVal] = useState('');
  const [stateDraft, setStateDraft] = useState<string | null>(null);
  const [stateError, setStateError] = useState<string | null>(null);
  const [embedModels, setEmbedModels] = useState<Array<{ id: string; provider: string }>>([]);
  const [embedMenuOpen, setEmbedMenuOpen] = useState(false);

  const { refs: embedRefs, floatingStyles: embedFloatingStyles, context: embedCtx } = useFloating({
    open: embedMenuOpen,
    onOpenChange: setEmbedMenuOpen,
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(4),
      flip(),
      shift({ padding: 8 }),
      floatingSize({
        apply({ rects, elements }) {
          Object.assign(elements.floating.style, {
            width: `${rects.reference.width}px`,
          });
        },
      }),
    ],
  });
  const embedDismiss = useDismiss(embedCtx);
  const { getReferenceProps: getEmbedRefProps, getFloatingProps: getEmbedFloatProps } =
    useInteractions([embedDismiss]);

  useEffect(() => {
    setStateDraft(null);
    setStateError(null);
  }, [agent.id]);

  useEffect(() => {
    let active = true;
    studioFetch('/api/models')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.models)) return;
        const list = data.models
          .filter((m: any) => Array.isArray(m?.capabilities) && m.capabilities.includes('embeddings'))
          .map((m: any) => ({ id: String(m.id), provider: String(m.provider || '') }));
        setEmbedModels(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const ic: AgentIntegrationConfig = agent.integrationConfig || {
    memory: `sessions/${(agent.name || 'agent').toLowerCase().replace(/[^a-z0-9_-]/g, '-')}`,
    embedModel: '',
    knowledge: [],
    context: '',
    agentId: '',
    email: '',
  };

  const memoryMode = detectMemoryMode(ic.memory || '');
  const slug = (agent.name || 'agent').toLowerCase().replace(/[^a-z0-9_-]/g, '-') || 'agent';

  const patchI = (patch: Partial<AgentIntegrationConfig>) => {
    updateActiveAgent((ag) => {
      const current: AgentIntegrationConfig = ag.integrationConfig || {
        memory: ic.memory,
        embedModel: ic.embedModel || '',
        knowledge: ic.knowledge || [],
        context: ic.context || '',
        state: ic.state,
        agentId: ic.agentId || '',
        email: ic.email || '',
        custom: ic.custom,
      };
      return {
        ...ag,
        integrationConfig: { ...current, ...patch },
      };
    });
  };

  const handleMemoryModeChange = (mode: string) => {
    if (mode === 'ephemeral') patchI({ memory: 'ephemeral' });
    else if (mode === 'file') patchI({ memory: `sessions/${slug}` });
    else if (mode === 'sqlite') patchI({ memory: `sqlite://.liate/sessions/${slug}.db` });
    else if (mode === 'libsql') patchI({ memory: `libsql://your-db.turso.io` });
  };

  const handleAddKnowledge = () => {
    const val = newKnowledge.trim();
    if (!val) return;
    const current = ic.knowledge || [];
    if (!current.includes(val)) {
      patchI({ knowledge: [...current, val] });
    }
    setNewKnowledge('');
  };

  const handleAddCustom = () => {
    const k = newCustomKey.trim();
    if (!k) return;
    patchI({
      custom: {
        ...(ic.custom || {}),
        [k]: newCustomVal,
      },
    });
    setNewCustomKey('');
    setNewCustomVal('');
  };

  const handleStateChange = (raw: string) => {
    setStateDraft(raw);
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '{}') {
      setStateError(null);
      patchI({ state: undefined });
      return;
    }
    try {
      const parsed = JSON.parse(trimmed);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setStateError('State must be a JSON object.');
        return;
      }
      setStateError(null);
      patchI({ state: parsed });
    } catch {
      setStateError('Invalid JSON');
    }
  };

  const knowledgeList = ic.knowledge || [];
  const customEntries = Object.entries(ic.custom || {});
  const stateValue =
    stateDraft !== null
      ? stateDraft
      : ic.state && Object.keys(ic.state).length > 0
      ? JSON.stringify(ic.state, null, 2)
      : '';

  return (
    <div className="space-y-3.5 font-sans text-xs">
      {/* 1. Memory Backend (memory.cpp: InMemory, FileJson, SQLite3 WAL, Turso libSQL) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-[11px] text-text-secondary">
            Memory Adapter <span className="font-mono text-text-secondary/70">(I.memory)</span>
          </label>
          <SlidingCapsules
            size="sm"
            options={[
              { id: 'ephemeral', label: 'ephemeral' },
              { id: 'file', label: 'sessions/' },
              { id: 'sqlite', label: 'sqlite://' },
              { id: 'libsql', label: 'libsql://' },
            ]}
            activeId={memoryMode}
            onChange={handleMemoryModeChange}
          />
        </div>
        <input
          type="text"
          value={ic.memory}
          onChange={(e) => patchI({ memory: e.target.value })}
          placeholder="sessions/my-agent | sqlite://.liate/memory.db | libsql://... | ephemeral"
          className="w-full h-7 bg-element/40 px-2.5 rounded font-mono text-[11px] text-text-primary focus:outline-none"
        />
      </div>

      {/* 1b. Vector Embedding Model (sqlite-vec hybrid RRF recall) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-[11px] text-text-secondary">
            Embedding Model{' '}
            <span className="font-mono text-text-secondary/70">(I.embedModel · sqlite-vec)</span>
          </label>
          <div className="flex items-center gap-1 flex-wrap">
            {EMBED_PRESETS.map((p) => {
              const active = (ic.embedModel || '').trim() === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => patchI({ embedModel: active ? '' : p.id })}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] transition cursor-pointer ${
 active
 ? 'bg-[#EDEDED] text-[#141414] font-medium'
 : 'bg-element text-text-secondary hover:text-text-primary'
 }`}
                  title={p.id}
                >
                  {p.label}
                </button>
              );
            })}
            {ic.embedModel && (
              <button
                type="button"
                onClick={() => patchI({ embedModel: '' })}
                className="px-1.5 py-0.5 rounded font-mono text-[10px] bg-element text-text-secondary hover:text-status-error cursor-pointer"
                title="Clear embedding model (use FTS5 only)"
              >
                off
              </button>
            )}
          </div>
        </div>
        <input
          ref={embedRefs.setReference}
          type="text"
          value={ic.embedModel || ''}
          onChange={(e) => {
            patchI({ embedModel: e.target.value });
            setEmbedMenuOpen(true);
          }}
          {...getEmbedRefProps({
            onFocus: () => setEmbedMenuOpen(true),
          })}
          placeholder="cloudflare/@cf/baai/bge-base-en-v1.5 | ollama/nomic-embed-text"
          className="w-full h-7 bg-element/40 px-2.5 rounded font-mono text-[11px] text-text-primary focus:outline-none"
        />
        {embedMenuOpen && (() => {
          const query = (ic.embedModel || '').trim().toLowerCase();
          const allIds = Array.from(
            new Set([
              ...EMBED_PRESETS.map((p) => p.id),
              ...embedModels.map((m) => m.id),
            ])
          ).filter((id) => !query || id.toLowerCase().includes(query));
          if (allIds.length === 0) return null;
          return (
            <FloatingPortal>
              <div
                ref={embedRefs.setFloating}
                style={embedFloatingStyles}
                {...getEmbedFloatProps()}
                className="max-h-56 overflow-y-auto bg-[#2a2a2a] rounded-lg p-1 space-y-0.5 z-[90]"
              >
                {allIds.map((id) => {
                  const selected = (ic.embedModel || '').trim() === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        patchI({ embedModel: id });
                        setEmbedMenuOpen(false);
                      }}
                      className={`w-full h-7 px-2.5 rounded-md flex items-center text-left font-mono text-[11px] shrink-0 whitespace-nowrap truncate transition cursor-pointer outline-none focus:outline-none ${
                        selected
                          ? 'bg-[#383838] text-white'
                          : 'text-[#d4d4d4] hover:bg-[#323232] hover:text-white'
                      }`}
                    >
                      {id}
                    </button>
                  );
                })}
              </div>
            </FloatingPortal>
          );
        })()}
      </div>

      {/* 2. Knowledge Sources (knowledge.cpp: local files/dirs, repos, inline docs) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-[11px] text-text-secondary">
            Knowledge &amp; Repo Sources{' '}
            <span className="font-mono text-text-secondary/70">(I.knowledge[])</span>
          </label>
          <span className="text-[9.5px] font-mono text-text-secondary/70 truncate">
            .md · .txt · .json · .ts · .py · .cpp · .rs
          </span>
        </div>

        {knowledgeList.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {knowledgeList.map((src, idx) => (
              <span
                key={`${src}-${idx}`}
                className="px-2.5 py-1 bg-element rounded text-[11px] font-mono text-text-primary flex items-center gap-1.5"
              >
                <span className="truncate max-w-[260px]">{src}</span>
                <button
                  type="button"
                  onClick={() => patchI({ knowledge: knowledgeList.filter((_, i) => i !== idx) })}
                  className="text-text-secondary hover:text-status-error cursor-pointer"
                  title="Remove source"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={10} />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newKnowledge}
            onChange={(e) => setNewKnowledge(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddKnowledge();
              }
            }}
            placeholder="./docs, ./README.md, repo path, or inline text..."
            className="flex-1 h-7 bg-element/20 px-2.5 rounded text-[11px] font-mono text-text-primary focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddKnowledge}
            className="h-7 flex items-center gap-1 px-2.5 bg-element hover:bg-element-hover text-text-primary rounded text-[11px] transition cursor-pointer shrink-0"
          >
            <HugeiconsIcon icon={PlusSignIcon} size={11} />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* 3. Context URL / Object (e.g. https://docs.liate.dev) */}
      <div className="space-y-1">
        <label className="text-[11px] text-text-secondary block">
          Context URL / Reference{' '}
          <span className="font-mono text-text-secondary/70">(I.context)</span>
        </label>
        <input
          type="text"
          value={ic.context || ''}
          onChange={(e) => patchI({ context: e.target.value })}
          placeholder="https://docs.liate.dev or JSON object"
          className="w-full h-7 bg-element/40 px-2.5 rounded font-mono text-[11px] text-text-primary focus:outline-none"
        />
      </div>

      {/* 4. Optional Identity Bindings (agentId / email from schema) */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[11px] text-text-secondary block">
            Agent ID <span className="font-mono text-text-secondary/70">(I.agentId)</span>
          </label>
          <input
            type="text"
            value={ic.agentId || ''}
            onChange={(e) => patchI({ agentId: e.target.value })}
            placeholder="optional external ID"
            className="w-full h-7 bg-element/40 px-2.5 rounded font-mono text-[11px] text-text-primary focus:outline-none"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] text-text-secondary block">
            Email <span className="font-mono text-text-secondary/70">(I.email)</span>
          </label>
          <input
            type="text"
            value={ic.email || ''}
            onChange={(e) => patchI({ email: e.target.value })}
            placeholder="liate@agentmail.to"
            className="w-full h-7 bg-element/40 px-2.5 rounded font-mono text-[11px] text-text-primary focus:outline-none"
          />
        </div>
      </div>

      {/* 5. Persistent Session State (I.state) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="text-[11px] text-text-secondary">
            Initial State JSON <span className="font-mono text-text-secondary/70">(I.state)</span>
          </label>
          {stateError && <span className="text-[10px] font-mono text-status-error">{stateError}</span>}
        </div>
        <textarea
          value={stateValue}
          onChange={(e) => handleStateChange(e.target.value)}
          rows={2}
          placeholder='{"env": "local"}'
          className="w-full bg-element/40 px-2.5 py-1.5 rounded font-mono text-[11px] text-text-primary focus:outline-none resize-y select-text"
        />
      </div>

      {/* 6. Custom Connectors / Repo / Lib Keys (additionalProperties in schema) */}
      <div className="space-y-1.5 pt-1 border-t border-border/40">
        <label className="text-[11px] text-text-secondary block">
          Custom Integration Keys{' '}
          <span className="font-mono text-text-secondary/70">(github, repo, webhook, db, lib...)</span>
        </label>

        {customEntries.length > 0 && (
          <div className="space-y-1">
            {customEntries.map(([k, v]) => (
              <div key={k} className="flex items-center gap-2">
                <span className="w-32 h-7 px-2 rounded bg-element font-mono text-[11px] text-text-primary flex items-center truncate shrink-0">
                  {k}
                </span>
                <input
                  type="text"
                  value={v}
                  onChange={(e) =>
                    patchI({
                      custom: {
                        ...(ic.custom || {}),
                        [k]: e.target.value,
                      },
                    })
                  }
                  className="flex-1 h-7 bg-element/40 px-2.5 rounded font-mono text-[11px] text-text-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...(ic.custom || {}) };
                    delete next[k];
                    patchI({ custom: Object.keys(next).length > 0 ? next : undefined });
                  }}
                  className="p-1 text-text-secondary hover:text-status-error cursor-pointer"
                  title={`Remove ${k}`}
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={11} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newCustomKey}
            onChange={(e) => setNewCustomKey(e.target.value)}
            placeholder="key (e.g. github)"
            className="w-32 h-7 bg-element/20 px-2 rounded font-mono text-[11px] text-text-primary focus:outline-none shrink-0"
          />
          <input
            type="text"
            value={newCustomVal}
            onChange={(e) => setNewCustomVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustom();
              }
            }}
            placeholder="value (e.g. openliate/liate.cpp or https://...)"
            className="flex-1 h-7 bg-element/20 px-2.5 rounded font-mono text-[11px] text-text-primary focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddCustom}
            className="h-7 flex items-center gap-1 px-2.5 bg-element hover:bg-element-hover text-text-primary rounded text-[11px] transition cursor-pointer shrink-0"
          >
            <HugeiconsIcon icon={PlusSignIcon} size={11} />
            <span>Add</span>
          </button>
        </div>
      </div>
    </div>
  );
};

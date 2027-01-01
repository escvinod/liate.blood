import React, { useState } from 'react';
import { AgentSpec, useStudioStore } from '../../../store/studioStore';
import { ThemedNumberInput } from '../../ui/ThemedNumberInput';
import { HugeiconsIcon } from '@hugeicons/react';
import ShieldCheckIcon from '@hugeicons/core-free-icons/ShieldCheckIcon';
import Key01Icon from '@hugeicons/core-free-icons/Key01Icon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';

interface EnvLayerProps {
  agent: AgentSpec;
  updateActiveAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
}

const RESERVED_KEYS = new Set(['MAX_TURNS', 'TIMEOUT_SECONDS', 'HITL_APPROVAL']);

function suggestKeyForProvider(provider: string): string {
  const p = provider.trim().toLowerCase();
  if (p === 'sarvam') return 'SARVAM_API_KEY';
  if (p === 'openai') return 'OPENAI_API_KEY';
  if (p === 'anthropic') return 'ANTHROPIC_API_KEY';
  if (p === 'google' || p === 'gemini') return 'GEMINI_API_KEY';
  if (p === 'openrouter') return 'OPENROUTER_API_KEY';
  if (p === 'vercel') return 'AI_GATEWAY_API_KEY';
  if (p === 'cloudflare') return 'CLOUDFLARE_API_TOKEN';
  if (p === 'neon') return 'NEON_AI_GATEWAY_TOKEN';
  if (p === 'mastra') return 'MASTRA_GATEWAY_API_KEY';
  if (p === 'deepgram') return 'DEEPGRAM_API_KEY';
  return '';
}

export const EnvLayer: React.FC<EnvLayerProps> = ({ agent, updateActiveAgent }) => {
  const { runtimeKeys, setRuntimeKey, removeRuntimeKey } = useStudioStore();
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyVal, setNewKeyVal] = useState('');
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  const envVars = agent.executionConfig.envVars || {};
  const suggested = suggestKeyForProvider(agent.modelConfig.provider);

  const keyNames = Array.from(
    new Set([
      ...Object.keys(envVars).filter((k) => !RESERVED_KEYS.has(k)),
      ...Object.keys(runtimeKeys).filter((k) => !RESERVED_KEYS.has(k)),
      ...(suggested ? [suggested] : []),
    ])
  );

  const ensureEnvBinding = (keyName: string) => {
    updateActiveAgent((ag) => ({
      ...ag,
      executionConfig: {
        ...ag.executionConfig,
        envVars: {
          ...(ag.executionConfig.envVars || {}),
          [keyName]: ag.executionConfig.envVars?.[keyName] || `$${keyName}`,
        },
      },
    }));
  };

  const handleAddKey = () => {
    const clean = newKeyName.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!clean) return;
    ensureEnvBinding(clean);
    if (newKeyVal.trim()) {
      setRuntimeKey(clean, newKeyVal.trim());
    }
    setNewKeyName('');
    setNewKeyVal('');
  };

  const handleRemoveKey = (keyName: string) => {
    removeRuntimeKey(keyName);
    updateActiveAgent((ag) => {
      const next = { ...(ag.executionConfig.envVars || {}) };
      delete next[keyName];
      const nextRaw = ag.rawManifest ? JSON.parse(JSON.stringify(ag.rawManifest)) : undefined;
      if (nextRaw?.E && typeof nextRaw.E === 'object') {
        delete nextRaw.E[keyName];
      }
      return {
        ...ag,
        ...(nextRaw ? { rawManifest: nextRaw } : {}),
        executionConfig: {
          ...ag.executionConfig,
          envVars: Object.keys(next).length > 0 ? next : undefined,
        },
      };
    });
  };

  return (
    <div className="space-y-3 font-sans text-xs">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-[11px] text-text-secondary block mb-1">
            MAX_TURNS (ReAct Loop Limit)
          </label>
          <ThemedNumberInput
            value={agent.executionConfig.maxTurns}
            onChange={(val) =>
              updateActiveAgent((ag) => ({
                ...ag,
                executionConfig: {
                  ...ag.executionConfig,
                  maxTurns: val,
                },
              }))
            }
            min={1}
            max={100}
            step={1}
          />
        </div>
        <div>
          <label className="text-[11px] text-text-secondary block mb-1">
            Execution Timeout (Seconds)
          </label>
          <ThemedNumberInput
            value={agent.executionConfig.timeoutSeconds}
            onChange={(val) =>
              updateActiveAgent((ag) => ({
                ...ag,
                executionConfig: {
                  ...ag.executionConfig,
                  timeoutSeconds: val,
                },
              }))
            }
            min={1}
            max={300}
            step={5}
          />
        </div>
      </div>

      {/* On-the-Fly API Keys (memory only — sent as `keys` on remote URLs, never saved to liate.json) */}
      <div className="space-y-2 pt-2 border-t border-border/40">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-[11px] text-text-secondary flex items-center gap-1.5">
            <HugeiconsIcon icon={Key01Icon} size={12} className="text-text-secondary" />
            <span>
              On-the-Fly Keys <span className="font-mono text-text-secondary/70">(E / keys)</span>
            </span>
          </label>
          <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-element text-text-secondary">
            memory only · never saved to liate.json
          </span>
        </div>

        <div className="space-y-1.5">
          {keyNames.map((keyName) => {
            const val = runtimeKeys[keyName] || '';
            const isShown = Boolean(revealed[keyName]);
            return (
              <div key={keyName} className="flex items-center gap-2">
                <span className="w-40 h-7 px-2 rounded bg-element font-mono text-[10.5px] text-text-primary flex items-center truncate shrink-0">
                  {keyName}
                </span>
                <input
                  type={isShown ? 'text' : 'password'}
                  value={val}
                  onChange={(e) => {
                    setRuntimeKey(keyName, e.target.value);
                    if (!envVars[keyName]) ensureEnvBinding(keyName);
                  }}
                  placeholder={`Paste ${keyName} for remote /run...`}
                  className="flex-1 h-7 bg-element/40 px-2.5 rounded font-mono text-[11px] text-text-primary focus:outline-none select-text"
                />
                <button
                  type="button"
                  onClick={() => setRevealed((p) => ({ ...p, [keyName]: !p[keyName] }))}
                  className="h-7 px-2 rounded bg-element hover:bg-element-hover text-[10px] font-mono text-text-secondary hover:text-text-primary cursor-pointer shrink-0"
                >
                  {isShown ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveKey(keyName)}
                  className="p-1 text-text-secondary hover:text-status-error cursor-pointer shrink-0"
                  title={`Remove ${keyName}`}
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={11} />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newKeyName}
            onChange={(e) => setNewKeyName(e.target.value)}
            placeholder="ENV_KEY_NAME"
            className="w-40 h-7 bg-element/20 px-2 rounded font-mono text-[11px] text-text-primary focus:outline-none shrink-0"
          />
          <input
            type="password"
            value={newKeyVal}
            onChange={(e) => setNewKeyVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddKey();
              }
            }}
            placeholder="Optional on-the-fly secret value..."
            className="flex-1 h-7 bg-element/20 px-2.5 rounded font-mono text-[11px] text-text-primary focus:outline-none select-text"
          />
          <button
            type="button"
            onClick={handleAddKey}
            className="h-7 flex items-center gap-1 px-2.5 bg-element hover:bg-element-hover text-text-primary rounded text-[11px] transition cursor-pointer shrink-0"
          >
            <HugeiconsIcon icon={PlusSignIcon} size={11} />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* HITL Approvals */}
      <div className="flex items-center justify-between p-2.5 rounded bg-element/20">
        <div>
          <span className="text-text-primary font-medium block">
            Human-in-the-Loop (HITL Approvals)
          </span>
          <span className="text-[11px] text-text-secondary">
            Require interactive confirmation before executing tools
          </span>
        </div>
        <button
          type="button"
          onClick={() =>
            updateActiveAgent((ag) => ({
              ...ag,
              executionConfig: {
                ...ag.executionConfig,
                hitlApproval: !ag.executionConfig.hitlApproval,
              },
            }))
          }
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition cursor-pointer ${
 agent.executionConfig.hitlApproval
 ? 'bg-element text-status-success '
 : 'bg-element text-text-secondary '
 }`}
        >
          <HugeiconsIcon icon={ShieldCheckIcon} size={13} />
          <span>{agent.executionConfig.hitlApproval ? 'Enabled' : 'Disabled'}</span>
        </button>
      </div>
    </div>
  );
};

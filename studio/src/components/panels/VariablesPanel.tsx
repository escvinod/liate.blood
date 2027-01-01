import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { studioFetch } from '../../lib/studioAdapter';
import { toLiateJson, type AgentSpec } from '../../store/studioStore';
import { HugeiconsIcon } from '@hugeicons/react';
import ViewIcon from '@hugeicons/core-free-icons/ViewIcon';
import ViewOffIcon from '@hugeicons/core-free-icons/ViewOffIcon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';

interface VariablesPanelProps {
  agent?: AgentSpec;
  onPatchAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
}

function extractReferencedVars(agent: AgentSpec): string[] {
  const names = new Set<string>();
  const text = JSON.stringify({
    spec: toLiateJson(agent),
    headers: agent.headers,
    payload: agent.payload,
  });

  // Match {{VAR_NAME}} and $VAR_NAME (uppercase env-style)
  for (const m of text.matchAll(/\{\{\s*([A-Z_][A-Z0-9_]*)\s*\}\}/g)) {
    names.add(m[1]);
  }
  for (const m of text.matchAll(/\$([A-Z_][A-Z0-9_]{2,})/g)) {
    names.add(m[1]);
  }
  return Array.from(names).sort();
}

export const VariablesPanel: React.FC<VariablesPanelProps> = ({ agent, onPatchAgent }) => {
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [vaultMasked, setVaultMasked] = useState<Record<string, string>>({});
  const [vaultPath, setVaultPath] = useState('.liate/.env');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');

  useEffect(() => {
    let active = true;
    studioFetch('/api/env')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            ok?: boolean;
            path?: string;
            entries?: Array<{ key: string; masked: string }>;
          } | null
        ) => {
          if (!active || !data?.ok || !Array.isArray(data.entries)) return;
          if (data.path) setVaultPath(data.path);
          const next: Record<string, string> = {};
          for (const entry of data.entries) next[entry.key] = entry.masked;
          setVaultMasked(next);
        }
      )
      .catch(() => {
        // server offline — keep in-memory editing working
      });
    return () => {
      active = false;
    };
  }, []);

  const envVars = agent?.executionConfig?.envVars || {};

  const referencedKeys = useMemo(
    () => (agent ? extractReferencedVars(agent) : []),
    [agent]
  );

  const allKeys = useMemo(() => {
    const s = new Set([...referencedKeys, ...Object.keys(envVars)]);
    return Array.from(s).sort();
  }, [referencedKeys, envVars]);

  if (!agent) {
    return (
      <div className="p-6 text-center text-[11.5px] text-text-secondary">
        Select an agent to inspect its variables.
      </div>
    );
  }

  const setVar = (key: string, value: string) => {
    onPatchAgent((ag) => ({
      ...ag,
      executionConfig: {
        ...ag.executionConfig,
        envVars: { ...(ag.executionConfig.envVars || {}), [key]: value },
      },
    }));
  };

  const persistVarToVault = async (key: string, value: string, silent = false) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setSavingKey(key);
    try {
      const res = await studioFetch('/api/env', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value: trimmed }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        key?: string;
        masked?: string;
        path?: string;
        error?: string;
      } | null;
      if (res.ok && data?.ok) {
        if (data.path) setVaultPath(data.path);
        setVaultMasked((prev) => ({
          ...prev,
          [data.key || key]: data.masked || '••••••••',
        }));
        if (!silent) toast.success(`Saved ${data.key || key} to ${data.path || vaultPath}`);
      } else if (!silent) {
        toast.error(data?.error || `Failed to save ${key}`);
      }
    } catch {
      if (!silent) toast.error('Could not reach Studio server to save .liate/.env');
    } finally {
      setSavingKey((cur) => (cur === key ? null : cur));
    }
  };

  const removeVar = (key: string) => {
    onPatchAgent((ag) => {
      const next = { ...(ag.executionConfig.envVars || {}) };
      delete next[key];
      return {
        ...ag,
        executionConfig: { ...ag.executionConfig, envVars: next },
      };
    });
    if (key in vaultMasked) {
      studioFetch(`/api/env/${encodeURIComponent(key)}`, { method: 'DELETE' })
        .then((res) => {
          if (!res.ok) return;
          setVaultMasked((prev) => {
            const next = { ...prev };
            delete next[key];
            return next;
          });
          toast.success(`Removed ${key} from ${vaultPath}`);
        })
        .catch(() => {
          // ignore network errors
        });
    }
  };

  const handleAdd = () => {
    const k = newKey.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!k) return;
    setVar(k, newVal);
    if (newVal.trim()) void persistVarToVault(k, newVal);
    setNewKey('');
    setNewVal('');
  };

  return (
    <div className="space-y-3 select-none">
      <div className="space-y-3">
        {allKeys.length === 0 ? (
          <p className="py-6 text-center text-[11px] text-text-secondary leading-relaxed">
            No <span className="font-mono">$VAR</span> secrets referenced yet. Add one below or reference{' '}
            <span className="font-mono">$API_KEY</span> in <span className="font-mono">liate.json</span>.
          </p>
        ) : (
          <div className="divide-y divide-border/50">
            {allKeys.map((key) => {
              const val = envVars[key] || '';
              const savedPreview = vaultMasked[key] || '';
              const isOpen = Boolean(revealed[key]);
              return (
                <div key={key} className="py-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-4 h-4 rounded bg-element text-[9px] font-mono font-semibold text-text-secondary flex items-center justify-center shrink-0">
                        E
                      </span>
                      <span className="font-mono text-[11px] font-medium text-text-primary truncate">
                        {key}
                      </span>
                      {savedPreview && (
                        <span className="text-[9.5px] font-mono text-text-secondary/60 shrink-0">
                          {savingKey === key ? 'saving...' : vaultPath}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setRevealed((p) => ({ ...p, [key]: !p[key] }))}
                        title={isOpen ? 'Hide value' : 'Reveal value'}
                        className="w-5 h-5 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-element cursor-pointer"
                      >
                        <HugeiconsIcon icon={isOpen ? ViewOffIcon : ViewIcon} size={11} />
                      </button>
                      {(key in envVars || key in vaultMasked) && (
                        <button
                          type="button"
                          onClick={() => removeVar(key)}
                          title="Remove variable"
                          className="w-5 h-5 rounded flex items-center justify-center text-text-secondary hover:text-status-error hover:bg-element cursor-pointer"
                        >
                          <HugeiconsIcon icon={Cancel01Icon} size={10} />
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type={isOpen ? 'text' : 'password'}
                    value={val}
                    onChange={(e) => setVar(key, e.target.value)}
                    onBlur={(e) => {
                      if (e.target.value.trim()) void persistVarToVault(key, e.target.value, true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && val.trim()) {
                        void persistVarToVault(key, val);
                      }
                    }}
                    placeholder={savedPreview ? `${savedPreview} (saved)` : 'Not set'}
                    className="w-full h-7 px-2.5 rounded-md bg-element font-mono text-[11px] text-text-primary placeholder:text-text-secondary/50 focus:outline-none select-text"
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Add variable */}
        <div className="pt-2 border-t border-border/60 space-y-1.5">
          <div className="text-[10.5px] font-medium text-text-secondary">Add variable</div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="API_KEY"
              className="flex-1 min-w-0 h-7 px-2.5 rounded-md bg-element font-mono text-[11px] text-text-primary placeholder:text-text-secondary/50 focus:outline-none select-text"
            />
            <input
              type="password"
              value={newVal}
              onChange={(e) => setNewVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAdd();
              }}
              placeholder="value"
              className="flex-1 min-w-0 h-7 px-2.5 rounded-md bg-element font-mono text-[11px] text-text-primary placeholder:text-text-secondary/50 focus:outline-none select-text"
            />
            <button
              type="button"
              disabled={!newKey.trim()}
              onClick={handleAdd}
              className="shrink-0 h-7 px-2.5 rounded-md bg-element hover:bg-element-hover text-[11px] font-medium text-text-primary flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-40"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={11} />
              <span>Add</span>
            </button>
          </div>
        </div>
      </div>

      <p className="text-[10px] text-text-secondary/80">
        Stored locally in <span className="font-mono">{vaultPath}</span> (gitignored) — never written to{' '}
        <span className="font-mono">liate.json</span> or public Share links.
      </p>
    </div>
  );
};

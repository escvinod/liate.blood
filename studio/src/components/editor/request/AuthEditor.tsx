import React from 'react';
import { AgentSpec } from '../../../store/studioStore';

interface AuthEditorProps {
  agent: AgentSpec;
  updateActiveAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
}

export const AuthEditor: React.FC<AuthEditorProps> = ({ agent, updateActiveAgent }) => {
  return (
    <div className="space-y-4 font-sans text-xs">
      <div className="flex items-center gap-3">
        <label className="text-[11px] text-text-secondary">Type:</label>
        <div className="flex items-center gap-1.5">
          {(['bearer', 'apiKey', 'none'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() =>
                updateActiveAgent((ag) => ({
                  ...ag,
                  auth: { ...(ag.auth || { token: '' }), type },
                }))
              }
              className={`px-3 py-1 rounded text-xs transition cursor-pointer font-mono ${
 (agent.auth?.type || 'bearer') === type
 ? 'bg-element text-text-primary font-semibold'
 : 'text-text-secondary hover:text-text-primary hover:bg-element/40 '
 }`}
            >
              {type === 'bearer' ? 'Bearer Token' : type === 'apiKey' ? 'API Key' : 'No Auth'}
            </button>
          ))}
        </div>
      </div>

      {(agent.auth?.type || 'bearer') === 'bearer' && (
        <div className="space-y-2 max-w-lg">
          <label className="text-[11px] text-text-secondary block">Token</label>
          <input
            type="password"
            value={agent.auth?.token || ''}
            onChange={(e) =>
              updateActiveAgent((ag) => ({
                ...ag,
                auth: { ...(ag.auth || { type: 'bearer' }), token: e.target.value },
              }))
            }
            placeholder="Enter Bearer Token..."
            className="w-full bg-ovl border border-border px-3 py-1.5 rounded font-mono text-xs text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-text-secondary/50"
          />
          <p className="text-[10px] text-text-secondary">
            The token will be passed as standard <span className="font-mono text-text-primary">Authorization: Bearer &lt;token&gt;</span>.
          </p>
        </div>
      )}

      {agent.auth?.type === 'apiKey' && (
        <div className="grid grid-cols-2 gap-3 max-w-lg">
          <div>
            <label className="text-[11px] text-text-secondary block mb-1">Key Name</label>
            <input
              type="text"
              value={agent.auth?.keyName || 'X-API-Key'}
              onChange={(e) =>
                updateActiveAgent((ag) => ({
                  ...ag,
                  auth: { ...(ag.auth || { type: 'apiKey', token: '' }), keyName: e.target.value },
                }))
              }
              placeholder="e.g. X-API-Key"
              className="w-full bg-ovl border border-border px-3 py-1.5 rounded font-mono text-xs text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-text-secondary/50"
            />
          </div>
          <div>
            <label className="text-[11px] text-text-secondary block mb-1">Value</label>
            <input
              type="password"
              value={agent.auth?.token || ''}
              onChange={(e) =>
                updateActiveAgent((ag) => ({
                  ...ag,
                  auth: { ...(ag.auth || { type: 'apiKey' }), token: e.target.value },
                }))
              }
              placeholder="Key value..."
              className="w-full bg-ovl border border-border px-3 py-1.5 rounded font-mono text-xs text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-text-secondary/50"
            />
          </div>
        </div>
      )}

      {agent.auth?.type === 'none' && (
        <div className="text-text-secondary text-xs italic py-2">
          This request runs anonymously without authentication headers.
        </div>
      )}
    </div>
  );
};

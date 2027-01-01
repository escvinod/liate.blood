import React, { useState } from 'react';
import { AgentSpec } from '../../../store/studioStore';
import { HugeiconsIcon } from '@hugeicons/react';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';

interface HeadersEditorProps {
  agent: AgentSpec;
  updateActiveAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
}

export const HeadersEditor: React.FC<HeadersEditorProps> = ({ agent, updateActiveAgent }) => {
  const [newHeaderKey, setNewHeaderKey] = useState('');
  const [newHeaderValue, setNewHeaderValue] = useState('');

  const handleAddHeader = () => {
    if (newHeaderKey.trim()) {
      const updated = { ...(agent.headers || {}), [newHeaderKey.trim()]: newHeaderValue };
      updateActiveAgent((ag) => ({ ...ag, headers: updated }));
      setNewHeaderKey('');
      setNewHeaderValue('');
    }
  };

  return (
    <div className="space-y-2 font-mono text-xs">
      <div className="space-y-1.5 mb-2">
        {Object.entries(agent.headers || {}).map(([k, v]) => (
          <div key={k} className="flex items-center gap-2">
            <input
              type="text"
              value={k}
              readOnly
              className="w-48 bg-ovl border border-border px-2.5 py-1.5 rounded text-text-secondary focus:outline-none"
            />
            <input
              type="text"
              value={v}
              onChange={(e) => {
                const updated = { ...agent.headers, [k]: e.target.value };
                updateActiveAgent((ag) => ({ ...ag, headers: updated }));
              }}
              className="flex-1 bg-ovl border border-border px-2.5 py-1.5 rounded text-text-primary focus:outline-none focus:border-text-secondary/50"
            />
            <button
              type="button"
              onClick={() => {
                const updated = { ...agent.headers };
                delete updated[k];
                updateActiveAgent((ag) => ({ ...ag, headers: updated }));
              }}
              className="p-1.5 text-text-secondary hover:text-status-error hover:bg-element rounded transition cursor-pointer focus:outline-none"
              title="Remove Header"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={12} />
            </button>
          </div>
        ))}
      </div>

      {/* Add Header Inline Form */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={newHeaderKey}
          onChange={(e) => setNewHeaderKey(e.target.value)}
          placeholder="Key (e.g. Authorization)"
          className="w-48 bg-ovl border border-border px-2.5 py-1.5 rounded text-xs text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-text-secondary/50"
        />
        <input
          type="text"
          value={newHeaderValue}
          onChange={(e) => setNewHeaderValue(e.target.value)}
          placeholder="Value..."
          className="flex-1 bg-ovl border border-border px-2.5 py-1.5 rounded text-xs text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-text-secondary/50"
        />
        <button
          type="button"
          onClick={handleAddHeader}
          className="flex items-center gap-1 px-2.5 py-1.5 bg-element hover:bg-element-hover text-text-primary rounded text-xs font-medium transition cursor-pointer focus:outline-none"
        >
          <HugeiconsIcon icon={PlusSignIcon} size={12} />
          <span>Add</span>
        </button>
      </div>
    </div>
  );
};

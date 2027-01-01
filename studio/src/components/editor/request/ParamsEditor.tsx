import React, { useState } from 'react';
import { AgentSpec } from '../../../store/studioStore';
import { HugeiconsIcon } from '@hugeicons/react';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';

interface ParamsEditorProps {
  agent: AgentSpec;
  updateActiveAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
}

export const ParamsEditor: React.FC<ParamsEditorProps> = ({ agent, updateActiveAgent }) => {
  const [newParamKey, setNewParamKey] = useState('');
  const [newParamValue, setNewParamValue] = useState('');

  const handleAddParam = () => {
    if (newParamKey.trim()) {
      const updated = [
        ...(agent.params || []),
        { key: newParamKey.trim(), value: newParamValue, enabled: true },
      ];
      updateActiveAgent((ag) => ({ ...ag, params: updated }));
      setNewParamKey('');
      setNewParamValue('');
    }
  };

  return (
    <div className="space-y-2 font-mono text-xs">
      <div className="space-y-1.5 mb-2">
        {(agent.params || []).map((param, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={param.enabled}
              onChange={(e) => {
                const updated = [...(agent.params || [])];
                updated[idx].enabled = e.target.checked;
                updateActiveAgent((ag) => ({ ...ag, params: updated }));
              }}
              className="accent-[#EDEDED] cursor-pointer"
            />
            <input
              type="text"
              value={param.key}
              onChange={(e) => {
                const updated = [...(agent.params || [])];
                updated[idx].key = e.target.value;
                updateActiveAgent((ag) => ({ ...ag, params: updated }));
              }}
              placeholder="Key"
              className="w-44 bg-ovl border border-border px-2.5 py-1.5 rounded text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-text-secondary/50"
            />
            <input
              type="text"
              value={param.value}
              onChange={(e) => {
                const updated = [...(agent.params || [])];
                updated[idx].value = e.target.value;
                updateActiveAgent((ag) => ({ ...ag, params: updated }));
              }}
              placeholder="Value"
              className="flex-1 bg-ovl border border-border px-2.5 py-1.5 rounded text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-text-secondary/50"
            />
            <button
              type="button"
              onClick={() => {
                const updated = (agent.params || []).filter((_, i) => i !== idx);
                updateActiveAgent((ag) => ({ ...ag, params: updated }));
              }}
              className="p-1.5 text-text-secondary hover:text-status-error hover:bg-element rounded transition cursor-pointer focus:outline-none"
              title="Remove Parameter"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={12} />
            </button>
          </div>
        ))}
      </div>

      {/* Add Param Inline Form */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={newParamKey}
          onChange={(e) => setNewParamKey(e.target.value)}
          placeholder="Key (e.g. limit)"
          className="w-44 bg-ovl border border-border px-2.5 py-1.5 rounded text-xs text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-text-secondary/50"
        />
        <input
          type="text"
          value={newParamValue}
          onChange={(e) => setNewParamValue(e.target.value)}
          placeholder="Value..."
          className="flex-1 bg-ovl border border-border px-2.5 py-1.5 rounded text-xs text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:border-text-secondary/50"
        />
        <button
          type="button"
          onClick={handleAddParam}
          className="flex items-center gap-1 px-2.5 py-1.5 bg-element hover:bg-element-hover text-text-primary rounded text-xs font-medium transition cursor-pointer focus:outline-none"
        >
          <HugeiconsIcon icon={PlusSignIcon} size={12} />
          <span>Add</span>
        </button>
      </div>
    </div>
  );
};

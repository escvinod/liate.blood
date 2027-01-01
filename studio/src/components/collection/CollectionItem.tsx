import React from 'react';
import { AgentSpec } from '../../store/studioStore';
import { useWorkspaceRegistry } from '../../store/workspaceRegistry';
import { AgentAvatar } from '../ui/AgentAvatar';

interface CollectionItemProps {
  agent: AgentSpec;
  isActive: boolean;
  onSelect: () => void;
}

export const CollectionItem: React.FC<CollectionItemProps> = ({ agent, isActive, onSelect }) => {
  const isShipped = useWorkspaceRegistry((s) => Boolean(s.bindings[agent.id]?.shipped));

  return (
    <button
      onClick={onSelect}
      className={`w-full h-6 flex items-center justify-between px-2 rounded-md transition text-left cursor-pointer group ${
        isActive
          ? 'bg-[#383838] text-white font-medium'
          : 'text-[#d4d4d4] hover:text-white hover:bg-[#313131]'
      }`}
    >
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        <AgentAvatar
          seed={agent.sourceSlug || agent.id || agent.name}
          size={16}
          rounded="md"
          className="shrink-0"
        />
        <span className="truncate text-[11px] leading-tight">{agent.name}</span>
      </div>
      {isShipped && (
        <span
          title="Shipped"
          className="w-1.5 h-1.5 rounded-full bg-[#EDEDED]/80 shrink-0 ml-1.5"
        />
      )}
    </button>
  );
};

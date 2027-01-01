import React from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import Search01Icon from '@hugeicons/core-free-icons/Search01Icon';
import Settings01Icon from '@hugeicons/core-free-icons/Settings01Icon';
import SparklesIcon from '@hugeicons/core-free-icons/SparklesIcon';
import Folder01Icon from '@hugeicons/core-free-icons/Folder01Icon';
import { EnvironmentDropdown } from '../ui/EnvironmentDropdown';

interface HeaderBarProps {
  onOpenSettings?: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({ onOpenSettings }) => {
  return (
    <header className="h-10 bg-panel border-b border-border px-3 flex items-center justify-between select-none relative z-30">
      {/* Left: Brand & Workspace */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 font-bold tracking-tight text-text-primary">
          <div className="w-5 h-5 rounded bg-[#EDEDED] flex items-center justify-center text-[10px] text-[#141414] font-mono font-bold">
            L
          </div>
          <span className="text-sm font-semibold tracking-wider">liate</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-element text-text-secondary">
            v0.2.0
          </span>
        </div>

        <div className="h-4 w-[1px] bg-border mx-1" />

        <div className="flex items-center gap-2 text-xs text-text-secondary px-2 py-1 rounded-md bg-element/30">
          <HugeiconsIcon icon={Folder01Icon} size={12} className="text-text-secondary" />
          <span className="font-medium text-text-primary">Local Workspace</span>
          <span className="text-[9px] font-mono text-text-secondary/80">~/.liate</span>
        </div>
      </div>

      {/* Center: Search / Command Bar */}
      <div className="flex-1 max-w-md mx-4">
        <div className="relative flex items-center">
          <HugeiconsIcon icon={Search01Icon} size={13} className="absolute left-2.5 text-text-secondary" />
          <input
            type="text"
            readOnly
            placeholder="Search Agents, Blocks, MCP Tools... (Ctrl+K)"
            className="w-full bg-ovl text-xs text-text-primary pl-8 pr-12 py-1 rounded-md focus:outline-none transition placeholder:text-text-secondary/60 cursor-pointer"
          />
          <kbd className="absolute right-2 px-1.5 py-0.5 text-[9px] font-mono text-text-secondary bg-element rounded">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* Right: Environment Selector & Actions */}
      <div className="flex items-center gap-2">
        <EnvironmentDropdown />

        <button
          onClick={onOpenSettings}
          title="Studio Settings"
          className="p-1.5 text-text-secondary hover:text-text-primary hover:bg-element rounded transition cursor-pointer"
        >
          <HugeiconsIcon icon={Settings01Icon} size={15} />
        </button>
      </div>
    </header>
  );
};

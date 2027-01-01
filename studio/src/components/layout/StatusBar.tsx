import React from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import Settings01Icon from '@hugeicons/core-free-icons/Settings01Icon';
import Folder01Icon from '@hugeicons/core-free-icons/Folder01Icon';
import SourceCodeSquareIcon from '@hugeicons/core-free-icons/SourceCodeSquareIcon';
import SlidersHorizontalIcon from '@hugeicons/core-free-icons/SlidersHorizontalIcon';
import GlobalIcon from '@hugeicons/core-free-icons/GlobalIcon';
import Key01Icon from '@hugeicons/core-free-icons/Key01Icon';
import HammerIcon from '@hugeicons/core-free-icons/HammerIcon';
import SidebarLeftIcon from '@hugeicons/core-free-icons/SidebarLeftIcon';
import SidebarRightIcon from '@hugeicons/core-free-icons/SidebarRightIcon';
import { EnvironmentDropdown } from '../ui/EnvironmentDropdown';
import { useStudioStore } from '../../store/studioStore';

interface StatusBarProps {
  leftPanelOpen?: boolean;
  rightPanelOpen?: boolean;
  toggleLeftPanel?: () => void;
  toggleRightPanel?: () => void;
  onOpenSettings?: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  leftPanelOpen = true,
  rightPanelOpen = true,
  toggleLeftPanel,
  toggleRightPanel,
  onOpenSettings,
}) => {
  const openConfigSection = useStudioStore((s) => s.openConfigSection);
  return (
    <footer className="h-7 bg-panel px-2.5 flex items-center justify-between text-[11px] text-text-secondary select-none font-mono shrink-0">
      {/* Left: Collapse Left Bar + Settings + LAPI + Quick Toggles */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={toggleLeftPanel}
          title="Toggle left sidebar (Ctrl+\)"
          className={`p-1 rounded hover:bg-element transition cursor-pointer flex items-center justify-center ${
            leftPanelOpen ? 'text-text-primary' : 'text-text-secondary/50 hover:text-text-primary'
          }`}
        >
          <HugeiconsIcon icon={SidebarLeftIcon} size={13} />
        </button>

        <button
          onClick={onOpenSettings}
          title="Studio Settings"
          className="p-1 rounded hover:bg-element text-text-secondary hover:text-text-primary transition cursor-pointer flex items-center justify-center"
        >
          <HugeiconsIcon icon={Settings01Icon} size={12} />
        </button>

        <div className="h-3 w-[1px] bg-border/60 mx-0.5" />

        <EnvironmentDropdown dropUp size="sm" />

        <div className="h-3 w-[1px] bg-border/60 mx-0.5" />

        <button className="flex items-center gap-1.5 hover:text-text-primary text-text-secondary transition px-1.5 py-0.5 rounded hover:bg-element cursor-pointer">
          <HugeiconsIcon icon={Folder01Icon} size={11} />
          <span>Open Folder</span>
        </button>

        <button className="flex items-center gap-1.5 hover:text-text-primary text-text-secondary transition px-1.5 py-0.5 rounded hover:bg-element cursor-pointer">
          <HugeiconsIcon icon={SourceCodeSquareIcon} size={11} />
          <span>Terminal</span>
        </button>

        <button className="flex items-center gap-1.5 hover:text-text-primary text-text-secondary transition px-1.5 py-0.5 rounded hover:bg-element cursor-pointer">
          <HugeiconsIcon icon={SlidersHorizontalIcon} size={11} />
          <span>Console</span>
        </button>
      </div>

      {/* Right: Globals, Vault, Tools & Collapse Right Bar */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => openConfigSection('env')}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-element text-text-secondary hover:text-text-primary transition cursor-pointer"
        >
          <HugeiconsIcon icon={GlobalIcon} size={11} />
          <span>Globals</span>
        </button>

        <button
          onClick={() => openConfigSection('env')}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-element text-text-secondary hover:text-text-primary transition cursor-pointer"
        >
          <HugeiconsIcon icon={Key01Icon} size={11} />
          <span>Vault</span>
        </button>

        <button
          onClick={() => openConfigSection('mcp')}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-element text-text-secondary hover:text-text-primary transition cursor-pointer"
        >
          <HugeiconsIcon icon={HammerIcon} size={11} />
          <span>Tools</span>
        </button>

        <div className="h-3 w-[1px] bg-border/60 mx-0.5" />

        <button
          onClick={toggleRightPanel}
          title="Toggle right sidebar"
          className={`p-1 rounded hover:bg-element transition cursor-pointer flex items-center justify-center ${
            rightPanelOpen ? 'text-text-primary' : 'text-text-secondary/50 hover:text-text-primary'
          }`}
        >
          <HugeiconsIcon icon={SidebarRightIcon} size={13} />
        </button>
      </div>
    </footer>
  );
};

import React, { useEffect } from 'react';
import { Command } from 'cmdk';
import { toast } from 'sonner';
import { useStudioStore } from '../../store/studioStore';
import { createClassAgent } from '../collection/presetCollections';
import { AgentAvatar } from './AgentAvatar';
import { HugeiconsIcon } from '@hugeicons/react';
import Search01Icon from '@hugeicons/core-free-icons/Search01Icon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import FloppyDiskIcon from '@hugeicons/core-free-icons/FloppyDiskIcon';
import Settings01Icon from '@hugeicons/core-free-icons/Settings01Icon';
import SidebarLeftIcon from '@hugeicons/core-free-icons/SidebarLeftIcon';
import SidebarRightIcon from '@hugeicons/core-free-icons/SidebarRightIcon';
import ServerStack01Icon from '@hugeicons/core-free-icons/ServerStack01Icon';
import HistoryIcon from '@hugeicons/core-free-icons/HistoryIcon';
import ApiIcon from '@hugeicons/core-free-icons/ApiIcon';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenSettings?: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onOpenChange,
  onOpenSettings,
}) => {
  const {
    agents,
    openTab,
    openProtocolTab,
    openOrFocusAgentView,
    saveActiveAgent,
    hydrateAgentManifest,
    toggleLeftPanel,
    toggleRightPanel,
    setRuntimeStatus,
    clearRunHistory,
  } = useStudioStore();

  useEffect(() => {
    const onExternalOpen = () => onOpenChange(true);
    window.addEventListener('liate:open-command-palette', onExternalOpen);
    return () => window.removeEventListener('liate:open-command-palette', onExternalOpen);
  }, [onOpenChange]);

  const close = () => onOpenChange(false);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[14vh] px-4 bg-black/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <Command
        label="Liate Command Palette"
        className="w-full max-w-lg rounded-xl bg-[#2a2a2a] text-text-primary overflow-hidden"
        onKeyDown={(e) => {
          if (e.key === 'Escape') close();
        }}
      >
        {/* Search Input */}
        <div className="flex items-center gap-2 px-3.5 h-11 border-b border-[#353535]">
          <HugeiconsIcon icon={Search01Icon} size={15} className="text-text-secondary shrink-0" />
          <Command.Input
            autoFocus
            placeholder="Search agents, workbenches, environments, or actions..."
            className="w-full bg-transparent text-[13px] text-text-primary placeholder:text-text-secondary/60 focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-[#363636] text-[9.5px] font-mono text-text-secondary shrink-0">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <Command.List className="max-h-80 overflow-y-auto p-1.5 space-y-1">
          <Command.Empty className="py-8 text-center text-[12px] text-text-secondary">
            No matching commands or agents.
          </Command.Empty>

          <Command.Group
            heading="Actions"
            className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-text-secondary"
          >
            <Command.Item
              onSelect={() => {
                openProtocolTab('agents-api');
                close();
              }}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <HugeiconsIcon icon={ApiIcon} size={14} className="text-text-secondary shrink-0" />
              <span>Open Agents API Runner</span>
            </Command.Item>
            <Command.Item
              onSelect={() => {
                openTab(createClassAgent(`Agent_${Date.now().toString().slice(-4)}`));
                close();
              }}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={14} className="text-text-secondary shrink-0" />
              <span>New Agent</span>
            </Command.Item>
            <Command.Item
              onSelect={() => {
                openProtocolTab('flow');
                close();
              }}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={14} className="text-text-secondary shrink-0" />
              <span>New Flow Canvas</span>
            </Command.Item>
            <Command.Item
              onSelect={() => {
                openProtocolTab('doc');
                close();
              }}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={14} className="text-text-secondary shrink-0" />
              <span>New Document</span>
            </Command.Item>
            <Command.Item
              onSelect={() => {
                openProtocolTab('dataset');
                close();
              }}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={14} className="text-text-secondary shrink-0" />
              <span>New Eval Dataset</span>
            </Command.Item>
            <Command.Item
              onSelect={() => {
                openProtocolTab('diff');
                close();
              }}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={14} className="text-text-secondary shrink-0" />
              <span>Compare liate.json Diff</span>
            </Command.Item>
            <Command.Item
              onSelect={() => {
                void saveActiveAgent();
                close();
              }}
              className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <span className="flex items-center gap-2.5">
                <HugeiconsIcon icon={FloppyDiskIcon} size={14} className="text-text-secondary shrink-0" />
                <span>Save Active Agent</span>
              </span>
              <kbd className="text-[9.5px] font-mono text-text-secondary">Ctrl+S</kbd>
            </Command.Item>
            <Command.Item
              onSelect={() => {
                toggleLeftPanel();
                close();
              }}
              className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <span className="flex items-center gap-2.5">
                <HugeiconsIcon icon={SidebarLeftIcon} size={14} className="text-text-secondary shrink-0" />
                <span>Toggle Left Sidebar</span>
              </span>
              <kbd className="text-[9.5px] font-mono text-text-secondary">Ctrl+\</kbd>
            </Command.Item>
            <Command.Item
              onSelect={() => {
                toggleRightPanel();
                close();
              }}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <HugeiconsIcon icon={SidebarRightIcon} size={14} className="text-text-secondary shrink-0" />
              <span>Toggle Right Sidebar</span>
            </Command.Item>
            <Command.Item
              onSelect={() => {
                clearRunHistory();
                toast.success('History cleared');
                close();
              }}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <HugeiconsIcon icon={HistoryIcon} size={14} className="text-text-secondary shrink-0" />
              <span>Clear Request History</span>
            </Command.Item>
            {onOpenSettings && (
              <Command.Item
                onSelect={() => {
                  onOpenSettings();
                  close();
                }}
                className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
              >
                <HugeiconsIcon icon={Settings01Icon} size={14} className="text-text-secondary shrink-0" />
                <span>Open Studio Settings</span>
              </Command.Item>
            )}
          </Command.Group>

          <Command.Group
            heading="Environments"
            className="mt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-text-secondary"
          >
            <Command.Item
              onSelect={() => {
                setRuntimeStatus({ runtimeUrl: 'http://127.0.0.1:7071', checking: true });
                toast.success('Switched to Local liate.cpp (:7071)');
                close();
              }}
              className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <span className="flex items-center gap-2.5">
                <HugeiconsIcon icon={ServerStack01Icon} size={14} className="text-text-secondary shrink-0" />
                <span>Local liate.cpp</span>
              </span>
              <span className="font-mono text-[10px] text-text-secondary">127.0.0.1:7071</span>
            </Command.Item>
            <Command.Item
              onSelect={() => {
                setRuntimeStatus({ runtimeUrl: 'https://agent.openliate.tech', checking: true });
                toast.success('Switched to Neon Functions');
                close();
              }}
              className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
            >
              <span className="flex items-center gap-2.5">
                <HugeiconsIcon icon={ServerStack01Icon} size={14} className="text-text-secondary shrink-0" />
                <span>Neon Functions</span>
              </span>
              <span className="font-mono text-[10px] text-text-secondary">agent.openliate.tech</span>
            </Command.Item>
          </Command.Group>

          <Command.Group
            heading={`Agents (${agents.length})`}
            className="mt-1 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-text-secondary"
          >
            {agents.map((agent) => {
              const seed = agent.sourceSlug || agent.id || agent.name;
              const slug =
                agent.sourceSlug ||
                (agent.id.startsWith('runtime-') ? agent.id.slice('runtime-'.length) : '');
              return (
                <React.Fragment key={agent.id}>
                  <Command.Item
                    value={`${agent.name} page ${agent.endpoint}`}
                    onSelect={() => {
                      openOrFocusAgentView(agent.id, 'lapi');
                      if (slug) void hydrateAgentManifest(agent.id, slug);
                      close();
                    }}
                    className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <AgentAvatar seed={seed} size={16} rounded="md" className="shrink-0" />
                      <span className="truncate">{agent.name}</span>
                    </span>
                    <span className="font-mono text-[10px] text-text-secondary shrink-0">Page</span>
                  </Command.Item>
                  <Command.Item
                    value={`${agent.name} liate.json spec code`}
                    onSelect={() => {
                      openOrFocusAgentView(agent.id, 'agent-spec');
                      if (slug) void hydrateAgentManifest(agent.id, slug);
                      close();
                    }}
                    className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-md text-[12px] cursor-pointer data-[selected=true]:bg-[#363636] data-[selected=true]:text-white text-[#d4d4d4]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <AgentAvatar seed={seed} size={16} rounded="md" className="shrink-0" />
                      <span className="truncate">{agent.name}</span>
                    </span>
                    <span className="font-mono text-[10px] text-text-secondary shrink-0">
                      liate.json
                    </span>
                  </Command.Item>
                </React.Fragment>
              );
            })}
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
};

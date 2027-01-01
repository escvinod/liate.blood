import React, { useState } from 'react';
import { useStudioStore, type BlockTab } from '../../store/studioStore';
import { HugeiconsIcon } from '@hugeicons/react';
import Message01Icon from '@hugeicons/core-free-icons/Message01Icon';
import AiBrain01Icon from '@hugeicons/core-free-icons/AiBrain01Icon';
import Plug01Icon from '@hugeicons/core-free-icons/Plug01Icon';
import BotIcon from '@hugeicons/core-free-icons/BotIcon';
import ToolsIcon from '@hugeicons/core-free-icons/ToolsIcon';
import Key01Icon from '@hugeicons/core-free-icons/Key01Icon';

// Engine layers (saved to L, I, A, T, E in liate.json under the hood)
import { LlmLayer } from './layers/LlmLayer';
import { IntegrationLayer } from './layers/IntegrationLayer';
import { AgentLayer } from './layers/AgentLayer';
import { ToolsLayer } from './layers/ToolsLayer';
import { EnvLayer } from './layers/EnvLayer';

// Request payload sub-editors
import { PayloadEditor } from './request/PayloadEditor';
import { HeadersEditor } from './request/HeadersEditor';
import { AuthEditor } from './request/AuthEditor';
import { ParamsEditor } from './request/ParamsEditor';

type MainTab = 'payload' | 'llm' | 'integration' | 'agent' | 'tools' | 'env';
type MessageSubTab = 'body' | 'headers' | 'auth' | 'params';

const MAIN_TABS: Array<{ id: MainTab; label: string; icon: typeof Message01Icon }> = [
  { id: 'payload', label: 'Message', icon: Message01Icon },
  { id: 'llm', label: 'Model', icon: AiBrain01Icon },
  { id: 'integration', label: 'Integrations', icon: Plug01Icon },
  { id: 'agent', label: 'Agent', icon: BotIcon },
  { id: 'tools', label: 'Tools', icon: ToolsIcon },
  { id: 'env', label: 'Environment', icon: Key01Icon },
];

export const BlockEditor: React.FC = () => {
  const {
    tabs,
    activeTabId,
    activeBlockTab,
    setActiveBlockTab,
    updateActiveAgent,
    updateActiveAgentPayload,
    leftPanelOpen,
    rightPanelOpen,
  } = useStudioStore();

  const [subTab, setSubTab] = useState<MessageSubTab>('body');

  const activeTab = tabs.find((t) => t.id === activeTabId);
  if (!activeTab) return null;
  const { agent } = activeTab;

  const isWideSplit = !leftPanelOpen || !rightPanelOpen;

  // Normalize legacy tab IDs cleanly
  const currentMain: MainTab =
    activeBlockTab === 'llm' || activeBlockTab === 'model'
      ? 'llm'
      : activeBlockTab === 'integration' || activeBlockTab === 'identity'
      ? 'integration'
      : activeBlockTab === 'agent'
      ? 'agent'
      : activeBlockTab === 'tools'
      ? 'tools'
      : activeBlockTab === 'env' || activeBlockTab === 'execution'
      ? 'env'
      : 'payload';

  const renderMessagePane = () => (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <div className="flex items-center gap-1 pb-2 shrink-0 select-none">
        {(
          [
            { id: 'body', label: 'Body' },
            { id: 'headers', label: `Headers (${Object.keys(agent.headers || {}).length})` },
            { id: 'auth', label: `Auth` },
            { id: 'params', label: `Params (${agent.params?.length || 0})` },
          ] as Array<{ id: MessageSubTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSubTab(item.id)}
            className={`h-6 px-2 rounded text-[10.5px] font-medium transition cursor-pointer focus:outline-none ${
              subTab === item.id
                ? 'bg-[#2a2a2a] text-text-primary'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
        {subTab === 'body' && (
          <PayloadEditor payload={agent.payload} onChange={updateActiveAgentPayload} />
        )}
        {subTab === 'headers' && (
          <HeadersEditor agent={agent} updateActiveAgent={updateActiveAgent} />
        )}
        {subTab === 'auth' && (
          <AuthEditor agent={agent} updateActiveAgent={updateActiveAgent} />
        )}
        {subTab === 'params' && (
          <ParamsEditor agent={agent} updateActiveAgent={updateActiveAgent} />
        )}
      </div>
    </div>
  );

  const renderConfigPane = (tab: MainTab) => {
    switch (tab) {
      case 'llm':
        return <LlmLayer agent={agent} updateActiveAgent={updateActiveAgent} />;
      case 'integration':
        return <IntegrationLayer agent={agent} updateActiveAgent={updateActiveAgent} />;
      case 'agent':
        return <AgentLayer agent={agent} updateActiveAgent={updateActiveAgent} />;
      case 'tools':
        return <ToolsLayer agent={agent} updateActiveAgent={updateActiveAgent} />;
      case 'env':
        return <EnvLayer agent={agent} updateActiveAgent={updateActiveAgent} />;
      default:
        return renderMessagePane();
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-ovl">
      {/* SINGLE Clean Horizontal Tab Strip (Zero LIATE jargon, zero double-stacking) */}
      <div className="h-8 px-2.5 border-b border-border flex items-center gap-0.5 overflow-x-auto no-scrollbar shrink-0 select-none">
        {MAIN_TABS.map((tab) => {
          const isActive = currentMain === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveBlockTab(tab.id as BlockTab)}
              className={`h-6 px-2.5 rounded-md flex items-center gap-1.5 text-[11.5px] font-medium whitespace-nowrap transition cursor-pointer shrink-0 focus:outline-none ${
                isActive
                  ? 'bg-[#2c2c2c] text-text-primary'
                  : 'text-text-secondary hover:text-text-primary hover:bg-[#232323]'
              }`}
            >
              <HugeiconsIcon
                icon={tab.icon}
                size={12}
                className={isActive ? 'text-text-primary' : 'text-text-secondary/80'}
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content Area: Split View when wide, single clean pane when compact */}
      {isWideSplit && currentMain !== 'payload' ? (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <div className="flex-1 min-w-0 border-r border-border/70 overflow-y-auto p-3 text-xs">
            {renderConfigPane(currentMain)}
          </div>
          <div className="flex-1 min-w-0 overflow-hidden p-3 flex flex-col text-xs">
            {renderMessagePane()}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col text-xs">
          {renderConfigPane(currentMain)}
        </div>
      )}
    </div>
  );
};

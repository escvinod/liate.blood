import React, { useState } from 'react';
import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  useDismiss,
  useFloating,
  useInteractions,
} from '@floating-ui/react';
import { useStudioStore, type AgentSpec, type ConfigSection, type RightTab } from '../../store/studioStore';
import { AskLiatePanel } from './AskLiatePanel';
import { VariablesPanel } from './VariablesPanel';
import { CodeSnippetPanel } from './CodeSnippetPanel';
import { SkillsConfigPanel } from './SkillsConfigPanel';
import { McpConfigPanel } from './McpConfigPanel';
import { ModelsConfigPanel } from './ModelsConfigPanel';
import { ThemeSelect } from '../ui/ThemeSelect';
import { HugeiconsIcon } from '@hugeicons/react';
import SparklesIcon from '@hugeicons/core-free-icons/SparklesIcon';
import SlidersHorizontalIcon from '@hugeicons/core-free-icons/SlidersHorizontalIcon';
import SourceCodeIcon from '@hugeicons/core-free-icons/SourceCodeIcon';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';
import CpuIcon from '@hugeicons/core-free-icons/CpuIcon';
import Database01Icon from '@hugeicons/core-free-icons/Database01Icon';
import PuzzleIcon from '@hugeicons/core-free-icons/PuzzleIcon';
import McpServerIcon from '@hugeicons/core-free-icons/McpServerIcon';
import Key01Icon from '@hugeicons/core-free-icons/Key01Icon';
import FileBracesIcon from '@hugeicons/core-free-icons/FileBracesIcon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';

const CONFIG_OPTIONS: Array<{
  id: ConfigSection;
  label: string;
  desc: string;
  icon: typeof CpuIcon;
}> = [
  { id: 'models', label: 'AI Models', desc: 'Provider, model & system prompt', icon: CpuIcon },
  { id: 'memory', label: 'Memory', desc: 'Store, knowledge docs & context', icon: Database01Icon },
  { id: 'skills', label: 'Skills', desc: 'Local SKILL.md & skills.sh', icon: PuzzleIcon },
  { id: 'mcp', label: 'MCP', desc: 'MCP servers & live tool probe', icon: McpServerIcon },
  { id: 'env', label: 'Environment', desc: 'Limits, approvals & API key vars', icon: Key01Icon },
];

const TOP_TABS: Array<{ id: RightTab; label?: string; title: string; icon: typeof SparklesIcon }> = [
  { id: 'ai', label: 'AI', title: 'Ask liate (AI copilot)', icon: SparklesIcon },
  { id: 'config', title: 'Agent Config (AI Models, Memory, Skills, MCP, Environment)', icon: SlidersHorizontalIcon },
  { id: 'code', title: 'Code snippet (cURL / TS / Python)', icon: SourceCodeIcon },
];

interface RightSidebarProps {}

export const RightSidebar: React.FC<RightSidebarProps> = () => {
  const {
    agents,
    tabs,
    activeTabId,
    activeRightTab,
    setActiveRightTab,
    activeConfigSection: configSection,
    setActiveConfigSection: setConfigSection,
    openConfigSection,
    updateAgentById,
    openOrFocusAgentView,
    toggleRightPanel,
  } = useStudioStore();

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const agent: AgentSpec | undefined =
    activeTab?.agent || agents.find((a) => !a.id.startsWith('runtime-')) || agents[0];
  const agentId = activeTab?.sourceAgentId || activeTab?.agent.id || agent?.id || '';

  const [configMenuOpen, setConfigMenuOpen] = useState(false);
  const [headerSlot, setHeaderSlot] = useState<HTMLDivElement | null>(null);

  const configMenu = useFloating({
    open: configMenuOpen,
    onOpenChange: setConfigMenuOpen,
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip(), shift({ padding: 8 })],
  });
  const dismiss = useDismiss(configMenu.context);
  const menuInteractions = useInteractions([dismiss]);

  const currentTab: RightTab = TOP_TABS.some((t) => t.id === activeRightTab) ? activeRightTab : 'ai';
  const currentConfigMeta =
    CONFIG_OPTIONS.find((o) => o.id === configSection) || CONFIG_OPTIONS[0];

  const patch = (fn: (prev: AgentSpec) => AgentSpec) => {
    if (!agentId) return;
    updateAgentById(agentId, fn);
  };

  const attachedSkills = agent?.identityConfig?.skills || [];
  const attachedMcp = agent?.toolsConfig?.mcpServers || [];
  const knowledgeText = (agent?.integrationConfig?.knowledge || []).join('\n');

  return (
    <aside className="w-full bg-ovl flex flex-col h-full text-[11.5px] min-h-0 select-none">
      {/* Postman-style centered 4-icon header (aligned h-8 with BreadcrumbBar) */}
      <div className="h-8 px-2 border-b border-border/60 flex items-center justify-between gap-2 shrink-0">
        <div className="w-6 shrink-0" />

        <div className="flex items-center gap-0.5">
          {TOP_TABS.map((t) => {
            const active = t.id === currentTab;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveRightTab(t.id)}
                title={t.title}
                aria-label={t.title}
                className={`h-5.5 rounded flex items-center justify-center gap-1 transition cursor-pointer outline-none focus:outline-none ${
                  t.label ? 'px-2 text-[11px] font-medium' : 'w-6'
                } ${
                  active
                    ? 'bg-element-hover text-text-primary'
                    : 'text-text-secondary hover:text-text-primary hover:bg-element'
                }`}
              >
                <HugeiconsIcon icon={t.icon} size={13} className="shrink-0" />
                {t.label && <span>{t.label}</span>}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-0.5 w-6 shrink-0">
          <button
            type="button"
            onClick={toggleRightPanel}
            title="Close panel"
            aria-label="Close panel"
            className="w-5 h-5 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-element transition cursor-pointer outline-none focus:outline-none"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={11} />
          </button>
        </div>
      </div>

      {/* Active View */}
      {currentTab === 'ai' && (
        <AskLiatePanel
          agent={agent}
          onOpenConfig={() => openConfigSection('models')}
        />
      )}

      {currentTab === 'code' && <CodeSnippetPanel agent={agent} />}

      {currentTab === 'config' && (
        <>
          {/* Agent Config Dropdown Bar — exact h-8 pixel-aligned with left sub-tab hairline */}
          <div className="h-8 px-3 border-b border-border/60 flex items-center justify-between gap-2 shrink-0 overflow-hidden whitespace-nowrap">
            <button
              ref={configMenu.refs.setReference}
              type="button"
              {...menuInteractions.getReferenceProps({
                onClick: () => setConfigMenuOpen((v) => !v),
              })}
              className="h-5.5 px-2 -ml-1 rounded flex items-center gap-1.5 min-w-0 whitespace-nowrap text-[11px] font-medium bg-element hover:bg-element-hover text-text-primary transition cursor-pointer outline-none focus:outline-none"
            >
              <HugeiconsIcon icon={currentConfigMeta.icon} size={12} className="text-text-secondary shrink-0" />
              <span className="truncate">
                Agent Config <span className="text-text-secondary/60">·</span> {currentConfigMeta.label}
              </span>
              <HugeiconsIcon
                icon={ArrowDown01Icon}
                size={10}
                className={`text-text-secondary shrink-0 transition-transform ${configMenuOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <div ref={setHeaderSlot} className="flex items-center gap-2 whitespace-nowrap shrink-0" />
          </div>

          {configMenuOpen && (
            <FloatingPortal>
              <div
                ref={configMenu.refs.setFloating}
                style={configMenu.floatingStyles}
                {...menuInteractions.getFloatingProps()}
                className="w-60 bg-panel border border-border rounded-lg p-1 z-[90] shadow-xl flex flex-col gap-0.5 select-none"
              >
                {CONFIG_OPTIONS.map((opt) => {
                  const selected = opt.id === configSection;
                  const badge =
                    opt.id === 'skills' && attachedSkills.length > 0
                      ? attachedSkills.length
                      : opt.id === 'mcp' && attachedMcp.length > 0
                      ? attachedMcp.length
                      : undefined;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setConfigSection(opt.id);
                        setConfigMenuOpen(false);
                      }}
                      className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-2 text-left transition cursor-pointer outline-none focus:outline-none ${
                        selected
                          ? 'bg-element-hover text-text-primary'
                          : 'text-text-secondary hover:bg-element hover:text-text-primary'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <HugeiconsIcon icon={opt.icon} size={13} className="shrink-0" />
                        <span className="min-w-0">
                          <span className="block text-[11.5px] font-medium leading-tight">
                            {opt.label}
                          </span>
                          <span className="block text-[10px] text-text-secondary leading-tight truncate">
                            {opt.desc}
                          </span>
                        </span>
                      </span>
                      {badge !== undefined && (
                        <span className="text-[9.5px] font-mono px-1.5 py-px rounded bg-ovl text-text-secondary shrink-0">
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </FloatingPortal>
          )}

          <div
            className={`flex-1 min-h-0 ${
              configSection === 'skills' || configSection === 'mcp'
                ? 'flex flex-col overflow-hidden'
                : 'overflow-y-auto'
            }`}
          >
            {!agent ? (
              <div className="py-12 text-center text-[11.5px] text-text-secondary">
                Select or create an agent to configure it.
              </div>
            ) : configSection === 'models' ? (
              <ModelsConfigPanel agent={agent} onPatchAgent={patch} headerSlot={headerSlot} />
            ) : configSection === 'memory' ? (
              <div className="p-3.5 space-y-3.5">
                <div className="space-y-1">
                  <label className="text-[10.5px] font-medium text-text-secondary">
                    Memory store
                  </label>
                  <ThemeSelect
                    value={agent.integrationConfig?.memory || 'none'}
                    onChange={(val) =>
                      patch((ag) => ({
                        ...ag,
                        integrationConfig: {
                          ...(ag.integrationConfig || { memory: '' }),
                          memory: val === 'none' ? '' : val,
                        },
                      }))
                    }
                    options={[
                      { value: 'none', label: 'None (stateless)' },
                      { value: 'session', label: 'Session (in-memory)' },
                      { value: 'sqlite', label: 'SQLite (local persistent)' },
                      { value: 'postgres', label: 'Postgres (Neon / cloud)' },
                    ]}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-medium text-text-secondary">
                    Knowledge docs (one path or URL per line)
                  </label>
                  <textarea
                    rows={4}
                    value={knowledgeText}
                    onChange={(e) => {
                      const list = e.target.value
                        .split('\n')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      patch((ag) => ({
                        ...ag,
                        integrationConfig: {
                          ...(ag.integrationConfig || { memory: '' }),
                          knowledge: list,
                        },
                      }));
                    }}
                    placeholder={'./docs/sop.md\n./knowledge/faq.md'}
                    className="w-full p-2.5 rounded-md bg-element text-[11px] font-mono text-text-primary placeholder:text-text-secondary/55 focus:outline-none resize-y select-text"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-medium text-text-secondary">
                    Context notes
                  </label>
                  <textarea
                    rows={6}
                    value={agent.integrationConfig?.context || ''}
                    onChange={(e) =>
                      patch((ag) => ({
                        ...ag,
                        integrationConfig: {
                          ...(ag.integrationConfig || { memory: '' }),
                          context: e.target.value,
                        },
                      }))
                    }
                    placeholder="Background context injected into every run..."
                    className="w-full p-2.5 rounded-md bg-element text-[11.5px] leading-relaxed text-text-primary placeholder:text-text-secondary/55 focus:outline-none resize-y select-text"
                  />
                </div>
              </div>
            ) : configSection === 'skills' ? (
              <SkillsConfigPanel agent={agent} onPatchAgent={patch} headerSlot={headerSlot} />
            ) : configSection === 'mcp' ? (
              <McpConfigPanel agent={agent} onPatchAgent={patch} headerSlot={headerSlot} />
            ) : (
              <div className="p-3.5 space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-medium text-text-secondary">
                      Max turns
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={agent.executionConfig?.maxTurns ?? 5}
                      onChange={(e) =>
                        patch((ag) => ({
                          ...ag,
                          executionConfig: {
                            ...ag.executionConfig,
                            maxTurns: Math.max(1, Number(e.target.value) || 5),
                          },
                        }))
                      }
                      className="w-full h-7 px-2.5 rounded-md bg-element text-[11px] font-mono text-text-primary focus:outline-none select-text"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-medium text-text-secondary">
                      Timeout (s)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={900}
                      value={agent.executionConfig?.timeoutSeconds ?? 30}
                      onChange={(e) =>
                        patch((ag) => ({
                          ...ag,
                          executionConfig: {
                            ...ag.executionConfig,
                            timeoutSeconds: Math.max(5, Number(e.target.value) || 30),
                          },
                        }))
                      }
                      className="w-full h-7 px-2.5 rounded-md bg-element text-[11px] font-mono text-text-primary focus:outline-none select-text"
                    />
                  </div>
                </div>

                <div
                  onClick={() =>
                    patch((ag) => ({
                      ...ag,
                      executionConfig: {
                        ...ag.executionConfig,
                        hitlApproval: !ag.executionConfig?.hitlApproval,
                      },
                    }))
                  }
                  className="py-2 border-y border-border/50 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="text-[11.5px] font-medium text-text-primary">
                      Require approval (HITL)
                    </div>
                    <div className="text-[10px] text-text-secondary">
                      Pause before running sensitive tool calls
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(agent.executionConfig?.hitlApproval)}
                    className={`w-6.5 h-3.5 rounded-full p-0.5 flex items-center transition shrink-0 cursor-pointer ${
                      agent.executionConfig?.hitlApproval
                        ? 'bg-btn-primary justify-end'
                        : 'bg-element-hover justify-start'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full transition ${
                        agent.executionConfig?.hitlApproval
                          ? 'bg-btn-primary-text'
                          : 'bg-text-secondary'
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="text-[10.5px] font-medium text-text-secondary">
                    API keys &amp; variables
                  </div>
                  <VariablesPanel agent={agent} onPatchAgent={patch} />
                </div>
              </div>
            )}
          </div>

          {agent && (
            <div className="h-8 px-3 border-t border-border/60 flex items-center justify-between gap-2 shrink-0 text-[10.5px] text-text-secondary">
              <span className="truncate">{agent.name} · synced to liate.json</span>
              <button
                type="button"
                onClick={() => openOrFocusAgentView(agentId, 'agent-spec')}
                className="flex items-center gap-1 hover:text-text-primary transition cursor-pointer shrink-0"
              >
                <HugeiconsIcon icon={FileBracesIcon} size={11} />
                <span>liate.json</span>
              </button>
            </div>
          )}
        </>
      )}
    </aside>
  );
};

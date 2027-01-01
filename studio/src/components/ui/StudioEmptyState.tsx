import React, { useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
} from '@dnd-kit/sortable';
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
import { toast } from 'sonner';
import { useStudioStore, type AgentSpec } from '../../store/studioStore';
import { useWorkspaceRegistry, type SidebarPanelId } from '../../store/workspaceRegistry';
import { verbColorClass } from '../../lib/agentVerbs';
import { createClassAgent } from '../collection/presetCollections';
import { AgentAvatar } from './AgentAvatar';
import { HugeiconsIcon } from '@hugeicons/react';
import File01Icon from '@hugeicons/core-free-icons/File01Icon';
import Clock01Icon from '@hugeicons/core-free-icons/Clock01Icon';
import Settings01Icon from '@hugeicons/core-free-icons/Settings01Icon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import BotIcon from '@hugeicons/core-free-icons/BotIcon';
import UserGroupIcon from '@hugeicons/core-free-icons/UserGroupIcon';
import CloudIcon from '@hugeicons/core-free-icons/CloudIcon';
import GitBranchIcon from '@hugeicons/core-free-icons/GitBranchIcon';
import McpServerIcon from '@hugeicons/core-free-icons/McpServerIcon';
import Database01Icon from '@hugeicons/core-free-icons/Database01Icon';
import ServerStack01Icon from '@hugeicons/core-free-icons/ServerStack01Icon';
import Globe02Icon from '@hugeicons/core-free-icons/Globe02Icon';
import UserCircleIcon from '@hugeicons/core-free-icons/UserCircleIcon';
import ViewIcon from '@hugeicons/core-free-icons/ViewIcon';
import DragDropVerticalIcon from '@hugeicons/core-free-icons/DragDropVerticalIcon';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';

type OverviewSubTab = 'docs' | 'updates' | 'agents' | 'settings';

const SUMMARY_STORAGE_KEY = 'liate_workspace_summary_v1';
const README_STORAGE_KEY = 'liate_workspace_readme_v1';
const COLLECTION_ORDER_KEY = 'liate_overview_collection_order_v1';

const OVERVIEW_ORDER: OverviewSubTab[] = ['docs', 'updates', 'agents', 'settings'];

function loadStringArray<T extends string>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

const SUBTAB_META: Record<
  OverviewSubTab,
  { label: string; desc: string; icon: typeof File01Icon }
> = {
  docs: { label: 'Docs', desc: 'README & collections', icon: File01Icon },
  updates: { label: 'Updates', desc: 'Recent runs & activity', icon: Clock01Icon },
  agents: { label: 'Agents', desc: 'Connected tools & MCP', icon: BotIcon },
  settings: { label: 'Settings', desc: 'Workspace & sidebar', icon: Settings01Icon },
};

const SortableCollectionRow: React.FC<{
  agent: AgentSpec;
  shipped: boolean;
  onOpen: () => void;
}> = ({ agent, shipped, onOpen }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: agent.id,
  });
  const style: React.CSSProperties = {
    transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined,
    transition,
    zIndex: isDragging ? 20 : undefined,
    position: isDragging ? 'relative' : undefined,
    opacity: isDragging ? 0.9 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onOpen}
      className={`group w-full h-9 px-1 -mx-1 rounded flex items-center justify-between gap-2 text-left transition cursor-pointer outline-none focus:outline-none ${
        isDragging ? 'bg-element' : 'hover:bg-element/60'
      }`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <span
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          title="Drag to reorder"
          className="w-4 h-5 flex items-center justify-center rounded-sm text-text-secondary/45 group-hover:text-text-primary cursor-grab active:cursor-grabbing touch-none shrink-0 transition"
        >
          <HugeiconsIcon icon={DragDropVerticalIcon} size={12} />
        </span>
        <AgentAvatar
          seed={agent.sourceSlug || agent.id || agent.name}
          size={18}
          rounded="md"
          className="shrink-0"
        />
        <span className="text-[12.5px] text-text-primary truncate">{agent.name}</span>
        {shipped && (
          <span className="px-1.5 py-px rounded bg-element text-[9.5px] font-medium text-text-primary shrink-0">
            Shipped
          </span>
        )}
      </span>
      <span className="text-[11px] font-mono text-text-secondary truncate max-w-[200px]">
        {agent.description || agent.endpoint}
      </span>
    </div>
  );
};

const SIDEBAR_PANELS: Array<{ id: SidebarPanelId; label: string }> = [
  { id: 'collections', label: 'Collections' },
  { id: 'environments', label: 'Environments' },
  { id: 'specs', label: 'Specs' },
  { id: 'datasets', label: 'Datasets' },
  { id: 'mocks', label: 'Mock Servers' },
  { id: 'monitors', label: 'Monitors' },
  { id: 'toolsets', label: 'Toolsets' },
  { id: 'flows', label: 'Flows' },
  { id: 'documents', label: 'Documents' },
  { id: 'webhooks', label: 'Webhooks' },
];

const INTEGRATION_MARKS: Array<{ label: string; icon: typeof CloudIcon }> = [
  { label: 'GitHub', icon: GitBranchIcon },
  { label: 'Cloudflare', icon: CloudIcon },
  { label: 'Neon', icon: Database01Icon },
  { label: 'MCP', icon: McpServerIcon },
  { label: 'liate.cpp', icon: ServerStack01Icon },
  { label: 'A2A', icon: Globe02Icon },
];

export interface StudioEmptyStateProps {
  workspaceName?: string;
  ownerName?: string;
  ownerAvatarUrl?: string;
  onOpenSettings?: () => void;
}

export const StudioEmptyState: React.FC<StudioEmptyStateProps> = ({
  workspaceName = 'My Workspace',
  ownerName = 'Local Studio',
  ownerAvatarUrl,
  onOpenSettings,
}) => {
  const {
    agents,
    runHistory,
    runtimeStatus,
    setRuntimeStatus,
    openTab,
    openProtocolTab,
    openConfigSection,
  } = useStudioStore();

  const visiblePanels = useWorkspaceRegistry((s) => s.visiblePanels);
  const toggleSidebarPanel = useWorkspaceRegistry((s) => s.toggleSidebarPanel);
  const bindings = useWorkspaceRegistry((s) => s.bindings);

  const [subTab, setSubTab] = useState<OverviewSubTab>('docs');
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [collectionOrder, setCollectionOrder] = useState<string[]>(() =>
    loadStringArray<string>(COLLECTION_ORDER_KEY, [])
  );

  const viewMenu = useFloating({
    open: viewMenuOpen,
    onOpenChange: setViewMenuOpen,
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip(), shift({ padding: 8 })],
  });
  const dismissViewMenu = useDismiss(viewMenu.context);
  const viewMenuInteractions = useInteractions([dismissViewMenu]);
  const activeMeta = SUBTAB_META[subTab];
  const [workspaceType, setWorkspaceType] = useState<'Internal' | 'Public' | 'Personal'>('Internal');
  const [summary, setSummary] = useState<string>(() => {
    try {
      return localStorage.getItem(SUMMARY_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [readmeOpen, setReadmeOpen] = useState(false);
  const [readme, setReadme] = useState<string>(() => {
    try {
      return localStorage.getItem(README_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } })
  );

  const userAgents = agents.filter((a) => !a.id.startsWith('runtime-'));
  const orderedUserAgents = useMemo(() => {
    if (collectionOrder.length === 0) return userAgents;
    const rank = new Map(collectionOrder.map((id, i) => [id, i]));
    return [...userAgents].sort(
      (a, b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER)
    );
  }, [userAgents, collectionOrder]);

  const handleCollectionDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = orderedUserAgents.map((a) => a.id);
    const oldIdx = ids.indexOf(String(active.id));
    const newIdx = ids.indexOf(String(over.id));
    if (oldIdx < 0 || newIdx < 0) return;
    const next = arrayMove(ids, oldIdx, newIdx);
    setCollectionOrder(next);
    try {
      localStorage.setItem(COLLECTION_ORDER_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };
  const formattedTime = new Date().toLocaleString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const handleSummaryChange = (val: string) => {
    setSummary(val);
    try {
      localStorage.setItem(SUMMARY_STORAGE_KEY, val);
    } catch {
      // ignore storage errors
    }
  };

  const handleReadmeChange = (val: string) => {
    setReadme(val);
    try {
      localStorage.setItem(README_STORAGE_KEY, val);
    } catch {
      // ignore storage errors
    }
  };

  const presetEnvs = [
    { id: 'local', label: 'Local liate.cpp', url: 'http://127.0.0.1:7071' },
    { id: 'prod', label: 'Neon Functions', url: 'https://agent.openliate.tech' },
  ];

  const cycleWorkspaceType = () => {
    const order: Array<'Internal' | 'Public' | 'Personal'> = ['Internal', 'Public', 'Personal'];
    const next = order[(order.indexOf(workspaceType) + 1) % order.length];
    setWorkspaceType(next);
    toast.success(`Workspace type set to ${next}`);
  };

  const togglePanelVisibility = (panel: { id: SidebarPanelId; label: string }) => {
    const currentlyVisible = visiblePanels[panel.id];
    toggleSidebarPanel(panel.id);
    toast.success(`${currentlyVisible ? 'Hidden' : 'Shown'} ${panel.label} panel`);
  };

  return (
    <div className="flex-1 flex flex-col h-full w-full bg-ovl overflow-hidden select-none">
      {/* Main Content — single Notion document column (no second chrome bar) */}
      <div className="flex-1 overflow-y-auto">
        <div className="w-full max-w-3xl mx-auto px-6 py-6">
          {/* Frontier capsule view switcher + quiet workspace meta */}
          <div className="flex items-center justify-between gap-2 mb-6">
            <button
              ref={viewMenu.refs.setReference}
              type="button"
              {...viewMenuInteractions.getReferenceProps({
                onClick: () => setViewMenuOpen((v) => !v),
              })}
              className="h-6 px-2 rounded bg-element hover:bg-element-hover text-[11.5px] font-medium text-text-primary flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer outline-none focus:outline-none"
            >
              <HugeiconsIcon icon={activeMeta.icon} size={12} className="text-text-secondary shrink-0" />
              <span>Overview</span>
              <span className="text-text-secondary/60">·</span>
              <span>{activeMeta.label}</span>
              <HugeiconsIcon
                icon={ArrowDown01Icon}
                size={10}
                className={`text-text-secondary transition-transform ${viewMenuOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <div className="flex items-center gap-2 text-[11px] text-text-secondary shrink-0">
              <button
                type="button"
                onClick={() => setSubTab('agents')}
                className="h-6 px-2 rounded hover:bg-element text-[11px] text-text-secondary hover:text-text-primary flex items-center gap-1 transition cursor-pointer outline-none focus:outline-none"
              >
                <HugeiconsIcon icon={McpServerIcon} size={12} />
                <span>Connect</span>
              </button>
              <span className="flex items-center gap-1">
                <HugeiconsIcon icon={ViewIcon} size={12} />
                <span>1</span>
              </span>
              <span className="w-px h-3 bg-border" />
              <span className="flex items-center gap-1">
                <HugeiconsIcon icon={UserCircleIcon} size={12} />
                <span>1</span>
              </span>
            </div>
          </div>

          {viewMenuOpen && (
            <FloatingPortal>
              <div
                ref={viewMenu.refs.setFloating}
                style={viewMenu.floatingStyles}
                {...viewMenuInteractions.getFloatingProps()}
                className="w-56 bg-panel border border-border rounded-lg p-1 z-[90] shadow-xl flex flex-col gap-0.5 select-none"
              >
                {OVERVIEW_ORDER.map((id) => {
                  const opt = SUBTAB_META[id];
                  const selected = id === subTab;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setSubTab(id);
                        setViewMenuOpen(false);
                      }}
                      className={`w-full px-2 py-1.5 rounded-md flex items-center gap-2 text-left transition cursor-pointer outline-none focus:outline-none ${
                        selected
                          ? 'bg-element-hover text-text-primary'
                          : 'text-text-secondary hover:bg-element hover:text-text-primary'
                      }`}
                    >
                      <HugeiconsIcon icon={opt.icon} size={13} className="shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-[11.5px] font-medium text-text-primary leading-tight">
                          {opt.label}
                        </span>
                        <span className="block text-[10px] text-text-secondary leading-tight truncate">
                          {opt.desc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </FloatingPortal>
          )}
        {subTab === 'agents' ? (
          /* Centered clean hub state matching reference screenshot (cobalt blue CTA, neutral icons) */
          <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-5">
            <h2 className="text-[13px] font-semibold text-text-primary">
              Streamline workflows with the agent tools you already use
            </h2>

            <div className="flex items-center justify-center gap-4">
              {INTEGRATION_MARKS.map((item) => (
                <div
                  key={item.label}
                  title={item.label}
                  className="w-9 h-9 rounded-lg bg-[#252525] flex items-center justify-center text-[#d4d4d4]"
                >
                  <HugeiconsIcon icon={item.icon} size={18} />
                </div>
              ))}
            </div>

            <div className="space-y-2 text-[12px] leading-relaxed text-text-secondary">
              <p>
                Liate connects with your own cloud runtimes, MCP servers, and agent platforms to
                run, evaluate, and monitor agents across your stack.
              </p>
              <p>
                Discover reusable agents and skills in the hub or connect your own remote server.
              </p>
            </div>

            <button
              type="button"
              onClick={() => openConfigSection('mcp')}
              className="h-8 px-4 rounded-md bg-[#EDEDED] hover:bg-white text-[#141414] text-[12px] font-medium transition cursor-pointer outline-none focus:outline-none"
            >
              Open MCP Catalog
            </button>
          </div>
        ) : (
          <div className="w-full">
            {subTab === 'docs' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <h1 className="text-[24px] font-semibold tracking-tight text-text-primary">
                    {workspaceName}
                  </h1>
                  <div className="flex items-center gap-3 text-[11.5px] text-text-secondary">
                    <span className="flex items-center gap-1.5">
                      {ownerAvatarUrl ? (
                        <img
                          src={ownerAvatarUrl}
                          alt={ownerName}
                          className="w-4 h-4 rounded-full object-cover"
                        />
                      ) : (
                        <span className="w-4 h-4 rounded-full bg-[#303030] text-[9px] font-semibold text-text-primary flex items-center justify-center">
                          {(ownerName[0] || 'L').toUpperCase()}
                        </span>
                      )}
                      <span className="text-[#d4d4d4]">{ownerName}</span>
                    </span>
                    <span className="flex items-center gap-1 text-text-secondary/80">
                      <HugeiconsIcon icon={Clock01Icon} size={12} />
                      <span>{formattedTime}</span>
                    </span>
                  </div>

                  <input
                    type="text"
                    value={summary}
                    onChange={(e) => handleSummaryChange(e.target.value)}
                    placeholder="Add a short summary..."
                    className="w-full bg-transparent text-[13px] text-text-primary placeholder:text-text-secondary/60 focus:outline-none pt-1 select-text"
                  />
                </div>

                <div className="border-t border-border" />

                {/* Action buttons — flat inline row, zero stacked pill boxes */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setReadmeOpen((v) => !v)}
                    className="h-7 px-2.5 rounded bg-element hover:bg-element-hover text-[11.5px] font-medium text-text-primary flex items-center gap-1.5 transition cursor-pointer outline-none focus:outline-none"
                  >
                    <HugeiconsIcon icon={PlusSignIcon} size={12} className="text-text-secondary" />
                    <span>{readme || readmeOpen ? 'Workspace README' : 'Add README'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openProtocolTab('doc')}
                    className="h-7 px-2.5 rounded hover:bg-element text-[11.5px] text-text-secondary hover:text-text-primary flex items-center gap-1.5 transition cursor-pointer outline-none focus:outline-none"
                  >
                    <HugeiconsIcon icon={File01Icon} size={12} />
                    <span>New Document</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (userAgents.length > 0) openTab(userAgents[0]);
                      else openTab(createClassAgent(`Agent_${Date.now().toString().slice(-4)}`));
                    }}
                    className="h-7 px-2.5 rounded hover:bg-element text-[11.5px] text-text-secondary hover:text-text-primary flex items-center gap-1.5 transition cursor-pointer outline-none focus:outline-none"
                  >
                    <HugeiconsIcon icon={PlusSignIcon} size={12} />
                    <span>{userAgents.length > 0 ? 'Open collection' : 'New Agent'}</span>
                  </button>
                </div>

                {readmeOpen && (
                  <textarea
                    autoFocus
                    value={readme}
                    onChange={(e) => handleReadmeChange(e.target.value)}
                    rows={8}
                    placeholder="Write your workspace README, architecture notes, or agent conventions..."
                    className="w-full rounded-lg bg-[#232323] p-3.5 text-[12.5px] leading-relaxed text-text-primary placeholder:text-text-secondary/60 focus:outline-none resize-y select-text"
                  />
                )}

                {orderedUserAgents.length > 0 && (
                  <div className="pt-2 space-y-1">
                    <div className="text-[11px] font-medium text-text-secondary pb-1 border-b border-border/60">
                      Collections ({orderedUserAgents.length})
                    </div>
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleCollectionDragEnd}
                    >
                      <SortableContext items={orderedUserAgents.map((a) => a.id)}>
                        <div className="divide-y divide-border/50">
                          {orderedUserAgents.map((agent) => (
                            <SortableCollectionRow
                              key={agent.id}
                              agent={agent}
                              shipped={Boolean(bindings[agent.id]?.shipped)}
                              onOpen={() => openTab(agent)}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                  </div>
                )}
              </div>
            )}

            {subTab === 'updates' && (
              <div className="space-y-3">
                <h2 className="text-[18px] font-semibold tracking-tight text-text-primary pb-2 border-b border-border/60">
                  Recent Updates
                </h2>
                {runHistory.length === 0 ? (
                  <p className="text-[12px] text-text-secondary">
                    No recent agent runs yet. Run an agent to see live workspace activity here.
                  </p>
                ) : (
                  <div className="divide-y divide-border/50">
                    {runHistory.slice(0, 20).map((item) => {
                      const match = agents.find((a) => a.id === item.agentId);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (match) openTab(match);
                          }}
                          className="w-full h-9 px-1 -mx-1 rounded flex items-center justify-between gap-3 text-left hover:bg-element/60 transition cursor-pointer outline-none focus:outline-none"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            {match ? (
                              <AgentAvatar
                                seed={match.sourceSlug || match.id || match.name}
                                size={18}
                                rounded="md"
                                className="shrink-0"
                              />
                            ) : (
                              <span className={`w-10 text-[9.5px] font-mono font-bold shrink-0 ${verbColorClass(item.method)}`}>
                                {item.method}
                              </span>
                            )}
                            <span className="text-[12.5px] text-text-primary truncate">{item.agentName}</span>
                          </span>
                          <span className="text-[11px] font-mono text-text-secondary shrink-0">
                            {item.latencyMs}ms · {item.status === 'ok' ? 'OK' : 'ERR'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {subTab === 'settings' && (
              <div className="max-w-lg mx-auto space-y-6">
                <h2 className="text-[18px] font-semibold text-text-primary">Workspace settings</h2>

                {/* Workspace type */}
                <div className="space-y-2 pb-5 border-b border-border">
                  <div className="text-[12px] font-semibold text-text-primary">Workspace type</div>
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-start gap-2.5">
                      <HugeiconsIcon icon={UserGroupIcon} size={15} className="text-text-secondary mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[12.5px] font-medium text-text-primary">{workspaceType}</div>
                        <div className="text-[11.5px] text-text-secondary">
                          {workspaceType === 'Internal'
                            ? 'Build and test agents within your team.'
                            : workspaceType === 'Public'
                            ? 'Share collections and Agent Cards publicly.'
                            : 'Private workspace for your local experiments.'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={cycleWorkspaceType}
                      className="h-7 px-3 rounded-md bg-[#262626] hover:bg-[#323232] text-[11.5px] font-medium text-text-primary transition cursor-pointer shrink-0 outline-none focus:outline-none"
                    >
                      Change
                    </button>
                  </div>
                </div>

                {/* People in this workspace */}
                <div className="space-y-2 pb-5 border-b border-border">
                  <div className="text-[12px] font-semibold text-text-primary">People in this workspace</div>
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      {ownerAvatarUrl ? (
                        <img
                          src={ownerAvatarUrl}
                          alt={ownerName}
                          className="w-6 h-6 rounded-full object-cover"
                        />
                      ) : (
                        <span className="w-6 h-6 rounded-full bg-[#303030] text-[10px] font-semibold text-text-primary flex items-center justify-center">
                          {(ownerName[0] || 'L').toUpperCase()}
                        </span>
                      )}
                      <span className="text-[12.5px] text-text-primary">You</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toast.info('Team management opens in liate.dev/@')}
                      className="h-7 px-3 rounded-md bg-[#262626] hover:bg-[#323232] text-[11.5px] font-medium text-text-primary transition cursor-pointer shrink-0 outline-none focus:outline-none"
                    >
                      Manage People
                    </button>
                  </div>
                </div>

                {/* Sidebar panels */}
                <div className="space-y-2.5 pb-5 border-b border-border">
                  <div>
                    <div className="text-[12px] font-semibold text-text-primary">Sidebar panels</div>
                    <div className="text-[11.5px] text-text-secondary mt-0.5">
                      Customize which panels appear in the sidebar for everyone in this workspace.
                    </div>
                  </div>
                  <div className="space-y-0.5 pt-1">
                    {SIDEBAR_PANELS.map((panel) => {
                      const isVisible = visiblePanels[panel.id];
                      return (
                        <div
                          key={panel.id}
                          className="h-8 px-2 rounded-md hover:bg-[#242424] flex items-center justify-between transition"
                        >
                          <span
                            className={`text-[12px] ${
                              isVisible ? 'text-text-primary' : 'text-text-secondary/55'
                            }`}
                          >
                            {panel.label}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isVisible}
                            aria-label={`Toggle ${panel.label} panel`}
                            onClick={() => togglePanelVisibility(panel)}
                            className={`w-7.5 h-4 rounded-full p-0.5 flex items-center transition cursor-pointer outline-none focus:outline-none ${
                              isVisible ? 'bg-[#EDEDED] justify-end' : 'bg-[#383838] justify-start'
                            }`}
                          >
                            <span
                              className={`w-3 h-3 rounded-full transition ${
                                isVisible ? 'bg-[#141414]' : 'bg-[#999999]'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Engine Target */}
                <div className="space-y-2">
                  <div className="text-[12px] font-semibold text-text-primary">Default Engine Target</div>
                  <div className="rounded-lg bg-[#232323] p-1 space-y-0.5">
                    {presetEnvs.map((env) => {
                      const selected = (runtimeStatus.runtimeUrl || '').replace(/\/+$/, '') === env.url;
                      return (
                        <button
                          key={env.id}
                          type="button"
                          onClick={() => setRuntimeStatus({ runtimeUrl: env.url, checking: true })}
                          className={`w-full h-8 px-3 rounded-md flex items-center justify-between text-left transition cursor-pointer outline-none focus:outline-none ${
                            selected ? 'bg-[#323232] text-text-primary' : 'text-[#d4d4d4] hover:bg-[#2c2c2c]'
                          }`}
                        >
                          <span className="text-[12px] font-medium">{env.label}</span>
                          <span className="font-mono text-[10.5px] text-text-secondary">{env.url}</span>
                        </button>
                      );
                    })}
                  </div>
                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="h-7 px-3 rounded-md bg-[#262626] hover:bg-[#323232] text-[11.5px] font-medium text-text-primary transition cursor-pointer outline-none focus:outline-none"
                    >
                      Open full Studio settings
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
        </div>
      </div>
    </div>
  );
};

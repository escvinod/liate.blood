import React, { useState } from 'react';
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
  horizontalListSortingStrategy,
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
import { useStudioStore, type StudioTab, type TabProtocol } from '../../store/studioStore';
import { AgentAvatar } from '../ui/AgentAvatar';
import { HugeiconsIcon } from '@hugeicons/react';
import SlidersHorizontalIcon from '@hugeicons/core-free-icons/SlidersHorizontalIcon';
import SparklesIcon from '@hugeicons/core-free-icons/SparklesIcon';
import ApiIcon from '@hugeicons/core-free-icons/ApiIcon';
import LayoutGridIcon from '@hugeicons/core-free-icons/LayoutGridIcon';
import File01Icon from '@hugeicons/core-free-icons/File01Icon';
import Database01Icon from '@hugeicons/core-free-icons/Database01Icon';
import GitCompareIcon from '@hugeicons/core-free-icons/GitCompareIcon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import Home01Icon from '@hugeicons/core-free-icons/Home01Icon';
import Share08Icon from '@hugeicons/core-free-icons/Share08Icon';
import Link01Icon from '@hugeicons/core-free-icons/Link01Icon';
import StarIcon from '@hugeicons/core-free-icons/StarIcon';
import FileBracesIcon from '@hugeicons/core-free-icons/FileBracesIcon';
import MoreHorizontalIcon from '@hugeicons/core-free-icons/MoreHorizontalIcon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import FloppyDiskIcon from '@hugeicons/core-free-icons/FloppyDiskIcon';
import DragDropVerticalIcon from '@hugeicons/core-free-icons/DragDropVerticalIcon';

function getTabIcon(protocol: TabProtocol) {
  switch (protocol) {
    case 'agent-spec':
      return FileBracesIcon;
    case 'agents-api':
    case 'http':
      return ApiIcon;
    case 'flow':
      return LayoutGridIcon;
    case 'doc':
      return File01Icon;
    case 'dataset':
      return Database01Icon;
    case 'diff':
      return GitCompareIcon;
    default:
      return File01Icon;
  }
}

const STARRED_KEY = 'liate_studio_starred_ids_v1';

function loadStarred(): string[] {
  try {
    const raw = localStorage.getItem(STARRED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

interface SortableStripTabProps {
  tab: StudioTab;
  isActive: boolean;
  editing: boolean;
  draft: string;
  onSelect: () => void;
  onStartEdit: () => void;
  onDraftChange: (v: string) => void;
  onCommitRename: () => void;
  onCancelEdit: () => void;
  onClose: () => void;
}

const SortableStripTab: React.FC<SortableStripTabProps> = ({
  tab,
  isActive,
  editing,
  draft,
  onSelect,
  onStartEdit,
  onDraftChange,
  onCommitRename,
  onCancelEdit,
  onClose,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: tab.id,
  });

  const tabProto: TabProtocol = tab.protocol || 'lapi';
  const isAgentPage = tabProto === 'lapi';
  const tabSeed = tab.agent.sourceSlug || tab.sourceAgentId || tab.agent.id || tab.agent.name;
  const tabLabel =
    tabProto === 'agent-spec'
      ? `${tab.agent.name} · liate.json`
      : tabProto === 'agents-api'
      ? `${tab.agent.name} · API`
      : tab.agent.name;

  const style: React.CSSProperties = {
    transform: transform ? `translate3d(${Math.round(transform.x)}px, 0, 0)` : undefined,
    transition,
    zIndex: isDragging ? 30 : undefined,
    opacity: isDragging ? 0.85 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      onDoubleClick={() => {
        if (isActive) onStartEdit();
      }}
      title={tabLabel}
      className={`group h-5.5 pl-0.5 pr-1.5 rounded flex items-center gap-1 text-[11px] leading-none whitespace-nowrap cursor-pointer transition shrink-0 outline-none focus:outline-none ${
        isActive
          ? 'bg-element-hover text-text-primary font-medium'
          : 'text-text-secondary hover:text-text-primary hover:bg-element'
      }`}
    >
      <span
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        title="Drag to reorder"
        className="w-3.5 h-4 flex items-center justify-center rounded-sm text-text-secondary/50 group-hover:text-text-primary cursor-grab active:cursor-grabbing touch-none shrink-0 transition"
      >
        <HugeiconsIcon icon={DragDropVerticalIcon} size={10} />
      </span>

      {isAgentPage ? (
        <AgentAvatar seed={tabSeed} size={13} rounded="md" className="shrink-0" />
      ) : (
        <HugeiconsIcon
          icon={getTabIcon(tabProto)}
          size={12}
          className="shrink-0 text-text-secondary"
        />
      )}

      {isActive && editing ? (
        <input
          type="text"
          autoFocus
          value={draft}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onDraftChange(e.target.value)}
          onBlur={onCommitRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onCommitRename();
            if (e.key === 'Escape') onCancelEdit();
          }}
          className="h-4.5 px-1 rounded bg-element text-[11px] font-medium text-text-primary focus:outline-none focus:ring-1 focus:ring-border w-28"
        />
      ) : (
        <span className="truncate max-w-[140px]">{tabLabel}</span>
      )}

      {tab.isDirty && (
        <span className="w-1.5 h-1.5 rounded-full bg-text-primary/70 shrink-0" />
      )}

      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        title="Close tab"
        aria-label="Close tab"
        className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-element text-text-secondary hover:text-text-primary transition cursor-pointer shrink-0 outline-none focus:outline-none"
      >
        <HugeiconsIcon icon={Cancel01Icon} size={9} />
      </button>
    </div>
  );
};

interface BreadcrumbBarProps {
  workspaceName?: string;
}

export const BreadcrumbBar: React.FC<BreadcrumbBarProps> = () => {
  const {
    tabs,
    activeTabId,
    setActiveTabId,
    closeTab,
    reorderTabs,
    openProtocolTab,
    renameAgent,
    saveActiveAgent,
    saveNotice,
    rightPanelOpen,
    activeRightTab,
    setActiveRightTab,
    toggleRightPanel,
  } = useStudioStore();

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const activeProtocol: TabProtocol = activeTab?.protocol || 'lapi';
  const backingAgentId = activeTab?.sourceAgentId || activeTab?.agent.id || '';

  const [moreOpen, setMoreOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [starredIds, setStarredIds] = useState<string[]>(loadStarred);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      reorderTabs(String(active.id), String(over.id));
    }
  };

  const moreMenu = useFloating({
    open: moreOpen,
    onOpenChange: setMoreOpen,
    placement: 'bottom-end',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip(), shift({ padding: 8 })],
  });
  const moreDismiss = useDismiss(moreMenu.context);
  const moreInteractions = useInteractions([moreDismiss]);

  const isStarred = activeTab ? starredIds.includes(activeTab.id) : false;

  const toggleStar = () => {
    if (!activeTab) return;
    setStarredIds((prev) => {
      const next = prev.includes(activeTab.id)
        ? prev.filter((id) => id !== activeTab.id)
        : [...prev, activeTab.id];
      try {
        localStorage.setItem(STARRED_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const commitRename = () => {
    setEditing(false);
    if (!activeTab) return;
    const clean = draft.trim();
    if (clean && clean !== activeTab.agent.name) {
      renameAgent(backingAgentId || activeTab.id, clean);
    }
  };

  const copyLink = () => {
    void navigator.clipboard.writeText(window.location.href);
    toast.success('Copied link');
  };

  return (
    <header className="h-8 pl-1.5 pr-2.5 bg-ovl border-b border-border/60 flex items-center justify-between gap-2 shrink-0 overflow-hidden select-none text-[11.5px]">
      {/* Left: Single flat draggable inline tab strip (Notion-calm, @dnd-kit sortable) */}
      <div className="flex-1 flex items-center gap-1 min-w-0 overflow-hidden">
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto overflow-y-hidden no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTabId('')}
            title="Workspace Overview"
            className={`h-5.5 px-2 rounded flex items-center gap-1.5 text-[11px] leading-none whitespace-nowrap transition cursor-pointer shrink-0 outline-none focus:outline-none ${
              !activeTab
                ? 'bg-element-hover text-text-primary font-medium'
                : 'text-text-secondary hover:text-text-primary hover:bg-element'
            }`}
          >
            <HugeiconsIcon icon={Home01Icon} size={12} className="shrink-0" />
            <span className="hidden @[520px]:inline">Overview</span>
          </button>

          {tabs.length > 0 && <span className="w-px h-3 bg-border mx-0.5 shrink-0" />}

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={tabs.map((t) => t.id)} strategy={horizontalListSortingStrategy}>
              <div className="flex items-center gap-1 shrink-0">
                {tabs.map((tab) => (
                  <SortableStripTab
                    key={tab.id}
                    tab={tab}
                    isActive={tab.id === activeTabId}
                    editing={tab.id === activeTabId && editing}
                    draft={draft}
                    onSelect={() => setActiveTabId(tab.id)}
                    onStartEdit={() => {
                      setDraft(tab.agent.name);
                      setEditing(true);
                    }}
                    onDraftChange={setDraft}
                    onCommitRename={commitRename}
                    onCancelEdit={() => setEditing(false)}
                    onClose={() => closeTab(tab.id)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>

        <button
          type="button"
          onClick={() => openProtocolTab('lapi')}
          title="New Agent Page"
          aria-label="New Agent Page"
          className="w-5.5 h-5.5 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-element transition cursor-pointer shrink-0 ml-0.5 outline-none focus:outline-none"
        >
          <HugeiconsIcon icon={PlusSignIcon} size={12} />
        </button>
      </div>

      {/* Right: Ask liate AI + Agent Config + Calm utility cluster */}
      <div className="relative z-10 bg-ovl pl-1 flex items-center gap-0.5 shrink-0 whitespace-nowrap">
        <button
          type="button"
          onClick={() => {
            if (rightPanelOpen && activeRightTab === 'ai') toggleRightPanel();
            else {
              setActiveRightTab('ai');
              if (!rightPanelOpen) toggleRightPanel();
            }
          }}
          title="Ask liate (AI copilot)"
          className={`h-5.5 px-2 rounded flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition cursor-pointer outline-none focus:outline-none ${
            rightPanelOpen && activeRightTab === 'ai'
              ? 'bg-element-hover text-text-primary'
              : 'text-text-secondary hover:text-text-primary hover:bg-element'
          }`}
        >
          <HugeiconsIcon icon={SparklesIcon} size={12} className="shrink-0" />
          <span className="hidden @[620px]:inline">AI</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (rightPanelOpen && activeRightTab === 'config') toggleRightPanel();
            else {
              setActiveRightTab('config');
              if (!rightPanelOpen) toggleRightPanel();
            }
          }}
          title="Agent Config (AI Models, Memory, Skills, MCP)"
          className={`h-5.5 px-2 rounded flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition cursor-pointer outline-none focus:outline-none ${
            rightPanelOpen && activeRightTab === 'config'
              ? 'bg-element-hover text-text-primary'
              : 'text-text-secondary hover:text-text-primary hover:bg-element'
          }`}
        >
          <HugeiconsIcon icon={SlidersHorizontalIcon} size={12} className="shrink-0" />
          <span className="hidden @[760px]:inline">Agent Config</span>
        </button>

        {activeTab && activeProtocol === 'lapi' && (
          <button
            type="button"
            onClick={() => void saveActiveAgent()}
            title="Save (Ctrl+S)"
            className={`h-5.5 px-2 rounded hover:bg-element flex items-center gap-1 text-[11px] whitespace-nowrap shrink-0 transition cursor-pointer outline-none focus:outline-none ${
              saveNotice
                ? saveNotice.ok
                  ? 'text-status-success'
                  : 'text-status-error'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <HugeiconsIcon icon={FloppyDiskIcon} size={12} className="shrink-0" />
            <span className="hidden @[720px]:inline">
              {saveNotice ? (saveNotice.ok ? 'Saved' : 'Error') : activeTab.isDirty ? 'Edited' : 'Saved'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={copyLink}
          title="Share"
          className="h-5.5 px-2 rounded hover:bg-element text-[11px] font-medium text-text-secondary hover:text-text-primary flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer outline-none focus:outline-none"
        >
          <HugeiconsIcon icon={Share08Icon} size={12} className="shrink-0" />
          <span className="hidden @[680px]:inline">Share</span>
        </button>

        <button
          type="button"
          onClick={copyLink}
          title="Copy link"
          className="w-5.5 h-5.5 rounded hover:bg-element text-text-secondary hover:text-text-primary flex items-center justify-center transition cursor-pointer outline-none focus:outline-none"
        >
          <HugeiconsIcon icon={Link01Icon} size={12} />
        </button>

        {activeTab && (
          <button
            type="button"
            onClick={toggleStar}
            title={isStarred ? 'Unstar page' : 'Star page'}
            className={`w-5.5 h-5.5 rounded hover:bg-element flex items-center justify-center transition cursor-pointer outline-none focus:outline-none ${
              isStarred ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <HugeiconsIcon icon={StarIcon} size={12} />
          </button>
        )}

        <span className="w-px h-3 bg-border mx-1 shrink-0" />

        <button
          ref={moreMenu.refs.setReference}
          type="button"
          {...moreInteractions.getReferenceProps({
            onClick: () => setMoreOpen((v) => !v),
          })}
          title="Open pages & actions"
          className={`w-5.5 h-5.5 rounded flex items-center justify-center transition cursor-pointer outline-none focus:outline-none ${
            moreOpen
              ? 'bg-element-hover text-text-primary'
              : 'text-text-secondary hover:text-text-primary hover:bg-element'
          }`}
        >
          <HugeiconsIcon icon={MoreHorizontalIcon} size={12} />
        </button>
      </div>

      {moreOpen && (
        <FloatingPortal>
          <div
            ref={moreMenu.refs.setFloating}
            style={moreMenu.floatingStyles}
            {...moreInteractions.getFloatingProps()}
            className="w-60 bg-panel border border-border rounded-lg p-1.5 flex flex-col gap-0.5 z-[90] select-none outline-none focus:outline-none shadow-lg"
          >
            <div className="px-2 py-1 text-[10px] font-medium text-text-secondary">
              Open pages ({tabs.length})
            </div>
            {tabs.length === 0 ? (
              <div className="px-2 py-2 text-[11px] text-text-secondary">No open pages</div>
            ) : (
              <div className="max-h-52 overflow-y-auto space-y-0.5">
                {tabs.map((tab) => {
                  const isCurr = tab.id === activeTabId;
                  const tProto = tab.protocol || 'lapi';
                  const isTabAvatar = tProto === 'lapi' || tProto === 'agent-spec';
                  return (
                    <div
                      key={tab.id}
                      onClick={() => {
                        setActiveTabId(tab.id);
                        setMoreOpen(false);
                      }}
                      className={`group w-full h-7 px-2 rounded-md flex items-center justify-between gap-2 shrink-0 cursor-pointer transition ${
                        isCurr
                          ? 'bg-element-hover text-text-primary font-medium'
                          : 'text-text-secondary hover:bg-element hover:text-text-primary'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {isTabAvatar ? (
                          <AgentAvatar
                            seed={tab.agent.sourceSlug || tab.sourceAgentId || tab.agent.id || tab.agent.name}
                            size={16}
                            rounded="md"
                            className="shrink-0"
                          />
                        ) : (
                          <HugeiconsIcon icon={getTabIcon(tProto)} size={12} className="text-text-secondary shrink-0" />
                        )}
                        <span className="text-[11px] truncate">{tab.agent.name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          closeTab(tab.id);
                        }}
                        title="Close page"
                        className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-element-hover text-text-secondary hover:text-text-primary cursor-pointer"
                      >
                        <HugeiconsIcon icon={Cancel01Icon} size={10} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab && (
              <>
                <div className="my-1 border-t border-border" />
                <button
                  type="button"
                  onClick={() => {
                    closeTab(activeTab.id);
                    setMoreOpen(false);
                  }}
                  className="w-full px-2 py-1 rounded-md text-left text-[11px] text-text-secondary hover:bg-element hover:text-text-primary cursor-pointer"
                >
                  Close current page
                </button>
              </>
            )}
          </div>
        </FloatingPortal>
      )}
    </header>
  );
};

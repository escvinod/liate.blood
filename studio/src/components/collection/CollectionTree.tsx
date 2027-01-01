import React, { useMemo, useRef, useState, useEffect, useLayoutEffect } from 'react';
import { Tree, type NodeRendererProps, type TreeApi } from 'react-arborist';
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
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { toast } from 'sonner';
import { useStudioStore, type AgentSpec, type RunHistoryEntry } from '../../store/studioStore';
import { useWorkspaceRegistry, type SidebarPanelId } from '../../store/workspaceRegistry';
import { verbColorClass } from '../../lib/agentVerbs';
import { createClassAgent, parseLiateJson } from './presetCollections';
import { CollectionItem } from './CollectionItem';
import { ImportA2AModal } from './ImportA2AModal';
import { buildAgentTreeChildren, type AgentTreeNode } from './agentTreeBuilder';
import { AgentAvatar } from '../ui/AgentAvatar';
import { HugeiconsIcon } from '@hugeicons/react';
import BotIcon from '@hugeicons/core-free-icons/BotIcon';
import ServerStack01Icon from '@hugeicons/core-free-icons/ServerStack01Icon';
import HistoryIcon from '@hugeicons/core-free-icons/HistoryIcon';
import FilterHorizontalIcon from '@hugeicons/core-free-icons/FilterHorizontalIcon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import FileImportIcon from '@hugeicons/core-free-icons/FileImportIcon';
import MoreHorizontalIcon from '@hugeicons/core-free-icons/MoreHorizontalIcon';
import DragDropVerticalIcon from '@hugeicons/core-free-icons/DragDropVerticalIcon';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';
import ArrowRight01Icon from '@hugeicons/core-free-icons/ArrowRight01Icon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import SparklesIcon from '@hugeicons/core-free-icons/SparklesIcon';
import File02Icon from '@hugeicons/core-free-icons/File02Icon';
import CodeSimpleIcon from '@hugeicons/core-free-icons/CodeSimpleIcon';
import ApiIcon from '@hugeicons/core-free-icons/ApiIcon';
import Wrench01Icon from '@hugeicons/core-free-icons/Wrench01Icon';
import FlowConnectionIcon from '@hugeicons/core-free-icons/FlowConnectionIcon';
import Clock01Icon from '@hugeicons/core-free-icons/Clock01Icon';
import Shield01Icon from '@hugeicons/core-free-icons/Shield01Icon';
import BookOpen01Icon from '@hugeicons/core-free-icons/BookOpen01Icon';
import Database01Icon from '@hugeicons/core-free-icons/Database01Icon';
import Plug01Icon from '@hugeicons/core-free-icons/Plug01Icon';

const TREE_ICON_MAP: Record<NonNullable<AgentTreeNode['iconKey']>, typeof File02Icon> = {
  page: File02Icon,
  spec: CodeSimpleIcon,
  api: ApiIcon,
  skills: BookOpen01Icon,
  knowledge: Database01Icon,
  mcp: Plug01Icon,
  utcp: Wrench01Icon,
  workflow: FlowConnectionIcon,
  schedule: Clock01Icon,
  approvals: Shield01Icon,
  a2a: ApiIcon,
  agui: SparklesIcon,
  a2ui: File02Icon,
  'mcp-apps': Plug01Icon,
  'agent-id': Shield01Icon,
  pay: ApiIcon,
  ahp: FlowConnectionIcon,
  dataset: Database01Icon,
};

type SidebarMode = 'agents' | 'engine' | 'history';
type AgentsSectionId =
  | 'collections'
  | 'hub'
  | 'environments'
  | 'documents'
  | 'specs'
  | 'mocks'
  | 'datasets'
  | 'toolsets';
type EngineSectionId = 'mock-servers' | 'monitors' | 'webhooks' | 'deployed-flows';

const DEFAULT_AGENTS_ORDER: AgentsSectionId[] = [
  'collections',
  'hub',
  'environments',
  'documents',
  'specs',
  'mocks',
  'datasets',
  'toolsets',
];

const DEFAULT_ENGINE_ORDER: EngineSectionId[] = [
  'mock-servers',
  'monitors',
  'webhooks',
  'deployed-flows',
];

const ENGINE_PANEL_MAP: Record<EngineSectionId, SidebarPanelId> = {
  'mock-servers': 'mocks',
  monitors: 'monitors',
  webhooks: 'webhooks',
  'deployed-flows': 'flows',
};

const AGENTS_ORDER_KEY = 'liate_sidebar_agents_order_v1';
const ENGINE_ORDER_KEY = 'liate_sidebar_engine_order_v1';

function loadOrder<T extends string>(key: string, fallback: T[]): T[] {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    const validSet = new Set<string>(fallback);
    const filtered = parsed.filter((id): id is T => typeof id === 'string' && validSet.has(id));
    for (const id of fallback) {
      if (!filtered.includes(id)) filtered.push(id);
    }
    return filtered;
  } catch {
    return fallback;
  }
}

const MODE_ITEMS: Array<{ id: SidebarMode; label: string; shortLabel: string; icon: typeof BotIcon }> = [
  { id: 'agents', label: 'Agents', shortLabel: 'Agents', icon: BotIcon },
  { id: 'engine', label: 'Engine', shortLabel: 'Engine', icon: ServerStack01Icon },
  { id: 'history', label: 'Traces', shortLabel: 'Traces', icon: HistoryIcon },
];

const SectionHeader: React.FC<{
  title: string;
  expanded: boolean;
  onToggle: () => void;
  onCreate?: () => void;
  count?: number;
  dragHandleProps?: React.HTMLAttributes<HTMLDivElement>;
}> = ({ title, expanded, onToggle, onCreate, count, dragHandleProps }) => (
  <div
    onClick={onToggle}
    title="Click to toggle · Drag grip to reorder section"
    className="group mx-1.5 h-6 px-1 rounded-md flex items-center justify-between gap-1 text-left text-[11px] font-medium text-text-secondary hover:text-text-primary hover:bg-element transition cursor-pointer select-none focus:outline-none touch-none"
  >
    <div className="flex items-center gap-0.5 min-w-0">
      <span
        {...dragHandleProps}
        onClick={(e) => e.stopPropagation()}
        title="Drag to reorder section"
        className="w-3.5 h-4 rounded flex items-center justify-center text-text-secondary/45 group-hover:text-text-primary cursor-grab active:cursor-grabbing shrink-0 transition"
      >
        <HugeiconsIcon icon={DragDropVerticalIcon} size={10} />
      </span>
      <span className="w-4 h-4 rounded flex items-center justify-center group-hover:bg-element-hover transition shrink-0">
        <HugeiconsIcon
          icon={expanded ? ArrowDown01Icon : ArrowRight01Icon}
          size={10}
          className="text-text-secondary shrink-0"
        />
      </span>
      <span className="truncate">{title}</span>
      {typeof count === 'number' && count > 0 && (
        <span className="text-[9.5px] font-mono font-normal text-text-secondary/60 ml-1">
          {count}
        </span>
      )}
    </div>

    <div
      className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition shrink-0"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {onCreate && (
        <button
          type="button"
          onClick={onCreate}
          title={`New item in ${title}`}
          className="w-4.5 h-4.5 rounded hover:bg-[#444444] flex items-center justify-center text-text-secondary hover:text-text-primary transition cursor-pointer focus:outline-none"
        >
          <HugeiconsIcon icon={PlusSignIcon} size={11} />
        </button>
      )}
      <button
        type="button"
        onClick={onToggle}
        title="Toggle section"
        className="w-4.5 h-4.5 rounded hover:bg-[#444444] flex items-center justify-center text-text-secondary hover:text-text-primary transition cursor-pointer focus:outline-none"
      >
        <HugeiconsIcon icon={MoreHorizontalIcon} size={11} />
      </button>
    </div>
  </div>
);

const SortableSection: React.FC<{
  id: string;
  title: string;
  count?: number;
  expanded: boolean;
  onToggle: () => void;
  onCreate?: () => void;
  children: React.ReactNode;
}> = ({ id, title, count, expanded, onToggle, onCreate, children }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });

  const style: React.CSSProperties = {
    transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined,
    transition,
    zIndex: isDragging ? 25 : undefined,
    position: isDragging ? 'relative' : undefined,
    opacity: isDragging ? 0.85 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`py-0.5 flex flex-col ${
        expanded ? 'flex-1 min-h-[72px]' : 'shrink-0'
      } ${isDragging ? 'bg-[#2f2f2f] rounded-md' : 'bg-transparent'}`}
    >
      <SectionHeader
        title={title}
        count={count}
        expanded={expanded}
        onToggle={onToggle}
        onCreate={onCreate}
        dragHandleProps={{ ...attributes, ...listeners } as React.HTMLAttributes<HTMLDivElement>}
      />
      {expanded && <div className="mt-0.5 flex-1 min-h-0 overflow-y-auto">{children}</div>}
    </div>
  );
};

const EmptyPanelState: React.FC<{ onCreate?: () => void; label?: string }> = ({
  onCreate,
  label = 'Create',
}) => (
  <div className="px-1.5 pb-0.5">
    <button
      type="button"
      onClick={onCreate}
      className="w-full h-6 px-3 rounded-md flex items-center gap-1.5 text-[11px] text-text-secondary/80 hover:text-text-primary hover:bg-[#323232] transition cursor-pointer focus:outline-none text-left"
    >
      <HugeiconsIcon icon={PlusSignIcon} size={11} className="text-text-secondary shrink-0" />
      <span>{label}</span>
    </button>
  </div>
);

function formatHistoryDay(ts: number): string {
  const date = new Date(ts);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  if (ts >= startOfToday) return 'Today';
  if (ts >= startOfYesterday) return 'Yesterday';
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

type CollectionTreeNode = AgentTreeNode;

export const CollectionTree: React.FC = () => {
  const {
    agents,
    runHistory,
    clearRunHistory,
    openTab,
    openOrFocusAgentView,
    openProtocolTab,
    openConfigSection,
    renameAgent,
    hydrateAgentManifest,
    activeTabId,
    runtimeStatus,
    setRuntimeStatus,
  } = useStudioStore();
  const visiblePanels = useWorkspaceRegistry((s) => s.visiblePanels);
  const bindings = useWorkspaceRegistry((s) => s.bindings);

  const [mode, setMode] = useState<SidebarMode>('agents');
  const [searchQuery, setSearchQuery] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [importA2AOpen, setImportA2AOpen] = useState(false);

  // Draggable section orders (persisted in localStorage)
  const [agentsOrder, setAgentsOrder] = useState<AgentsSectionId[]>(() =>
    loadOrder(AGENTS_ORDER_KEY, DEFAULT_AGENTS_ORDER)
  );
  const [engineOrder, setEngineOrder] = useState<EngineSectionId[]>(() =>
    loadOrder(ENGINE_ORDER_KEY, DEFAULT_ENGINE_ORDER)
  );

  // Section expansion states (first section open by default; collapsed sections dock cleanly at bottom)
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({
    collections: true,
    hub: false,
    environments: false,
    documents: false,
    specs: false,
    mocks: false,
    datasets: false,
    toolsets: false,
    'mock-servers': true,
    monitors: false,
    webhooks: false,
    'deployed-flows': false,
  });

  const [myCollectionOpen, setMyCollectionOpen] = useState(false);
  const [diskHubAgents, setDiskHubAgents] = useState<AgentSpec[]>([]);
  const [expandedAgentIds, setExpandedAgentIds] = useState<Record<string, boolean>>({});
  const [specRootOpen, setSpecRootOpen] = useState(false);
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const treeRef = useRef<TreeApi<CollectionTreeNode> | null>(null);
  const modeBarRef = useRef<HTMLDivElement>(null);
  const modeBtnRefs = useRef<Partial<Record<SidebarMode, HTMLButtonElement | null>>>({});
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    const bar = modeBarRef.current;
    const btn = modeBtnRefs.current[mode];
    if (!bar || !btn) return;
    const update = () => {
      const bRect = btn.getBoundingClientRect();
      const barRect = bar.getBoundingClientRect();
      setPillStyle({
        left: bRect.left - barRect.left,
        width: bRect.width,
        ready: true,
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(btn);
    return () => ro.disconnect();
  }, [mode]);

  const sectionSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const toggleSection = (id: string) =>
    setExpandedMap((prev) => ({ ...prev, [id]: !prev[id] }));

  useEffect(() => {
    let cancelled = false;
    fetch('/api/hub/agents')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { ok?: boolean; agents?: Array<{ slug: string; name: string; manifest: Record<string, unknown> }> } | null) => {
        if (cancelled || !json?.ok || !Array.isArray(json.agents)) return;
        const parsed: AgentSpec[] = [];
        for (const item of json.agents) {
          try {
            const spec = parseLiateJson(JSON.stringify(item.manifest), `${item.slug}/liate.json`);
            parsed.push({
              ...spec,
              id: `runtime-${item.slug}`,
              name: item.name || spec.name || item.slug,
              sourceSlug: item.slug,
            });
          } catch {
            // Skip entries that fail normalization
          }
        }
        setDiskHubAgents(parsed);
      })
      .catch(() => {
        // Offline or edge mode without /api/hub/agents
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const presetEnvs = [
    { id: 'local', label: 'Local liate.exe', url: 'http://127.0.0.1:7071' },
  ];

  const handleCreateClassAgent = () => {
    const newAgent = createClassAgent(`Agent_${Date.now().toString().slice(-4)}`);
    openTab(newAgent);
    setMyCollectionOpen(true);
    setTimeout(() => treeRef.current?.open('folder-my-collection'), 0);
    toast.success(`Created ${newAgent.name}`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const agent = parseLiateJson(text, file.name);
      openTab(agent);
      setMyCollectionOpen(true);
      setTimeout(() => treeRef.current?.open('folder-my-collection'), 0);
      toast.success(`Imported ${file.name}`);
    } catch (err) {
      toast.error(`Failed to parse liate.json: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAgentsDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setAgentsOrder((prev) => {
      const oldIdx = prev.indexOf(active.id as AgentsSectionId);
      const newIdx = prev.indexOf(over.id as AgentsSectionId);
      if (oldIdx < 0 || newIdx < 0) return prev;
      const next = arrayMove(prev, oldIdx, newIdx);
      try {
        localStorage.setItem(AGENTS_ORDER_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleEngineDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setEngineOrder((prev) => {
      const oldIdx = prev.indexOf(active.id as EngineSectionId);
      const newIdx = prev.indexOf(over.id as EngineSectionId);
      if (oldIdx < 0 || newIdx < 0) return prev;
      const next = arrayMove(prev, oldIdx, newIdx);
      try {
        localStorage.setItem(ENGINE_ORDER_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const q = searchQuery.trim().toLowerCase();

  // Only show user-created / local collection agents by default inside My Collection
  // (keeps the sidebar clean like Postman instead of dumping 40 raw hub agents).
  const userAgents = useMemo(
    () => agents.filter((a) => !a.id.startsWith('runtime-')),
    [agents]
  );

  const visibleAgents = useMemo(() => {
    const source = q ? agents : userAgents;
    if (!q) return source;
    return source.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.endpoint.toLowerCase().includes(q) ||
        a.method.toLowerCase().includes(q)
    );
  }, [agents, userAgents, q]);

  const hubAgents = useMemo(() => {
    const byKey = new Map<string, AgentSpec>();
    for (const a of diskHubAgents) {
      const key = (a.sourceSlug || a.name || a.id.replace(/^runtime-/, '')).trim().toLowerCase();
      byKey.set(key, a);
    }
    for (const a of agents) {
      if (!a.id.startsWith('runtime-')) continue;
      const key = (a.sourceSlug || a.name || a.id.slice('runtime-'.length)).trim().toLowerCase();
      byKey.set(key, a);
    }
    const list = Array.from(byKey.values()).sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return list;
    return list.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.sourceSlug || '').toLowerCase().includes(q) ||
        a.endpoint.toLowerCase().includes(q)
    );
  }, [diskHubAgents, agents, q]);

  const collectionTreeData = useMemo<CollectionTreeNode[]>(
    () => [
      {
        id: 'folder-my-collection',
        name: 'My Collection',
        kind: 'folder',
        children: userAgents.map((a) => ({
          id: a.id,
          name: a.name,
          kind: 'agent' as const,
          agent: a,
          children: buildAgentTreeChildren(a),
        })),
      },
    ],
    [userAgents]
  );

  const groupedHistory = useMemo(() => {
    const filtered = q
      ? runHistory.filter(
          (item) =>
            item.agentName.toLowerCase().includes(q) ||
            item.endpoint.toLowerCase().includes(q) ||
            item.method.toLowerCase().includes(q)
        )
      : runHistory;
    const map = new Map<string, RunHistoryEntry[]>();
    for (const entry of filtered) {
      const day = formatHistoryDay(entry.timestamp);
      const list = map.get(day) || [];
      list.push(entry);
      map.set(day, list);
    }
    return Array.from(map.entries());
  }, [runHistory, q]);

  const treeRowHeight = 24;
  const totalVisibleRows = useMemo(() => {
    if (!myCollectionOpen) return 1;
    let count = 1 + userAgents.length;
    const rootChildren = collectionTreeData[0]?.children || [];
    for (const node of rootChildren) {
      if (expandedAgentIds[node.id]) {
        count += node.children?.length || 0;
      }
    }
    return count;
  }, [myCollectionOpen, userAgents.length, collectionTreeData, expandedAgentIds]);
  const computedTreeHeight = Math.min(Math.max(totalVisibleRows, 1) * treeRowHeight, 440);

  const renderArboristRow = ({
    node,
    style,
    dragHandle,
  }: NodeRendererProps<CollectionTreeNode>) => {
    const kind = node.data.kind;
    const agent = node.data.agent;
    const isFolder = kind === 'folder';
    const isAgent = kind === 'agent' && Boolean(agent);
    const isLeaf = !isFolder && !isAgent;

    const isActive =
      (isAgent && !node.isOpen && agent!.id === activeTabId) ||
      (kind === 'view' &&
        node.data.parentAgentId &&
        node.data.view &&
        (node.data.view === 'lapi'
          ? activeTabId === node.data.parentAgentId
          : activeTabId === `${node.data.parentAgentId}::${node.data.view}`));

    const handleClick = () => {
      if (isFolder) {
        const nextOpen = !node.isOpen;
        node.toggle();
        setMyCollectionOpen(nextOpen);
        return;
      }
      if (isAgent && agent) {
        const nextOpen = !node.isOpen;
        node.toggle();
        setExpandedAgentIds((prev) => ({ ...prev, [agent.id]: nextOpen }));
        openTab(agent);
        const slug =
          agent.sourceSlug ||
          (agent.id.startsWith('runtime-') ? agent.id.slice('runtime-'.length) : '');
        if (slug) void hydrateAgentManifest(agent.id, slug);
        return;
      }
      if (kind === 'view' && node.data.parentAgentId && node.data.view) {
        openOrFocusAgentView(node.data.parentAgentId, node.data.view);
        return;
      }
      if (kind === 'capability' && node.data.protocol) {
        const parent = userAgents.find((a) => a.id === node.data.parentAgentId);
        openProtocolTab(
          node.data.protocol,
          parent ? `${parent.name} · ${node.data.name}` : node.data.name
        );
      }
    };

    const indentPad = isFolder ? 8 : isAgent ? 18 : 38;
    const icon = node.data.iconKey ? TREE_ICON_MAP[node.data.iconKey] : File02Icon;

    return (
      <div
        ref={dragHandle}
        style={{ ...style, height: treeRowHeight }}
        className="w-full px-1 py-[1.5px] select-none outline-none focus:outline-none"
      >
        <div
          style={{ paddingLeft: indentPad, paddingRight: 8 }}
          onClick={handleClick}
          title={node.data.tooltip}
          onDoubleClick={(e) => {
            if (isAgent) {
              e.stopPropagation();
              node.edit();
            }
          }}
          className={`w-full h-full rounded-md flex items-center gap-1.5 cursor-pointer transition-colors ${
            isActive
              ? 'bg-element-hover text-text-primary font-medium'
              : 'text-text-primary/85 hover:bg-element hover:text-text-primary'
          }`}
        >
        {isFolder ? (
          <>
            <HugeiconsIcon
              icon={node.isOpen ? ArrowDown01Icon : ArrowRight01Icon}
              size={10}
              className="text-text-secondary shrink-0"
            />
            <span className="truncate text-[11px] font-medium leading-none">{node.data.name}</span>
          </>
        ) : isAgent && agent ? (
          node.isEditing ? (
            <input
              type="text"
              defaultValue={node.data.name}
              autoFocus
              onClick={(e) => e.stopPropagation()}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={() => node.reset()}
              onKeyDown={(e) => {
                if (e.key === 'Escape') node.reset();
                if (e.key === 'Enter') node.submit(e.currentTarget.value);
              }}
              className="w-full h-4.5 px-1 rounded bg-element text-[11px] text-text-primary focus:outline-none focus:ring-1 focus:ring-border"
            />
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const nextOpen = !node.isOpen;
                  node.toggle();
                  setExpandedAgentIds((prev) => ({ ...prev, [agent.id]: nextOpen }));
                }}
                aria-label={node.isOpen ? 'Collapse agent' : 'Expand agent'}
                className="w-3.5 h-3.5 rounded flex items-center justify-center text-text-secondary hover:text-text-primary shrink-0 cursor-pointer"
              >
                <HugeiconsIcon
                  icon={node.isOpen ? ArrowDown01Icon : ArrowRight01Icon}
                  size={9}
                />
              </button>
              <AgentAvatar
                seed={agent.sourceSlug || agent.id || agent.name}
                size={15}
                rounded="md"
                className="shrink-0"
              />
              <span className="truncate text-[11px] leading-none flex-1">{node.data.name}</span>
              {bindings[agent.id]?.shipped && (
                <span
                  title="Live"
                  className="w-1.5 h-1.5 rounded-full bg-status-success shrink-0"
                />
              )}
            </>
          )
        ) : isLeaf ? (
          <>
            <HugeiconsIcon
              icon={icon}
              size={11}
              className="shrink-0 text-text-secondary"
            />
            <span
              className={`truncate leading-none flex-1 ${
                node.data.iconKey === 'spec'
                  ? 'font-mono text-[10.5px]'
                  : 'text-[11px]'
              }`}
            >
              {node.data.name}
            </span>
            {node.data.badge && (
              <span className="text-[9.5px] font-mono text-text-secondary/70 bg-element px-1 rounded truncate max-w-[68px]">
                {node.data.badge}
              </span>
            )}
          </>
        ) : null}
        </div>
      </div>
    );
  };

  const renderAgentsSectionContent = (id: AgentsSectionId) => {
    switch (id) {
      case 'collections':
        return q ? (
          <div className="px-2 space-y-0.5">
            {visibleAgents.length > 0 ? (
              visibleAgents.map((agent) => (
                <CollectionItem
                  key={agent.id}
                  agent={agent}
                  isActive={agent.id === activeTabId}
                  onSelect={() => {
                    openTab(agent);
                    const slug =
                      agent.sourceSlug ||
                      (agent.id.startsWith('runtime-')
                        ? agent.id.slice('runtime-'.length)
                        : '');
                    if (slug) void hydrateAgentManifest(agent.id, slug);
                  }}
                />
              ))
            ) : (
              <p className="px-3 py-2 text-[11.5px] text-text-secondary/70">No matching agents</p>
            )}
          </div>
        ) : (
          <div className="px-2 outline-none focus:outline-none [&_*]:outline-none [&_*]:focus:outline-none [&_*]:focus-visible:outline-none">
            <Tree
              ref={treeRef}
              data={collectionTreeData}
              openByDefault={false}
              disableMultiSelection
              width="100%"
              height={computedTreeHeight}
              rowHeight={treeRowHeight}
              indent={14}
              onRename={({ id: nodeId, name }) => {
                if (!nodeId.startsWith('folder-') && !nodeId.includes('::node::')) {
                  renameAgent(nodeId, name);
                  toast.success(`Renamed to ${name}`);
                }
              }}
            >
              {renderArboristRow}
            </Tree>
          </div>
        );

      case 'hub':
        return (
          <div className="px-2 space-y-0.5 pb-1">
            {hubAgents.length > 0 ? (
              hubAgents.map((agent) => (
                <CollectionItem
                  key={agent.id}
                  agent={agent}
                  isActive={agent.id === activeTabId}
                  onSelect={() => {
                    openTab(agent);
                    const slug =
                      agent.sourceSlug ||
                      (agent.id.startsWith('runtime-')
                        ? agent.id.slice('runtime-'.length)
                        : '');
                    if (slug) void hydrateAgentManifest(agent.id, slug);
                  }}
                />
              ))
            ) : (
              <p className="px-2.5 py-1.5 text-[11px] text-text-secondary/70">
                No hub agents found
              </p>
            )}
          </div>
        );

      case 'environments':
        return (
          <div className="space-y-px px-2 pb-1">
            {presetEnvs.map((env) => {
              const isSelected = (runtimeStatus.runtimeUrl || '').replace(/\/+$/, '') === env.url;
              return (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => setRuntimeStatus({ runtimeUrl: env.url, checking: true })}
                  title={env.url}
                  className={`w-full h-6 px-2.5 rounded-md flex items-center justify-between text-left transition cursor-pointer focus:outline-none ${
                    isSelected
                      ? 'bg-[#383838] text-white font-medium'
                      : 'text-[#d4d4d4] hover:bg-[#313131] hover:text-white'
                  }`}
                >
                  <span className="text-[11px] truncate">{env.label}</span>
                  {isSelected && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        runtimeStatus.connected ? 'bg-[#EDEDED]' : 'bg-text-secondary/50'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        );

      case 'specs':
        return (
          <div className="px-2 pb-0.5">
            <button
              type="button"
              onClick={() => setSpecRootOpen((v) => !v)}
              className="w-full h-6 px-2.5 rounded-md flex items-center gap-1.5 text-left text-[11px] text-[#d4d4d4] hover:text-white hover:bg-[#313131] transition cursor-pointer focus:outline-none"
            >
              <HugeiconsIcon
                icon={specRootOpen ? ArrowDown01Icon : ArrowRight01Icon}
                size={10}
                className="text-text-secondary shrink-0"
              />
              <span className="truncate font-mono text-[10.5px]">liate.json</span>
            </button>
            {specRootOpen && (
              <div className="space-y-px">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-5.5 px-7 text-left text-[10.5px] text-[#EDEDED] hover:underline cursor-pointer focus:outline-none block"
                >
                  Open liate.json spec...
                </button>
                <button
                  type="button"
                  onClick={() => openProtocolTab('diff')}
                  className="w-full h-5.5 px-7 text-left text-[10.5px] text-text-secondary hover:text-text-primary cursor-pointer focus:outline-none block"
                >
                  Compare spec diff
                </button>
              </div>
            )}
          </div>
        );

      default:
        return (
          <EmptyPanelState
            onCreate={
              id === 'documents'
                ? () => openProtocolTab('doc')
                : id === 'datasets'
                ? () => openProtocolTab('dataset')
                : id === 'toolsets'
                ? () => openConfigSection('mcp')
                : handleCreateClassAgent
            }
          />
        );
    }
  };

  const AGENTS_TITLES: Record<AgentsSectionId, string> = {
    collections: 'Collections',
    hub: 'Hub',
    environments: 'Environments',
    documents: 'Knowledge',
    specs: 'Workflows',
    mocks: 'Scorers',
    datasets: 'Datasets',
    toolsets: 'MCP Tools',
  };

  const ENGINE_TITLES: Record<EngineSectionId, string> = {
    'mock-servers': 'Sandboxes',
    monitors: 'Metrics',
    webhooks: 'Logs',
    'deployed-flows': 'Deployed Agents',
  };

  const renderEngineSectionContent = (id: EngineSectionId) => {
    if (id === 'monitors') {
      return (
        <div className="px-3.5 pb-1.5 pt-0.5 text-[10.5px] space-y-1">
          <div className="flex items-center justify-between text-text-secondary">
            <span className="font-mono text-[10.5px]">liate.blood :7071</span>
            <span
              className={`px-1.5 py-px rounded text-[8.5px] font-mono ${
                runtimeStatus.connected ? 'bg-[#EDEDED] text-[#141414]' : 'bg-element text-text-secondary'
              }`}
            >
              {runtimeStatus.connected ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
        </div>
      );
    }
    return (
      <EmptyPanelState
        onCreate={
          id === 'deployed-flows' ? () => openProtocolTab('flow') : handleCreateClassAgent
        }
      />
    );
  };

  return (
    <aside className="w-full bg-panel flex flex-col h-full select-none text-xs">
      {/* Hidden file input for opening real liate.json */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleFileChange}
        className="hidden"
      />
      <ImportA2AModal open={importA2AOpen} onClose={() => setImportA2AOpen(false)} />

      {/* Filter / Action Row (Notion-style: borderless right at the top) */}
      <div className="px-2 pt-1.5 pb-1 flex items-center gap-1 shrink-0">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 bg-[#1e1e1e] hover:bg-[#1a1a1a] focus-within:bg-[#1a1a1a] rounded-md px-2 h-6.5 transition">
          {mode !== 'history' && (
            <HugeiconsIcon
              icon={FilterHorizontalIcon}
              size={11}
              className="text-text-secondary shrink-0"
            />
          )}
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              mode === 'agents'
                ? 'Filter'
                : mode === 'engine'
                ? 'Filter engine'
                : 'Filter traces'
            }
            className="w-full bg-transparent text-[11px] text-text-primary focus:outline-none placeholder:text-text-secondary/50"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-text-secondary hover:text-text-primary p-0.5 cursor-pointer focus:outline-none"
              title="Clear filter"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={10} />
            </button>
          )}
        </div>

        {mode === 'agents' && (
          <>
            <button
              type="button"
              onClick={handleCreateClassAgent}
              title="New Agent"
              className="w-5.5 h-6 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-[#313131] transition cursor-pointer shrink-0 focus:outline-none"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={13} />
            </button>
            <button
              type="button"
              onClick={() => setImportA2AOpen(true)}
              title="Import A2A v1.0 Agent URL"
              className="w-5.5 h-6 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-[#313131] transition cursor-pointer shrink-0 focus:outline-none"
            >
              <HugeiconsIcon icon={FileImportIcon} size={13} />
            </button>
          </>
        )}

        {mode === 'engine' && (
          <button
            type="button"
            onClick={handleCreateClassAgent}
            title="Create engine resource"
            className="w-5.5 h-6 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-[#313131] transition cursor-pointer shrink-0 focus:outline-none"
          >
            <HugeiconsIcon icon={PlusSignIcon} size={13} />
          </button>
        )}

        {mode !== 'history' && (
          <div className="relative shrink-0" ref={moreRef}>
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              title="More options"
              className="w-5.5 h-6 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-[#313131] transition cursor-pointer focus:outline-none"
            >
              <HugeiconsIcon icon={MoreHorizontalIcon} size={13} />
            </button>
            {moreOpen && (
              <div className="absolute right-0 top-[calc(100%+4px)] w-44 bg-[#2a2a2a] rounded-lg p-1 flex flex-col gap-0.5 z-50">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    handleCreateClassAgent();
                  }}
                  className="w-full px-2.5 py-1.5 rounded text-left text-[11.5px] text-[#EDEDED] hover:bg-[#333333] transition cursor-pointer focus:outline-none"
                >
                  New Agent
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    setImportA2AOpen(true);
                  }}
                  className="w-full px-2.5 py-1.5 rounded text-left text-[11.5px] text-[#EDEDED] hover:bg-[#333333] transition cursor-pointer focus:outline-none"
                >
                  Import A2A URL
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full px-2.5 py-1.5 rounded text-left text-[11.5px] text-[#EDEDED] hover:bg-[#333333] transition cursor-pointer focus:outline-none"
                >
                  Import liate.json
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    setRuntimeStatus({ checking: true });
                  }}
                  className="w-full px-2.5 py-1.5 rounded text-left text-[11.5px] text-[#EDEDED] hover:bg-[#333333] transition cursor-pointer focus:outline-none"
                >
                  Refresh Engine
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Notion-style Borderless Mode Switcher with smooth sliding pill */}
      <div
        ref={modeBarRef}
        className="relative mx-2 mb-1.5 flex items-center gap-1 shrink-0"
      >
        {/* Sliding active capsule */}
        {pillStyle.ready && (
          <span
            aria-hidden="true"
            style={{
              transform: `translate3d(${pillStyle.left}px, 0, 0)`,
              width: `${pillStyle.width}px`,
            }}
            className="absolute left-0 top-0 h-6.5 rounded-md bg-[#383838] transition-[transform,width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
          />
        )}
        {MODE_ITEMS.map((item) => {
          const isActive = mode === item.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                modeBtnRefs.current[item.id] = el;
              }}
              type="button"
              onClick={() => setMode(item.id)}
              title={item.label}
              aria-label={item.label}
              className={`relative z-10 h-6.5 rounded-md flex items-center transition-[color,padding,gap,background-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus:outline-none ${
                isActive
                  ? 'text-white px-2.5 gap-1.5 font-medium'
                  : 'text-[#a3a3a3] hover:text-white hover:bg-[#313131]/70 px-1.5 gap-0'
              }`}
            >
              <HugeiconsIcon icon={item.icon} size={14} strokeWidth={1.7} className="shrink-0" />
              <span
                className={`text-[11px] leading-none overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isActive ? 'max-w-[60px] opacity-100' : 'max-w-0 opacity-0'
                }`}
              >
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* MODE 1: AGENTS API (Open sections flex; collapsed sections dock at bottom!) */}
      {mode === 'agents' && (
        <div className="flex-1 min-h-0 flex flex-col pb-1 overflow-y-auto">
          <DndContext
            sensors={sectionSensors}
            collisionDetection={closestCenter}
            onDragEnd={handleAgentsDragEnd}
          >
            <SortableContext
              items={agentsOrder.filter((id) => visiblePanels[id])}
              strategy={verticalListSortingStrategy}
            >
              {agentsOrder
                .filter((secId) => visiblePanels[secId])
                .map((secId) => (
                <SortableSection
                  key={secId}
                  id={secId}
                  title={AGENTS_TITLES[secId]}
                  count={secId === 'hub' ? hubAgents.length : undefined}
                  expanded={!!expandedMap[secId]}
                  onToggle={() => toggleSection(secId)}
                  onCreate={
                    secId === 'specs'
                      ? () => fileInputRef.current?.click()
                      : secId === 'documents'
                      ? () => openProtocolTab('doc')
                      : secId === 'datasets'
                      ? () => openProtocolTab('dataset')
                      : secId === 'toolsets'
                      ? () => openConfigSection('mcp')
                      : secId === 'environments' || secId === 'hub'
                      ? undefined
                      : handleCreateClassAgent
                  }
                >
                  {renderAgentsSectionContent(secId)}
                </SortableSection>
              ))}
            </SortableContext>
          </DndContext>
        </div>
      )}

      {/* MODE 2: ENGINE (Open sections flex; collapsed sections dock at bottom!) */}
      {mode === 'engine' && (
        <div className="flex-1 min-h-0 flex flex-col pb-1 overflow-y-auto">
          <DndContext
            sensors={sectionSensors}
            collisionDetection={closestCenter}
            onDragEnd={handleEngineDragEnd}
          >
            <SortableContext
              items={engineOrder.filter((id) => visiblePanels[ENGINE_PANEL_MAP[id]])}
              strategy={verticalListSortingStrategy}
            >
              {engineOrder
                .filter((secId) => visiblePanels[ENGINE_PANEL_MAP[secId]])
                .map((secId) => (
                <SortableSection
                  key={secId}
                  id={secId}
                  title={ENGINE_TITLES[secId]}
                  expanded={!!expandedMap[secId]}
                  onToggle={() => toggleSection(secId)}
                  onCreate={
                    secId === 'monitors'
                      ? undefined
                      : secId === 'deployed-flows'
                      ? () => openProtocolTab('flow')
                      : handleCreateClassAgent
                  }
                >
                  {renderEngineSectionContent(secId)}
                </SortableSection>
              ))}
            </SortableContext>
          </DndContext>
        </div>
      )}

      {/* MODE 3: HISTORY */}
      {mode === 'history' && (
        <div className="flex-1 overflow-y-auto py-0.5">
          <div className="px-2.5 h-6 flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#b8b8b8]">
              Traces
            </span>
            {runHistory.length > 0 && (
              <button
                type="button"
                onClick={clearRunHistory}
                className="text-[10px] text-text-secondary hover:text-text-primary transition cursor-pointer focus:outline-none"
              >
                Clear
              </button>
            )}
          </div>

          {groupedHistory.length === 0 ? (
            <div className="px-3.5 py-3 text-[10.5px] text-text-secondary/75 space-y-0.5">
              <p>No traces yet</p>
              <p className="text-[10px] text-text-secondary/55">
                Run an agent to record executions here.
              </p>
            </div>
          ) : (
            <div className="space-y-0.5 pb-2">
              {groupedHistory.map(([day, items]) => {
                const isCollapsed = !!collapsedDays[day];
                return (
                  <div key={day}>
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedDays((prev) => ({ ...prev, [day]: !prev[day] }))
                      }
                      className="w-full h-6 px-2.5 rounded-md flex items-center gap-1.5 text-left text-[11px] text-[#d4d4d4] hover:text-white hover:bg-[#313131] transition cursor-pointer focus:outline-none"
                    >
                      <HugeiconsIcon
                        icon={isCollapsed ? ArrowRight01Icon : ArrowDown01Icon}
                        size={10}
                        className="text-text-secondary shrink-0"
                      />
                      <span>{day}</span>
                    </button>
                    {!isCollapsed && (
                      <div className="space-y-px px-2">
                        {items.map((item) => {
                          const match = agents.find((a) => a.id === item.agentId);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                if (match) openTab(match);
                              }}
                              title={`${item.agentName} · ${item.latencyMs}ms`}
                              className="w-full h-6 px-2.5 rounded-md flex items-center gap-1.5 text-left text-[#d4d4d4] hover:text-white hover:bg-[#313131] transition cursor-pointer focus:outline-none"
                            >
                              {item.method === 'STREAM' ? (
                                <HugeiconsIcon
                                  icon={SparklesIcon}
                                  size={11}
                                  className="text-method-stream w-8 shrink-0"
                                />
                              ) : (
                                <span
                                  className={`w-10 text-[8.5px] font-mono font-bold tracking-tight shrink-0 ${verbColorClass(
                                    item.method
                                  )}`}
                                >
                                  {item.method}
                                </span>
                              )}
                              <span className="truncate text-[11px] text-text-primary/90">
                                {item.endpoint || item.agentName}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

import React, { useState, useEffect, useMemo } from 'react';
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
  horizontalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { useHotkeys } from 'react-hotkeys-hook';
import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark';
import { syntaxHighlighting } from '@codemirror/language';
import { toast } from 'sonner';
import {
  applyManifestToAgent,
  toLiateJson,
  useStudioStore,
} from '../../store/studioStore';
import {
  applyRegistryToManifest,
  useWorkspaceRegistry,
} from '../../store/workspaceRegistry';
import { studioFetch } from '../../lib/studioAdapter';
import { CodeEditor } from '../ui/CodeEditor';
import { MarkdownEditor } from '../ui/MarkdownEditor';
import { StudioEmptyState } from '../ui/StudioEmptyState';
import { HugeiconsIcon } from '@hugeicons/react';
import CodeIcon from '@hugeicons/core-free-icons/CodeIcon';
import File02Icon from '@hugeicons/core-free-icons/File02Icon';
import Database01Icon from '@hugeicons/core-free-icons/Database01Icon';
import FloppyDiskIcon from '@hugeicons/core-free-icons/FloppyDiskIcon';
import RefreshIcon from '@hugeicons/core-free-icons/RefreshIcon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import GitCompareIcon from '@hugeicons/core-free-icons/GitCompareIcon';
import ApiIcon from '@hugeicons/core-free-icons/ApiIcon';
import AlertCircleIcon from '@hugeicons/core-free-icons/AlertCircleIcon';
import CheckmarkCircle01Icon from '@hugeicons/core-free-icons/CheckmarkCircle01Icon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import DragDropVerticalIcon from '@hugeicons/core-free-icons/DragDropVerticalIcon';

type SpecFileTab = 'liate.json' | 'SKILL.md' | 'evals.jsonl';

const SPEC_TAB_ORDER_KEY = 'liate_spec_tab_order_v1';
const DEFAULT_SPEC_TAB_ORDER: SpecFileTab[] = ['liate.json', 'SKILL.md', 'evals.jsonl'];

const SortableSpecTab: React.FC<{
  id: SpecFileTab;
  label: string;
  icon: typeof CodeIcon;
  active: boolean;
  dirty: boolean;
  onSelect: () => void;
}> = ({ id, label, icon, active, dirty, onSelect }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  const style: React.CSSProperties = {
    transform: transform ? `translate3d(${Math.round(transform.x)}px, 0, 0)` : undefined,
    transition,
    zIndex: isDragging ? 20 : undefined,
    opacity: isDragging ? 0.85 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className={`group h-5.5 pl-0.5 pr-2 rounded flex items-center gap-1 text-[11.5px] font-mono transition cursor-pointer shrink-0 focus:outline-none ${
        active
          ? 'bg-element-hover text-text-primary font-medium'
          : 'text-text-secondary hover:text-text-primary hover:bg-element'
      }`}
    >
      <span
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        title="Drag to reorder"
        className="w-3.5 h-4 flex items-center justify-center rounded-sm text-text-secondary/45 group-hover:text-text-primary cursor-grab active:cursor-grabbing touch-none shrink-0 transition"
      >
        <HugeiconsIcon icon={DragDropVerticalIcon} size={10} />
      </span>
      <HugeiconsIcon icon={icon} size={12} />
      <span>{label}</span>
      {dirty && <span className="w-1.5 h-1.5 rounded-full bg-text-primary/70" />}
    </div>
  );
};

const plainTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: 'transparent !important',
      color: '#e5e5e5',
      fontFamily: '"Geist Mono", "JetBrains Mono", "SF Mono", Menlo, Consolas, Monaco, monospace',
      fontSize: '12px',
      height: '100%',
    },
    '&.cm-focused': { outline: 'none !important' },
    '.cm-content': {
      caretColor: '#EDEDED',
      padding: '10px 12px',
      userSelect: 'text !important',
    },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#EDEDED' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: '#383838 !important',
    },
    '.cm-gutters': {
      backgroundColor: '#202020 !important',
      color: '#666666',
      borderRight: '1px solid #2b2b2b',
      paddingRight: '8px',
      paddingLeft: '6px',
      userSelect: 'none',
    },
    '.cm-activeLine, &.cm-focused .cm-activeLine, .cm-activeLineGutter': {
      backgroundColor: 'transparent !important',
      border: 'none !important',
    },
    '.cm-scroller': {
      fontFamily: 'inherit',
      lineHeight: '1.6',
      height: '100% !important',
      overflow: 'auto !important',
      scrollbarWidth: 'none !important',
    },
    '.cm-scroller::-webkit-scrollbar': { display: 'none !important' },
  },
  { dark: true }
);

function getDefaultEvals(agentName: string): string {
  return [
    JSON.stringify({
      id: 'eval-1',
      prompt: `Summarize the primary role of ${agentName} in one sentence.`,
      expected: 'Clear, concise one-sentence summary.',
      score: null,
    }),
    JSON.stringify({
      id: 'eval-2',
      prompt: 'List which tools or skills you currently have enabled.',
      expected: 'Accurate list matching liate.json T.mcp and A.skills.',
      score: null,
    }),
  ].join('\n');
}

function validateJson(raw: string): { ok: true; value: Record<string, any> } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'liate.json root must be a JSON object.' };
    }
    return { ok: true, value: parsed as Record<string, any> };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON' };
  }
}

function validateJsonl(raw: string): { ok: true; count: number } | { ok: false; error: string } {
  const lines = raw.split(/\r?\n/);
  let count = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      const parsed = JSON.parse(line);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: `Line ${i + 1}: row must be a JSON object.` };
      }
      count += 1;
    } catch (err) {
      return {
        ok: false,
        error: `Line ${i + 1}: ${err instanceof Error ? err.message : 'Invalid JSON'}`,
      };
    }
  }
  return { ok: true, count };
}

export const AgentSpecEditor: React.FC = () => {
  const {
    tabs,
    activeTabId,
    agents,
    updateAgentById,
    saveActiveAgent,
    openProtocolTab,
    openOrFocusAgentView,
    openConfigSection,
  } = useStudioStore();

  const mcpSources = useWorkspaceRegistry((s) => s.mcpSources);
  const skills = useWorkspaceRegistry((s) => s.skills);
  const bindings = useWorkspaceRegistry((s) => s.bindings);
  const addSkill = useWorkspaceRegistry((s) => s.addSkill);
  const updateSkill = useWorkspaceRegistry((s) => s.updateSkill);
  const removeSkill = useWorkspaceRegistry((s) => s.removeSkill);

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const agentId = activeTab ? activeTab.sourceAgentId || activeTab.agent.id : '';
  const agent = activeTab
    ? agents.find((a) => a.id === agentId) || activeTab.agent
    : undefined;

  const [fileTab, setFileTab] = useState<SpecFileTab>('liate.json');
  const [tabOrder, setTabOrder] = useState<SpecFileTab[]>(() => {
    try {
      const raw = localStorage.getItem(SPEC_TAB_ORDER_KEY);
      if (!raw) return DEFAULT_SPEC_TAB_ORDER;
      const parsed = JSON.parse(raw) as SpecFileTab[];
      const valid = parsed.filter((id) => DEFAULT_SPEC_TAB_ORDER.includes(id));
      for (const id of DEFAULT_SPEC_TAB_ORDER) if (!valid.includes(id)) valid.push(id);
      return valid;
    } catch {
      return DEFAULT_SPEC_TAB_ORDER;
    }
  });
  const tabSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } })
  );
  const handleSpecTabDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setTabOrder((prev) => {
      const oldIdx = prev.indexOf(active.id as SpecFileTab);
      const newIdx = prev.indexOf(over.id as SpecFileTab);
      if (oldIdx < 0 || newIdx < 0) return prev;
      const next = arrayMove(prev, oldIdx, newIdx);
      try {
        localStorage.setItem(SPEC_TAB_ORDER_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [selectedSkillId, setSelectedSkillId] = useState<string>(() => skills[0]?.id || '');
  const [jsonDraft, setJsonDraft] = useState<string>('');
  const [jsonDirty, setJsonDirty] = useState<boolean>(false);
  const [skillDraft, setSkillDraft] = useState<string>('');
  const [skillDirty, setSkillDirty] = useState<boolean>(false);
  const [evalsDraft, setEvalsDraft] = useState<string>('');
  const [evalsDirty, setEvalsDirty] = useState<boolean>(false);

  const evalsStorageKey = `liate_agent_evals_${agentId}`;

  // Hydrate drafts when switching agent
  useEffect(() => {
    if (!agent) return;
    const base = toLiateJson(agent);
    const synced = applyRegistryToManifest(base, agentId, {
      mcpSources,
      skills,
      bindings,
    });
    setJsonDraft(JSON.stringify(synced, null, 2));
    setJsonDirty(false);

    try {
      const savedEvals = localStorage.getItem(evalsStorageKey);
      setEvalsDraft(savedEvals ?? getDefaultEvals(agent.name));
    } catch {
      setEvalsDraft(getDefaultEvals(agent.name));
    }
    setEvalsDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId]);

  // Keep selected skill valid and hydrated
  useEffect(() => {
    if (skills.length === 0) {
      setSelectedSkillId('');
      setSkillDraft('');
      setSkillDirty(false);
      return;
    }
    const match = skills.find((s) => s.id === selectedSkillId) || skills[0];
    if (match.id !== selectedSkillId) {
      setSelectedSkillId(match.id);
    }
    setSkillDraft(match.content);
    setSkillDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSkillId, skills.length]);

  const jsonCheck = useMemo(() => validateJson(jsonDraft), [jsonDraft]);
  const evalsCheck = useMemo(() => validateJsonl(evalsDraft), [evalsDraft]);

  const selectedSkill = skills.find((s) => s.id === selectedSkillId) || skills[0];
  const connectedMcpCount = mcpSources.filter((s) => s.connected).length;
  const enabledSkillCount = skills.filter((s) => s.enabled).length;

  const handleSyncRegistry = () => {
    if (!agent) return;
    let base: Record<string, any>;
    if (jsonCheck.ok) {
      base = jsonCheck.value;
    } else {
      base = toLiateJson(agent);
    }
    const synced = applyRegistryToManifest(base, agentId, {
      mcpSources,
      skills,
      bindings,
    });
    setJsonDraft(JSON.stringify(synced, null, 2));
    setJsonDirty(true);
    toast.success('Synced thin refs from Workspace Registry');
  };

  const handleCreateSkill = () => {
    const slug = `skill-${Date.now().toString().slice(-4)}`;
    const newSkill = {
      id: `skill-${Date.now()}`,
      slug,
      title: 'New Skill',
      summary: 'Reusable instruction workflow for this workspace.',
      path: `./skills/${slug}/SKILL.md`,
      content: `---\nname: ${slug}\ndescription: Custom workspace skill.\n---\n\n# New Skill\n\n- Add concise instructions here.\n`,
      enabled: true,
      source: 'local' as const,
    };
    addSkill(newSkill);
    setSelectedSkillId(newSkill.id);
    setSkillDraft(newSkill.content);
    setSkillDirty(false);
    toast.success(`Created ${newSkill.path}`);
  };

  const handleDeleteSkill = async (
    skill: (typeof skills)[number],
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    e.stopPropagation();
    removeSkill(skill.id);
    if (skill.path.startsWith('.liate/skills/')) {
      const slug = skill.slug || skill.path.replace(/^\.liate\/skills\//, '').replace(/\.md$/i, '');
      try {
        await studioFetch(`/api/skills/${encodeURIComponent(slug)}`, { method: 'DELETE' });
      } catch {
        // Keep local registry removal even if runtime is offline
      }
    }
    toast.success(`Removed ${skill.path}`);
  };

  const handleSave = async () => {
    if (!agent) return;

    if (fileTab === 'liate.json') {
      if (!jsonCheck.ok) {
        toast.error(`Cannot save invalid JSON: ${jsonCheck.error}`);
        return;
      }
      const nextManifest: Record<string, any> = {
        spec: 'liate/v1',
        ...jsonCheck.value,
      };
      updateAgentById(agentId, (prev) =>
        applyManifestToAgent(prev, nextManifest, {
          slug: prev.sourceSlug || prev.id,
          path: prev.manifestPath || './liate.json',
        })
      );
      await saveActiveAgent();
      setJsonDraft(JSON.stringify(nextManifest, null, 2));
      setJsonDirty(false);
      return;
    }

    if (fileTab === 'SKILL.md') {
      if (!selectedSkill) {
        handleCreateSkill();
        return;
      }
      updateSkill(selectedSkill.id, { content: skillDraft });
      setSkillDirty(false);
      toast.success(`Saved ${selectedSkill.path}`);
      return;
    }

    if (fileTab === 'evals.jsonl') {
      if (!evalsCheck.ok) {
        toast.error(`Invalid JSONL: ${evalsCheck.error}`);
        return;
      }
      try {
        localStorage.setItem(evalsStorageKey, evalsDraft);
      } catch {
        // ignore quota errors
      }
      setEvalsDirty(false);
      toast.success(`Saved evals.jsonl (${evalsCheck.count} rows)`);
    }
  };

  useHotkeys(
    'mod+s',
    (e) => {
      e.preventDefault();
      if (agent) void handleSave();
    },
    { enableOnFormTags: true },
    [agent, fileTab, jsonDraft, jsonCheck, skillDraft, selectedSkill, evalsDraft, evalsCheck]
  );

  const plainExtensions = useMemo(
    () => [plainTheme, syntaxHighlighting(oneDarkHighlightStyle), EditorView.lineWrapping],
    []
  );

  if (!activeTab || !agent) {
    return <StudioEmptyState />;
  }

  const isCurrentDirty =
    fileTab === 'liate.json' ? jsonDirty : fileTab === 'SKILL.md' ? skillDirty : evalsDirty;
  const saveBlocked =
    (fileTab === 'liate.json' && !jsonCheck.ok) || (fileTab === 'evals.jsonl' && !evalsCheck.ok);

  const fileTabs: Array<{ id: SpecFileTab; label: string; icon: typeof CodeIcon; dirty: boolean }> = [
    { id: 'liate.json', label: 'liate.json', icon: CodeIcon, dirty: jsonDirty },
    { id: 'SKILL.md', label: 'SKILL.md', icon: File02Icon, dirty: skillDirty },
    { id: 'evals.jsonl', label: 'evals.jsonl', icon: Database01Icon, dirty: evalsDirty },
  ];

  return (
    <div className="flex-1 flex flex-col h-full bg-ovl overflow-hidden">
      {/* Flat inline file strip — container-responsive, Save button always pinned */}
      <div className="h-8 px-3 border-b border-border/60 flex items-center justify-between gap-2 shrink-0 overflow-hidden select-none whitespace-nowrap">
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto overflow-y-hidden no-scrollbar">
          <DndContext sensors={tabSensors} collisionDetection={closestCenter} onDragEnd={handleSpecTabDragEnd}>
            <SortableContext items={tabOrder} strategy={horizontalListSortingStrategy}>
              <div className="flex items-center gap-1 shrink-0">
                {tabOrder.map((tabId) => {
                  const t = fileTabs.find((item) => item.id === tabId)!;
                  return (
                    <SortableSpecTab
                      key={t.id}
                      id={t.id}
                      label={t.label}
                      icon={t.icon}
                      active={fileTab === t.id}
                      dirty={t.dirty}
                      onSelect={() => setFileTab(t.id)}
                    />
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>
        </div>

        <div className="relative z-10 bg-ovl pl-1 flex items-center gap-1 shrink-0 whitespace-nowrap">
          <button
            type="button"
            onClick={() => openConfigSection('mcp')}
            title="Add MCP server"
            className="h-5.5 px-2 rounded hover:bg-element text-[11px] text-text-secondary hover:text-text-primary flex items-center gap-1 shrink-0 transition cursor-pointer focus:outline-none"
          >
            <HugeiconsIcon icon={PlusSignIcon} size={11} className="shrink-0" />
            <span className="hidden @[680px]:inline">Add MCP</span>
          </button>
          <button
            type="button"
            onClick={() => openProtocolTab('diff', `${agent.name} Diff`)}
            title="Diff"
            className="h-5.5 px-2 rounded hover:bg-element text-[11px] text-text-secondary hover:text-text-primary flex items-center gap-1 shrink-0 transition cursor-pointer focus:outline-none"
          >
            <HugeiconsIcon icon={GitCompareIcon} size={11} className="shrink-0" />
            <span className="hidden @[680px]:inline">Diff</span>
          </button>
          <button
            type="button"
            onClick={() => openOrFocusAgentView(agentId, 'agents-api')}
            title="Agents API"
            className="h-5.5 px-2 rounded hover:bg-element text-[11px] text-text-secondary hover:text-text-primary flex items-center gap-1 shrink-0 transition cursor-pointer focus:outline-none"
          >
            <HugeiconsIcon icon={ApiIcon} size={11} className="shrink-0" />
            <span className="hidden @[680px]:inline">Agents API</span>
          </button>

          {fileTab === 'liate.json' && (
            <button
              type="button"
              onClick={handleSyncRegistry}
              title="Refresh thin refs (T.mcp, A.skills, A.ui, I.identity, E.pay) from Workspace Registry"
              className="h-5.5 px-2 rounded hover:bg-element text-[11px] text-text-secondary hover:text-text-primary flex items-center gap-1 shrink-0 transition cursor-pointer focus:outline-none"
            >
              <HugeiconsIcon icon={RefreshIcon} size={11} className="shrink-0" />
              <span className="hidden @[680px]:inline">Sync</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saveBlocked}
            title={isCurrentDirty ? 'Save changes (Ctrl+S)' : 'Saved'}
            className={`h-5.5 px-2.5 rounded text-[11px] font-medium flex items-center gap-1 shrink-0 transition cursor-pointer focus:outline-none ${
              saveBlocked
                ? 'bg-element text-text-secondary cursor-not-allowed opacity-60'
                : 'bg-btn-primary hover:bg-btn-primary-hover text-btn-primary-text'
            }`}
          >
            <HugeiconsIcon icon={FloppyDiskIcon} size={11} className="shrink-0" />
            <span>{isCurrentDirty ? 'Save' : 'Saved'}</span>
          </button>
        </div>
      </div>

        {/* Optional Skill Selector Strip */}
        {fileTab === 'SKILL.md' && (
          <div className="px-3 py-1.5 border-b border-border/60 flex items-start justify-between gap-2 shrink-0 select-none">
            <div className="flex-1 min-w-0 flex items-center gap-1 flex-wrap">
              {skills.map((skill) => {
                const active = selectedSkill?.id === skill.id;
                return (
                  <div
                    key={skill.id}
                    onClick={() => {
                      setSelectedSkillId(skill.id);
                      setSkillDraft(skill.content);
                      setSkillDirty(false);
                      if (skill.path.startsWith('.liate/skills/')) {
                        const slug = skill.slug || skill.path.replace(/^\.liate\/skills\//, '').replace(/\.md$/i, '');
                        void studioFetch(`/api/skills/${encodeURIComponent(slug)}`)
                          .then((r) => (r.ok ? r.json() : null))
                          .then((data) => {
                            if (data?.ok && typeof data.content === 'string') {
                              setSkillDraft(data.content);
                              updateSkill(skill.id, { content: data.content });
                            }
                          })
                          .catch(() => {});
                      }
                    }}
                    className={`group h-5.5 pl-2 pr-1 rounded text-[11px] font-mono transition cursor-pointer flex items-center gap-1.5 ${
                      active
                        ? 'bg-element-hover text-text-primary'
                        : 'text-text-secondary hover:text-text-primary hover:bg-element'
                    }`}
                  >
                    <span>{skill.path}</span>
                    {!skill.enabled && (
                      <span className="text-[9.5px] text-text-secondary/60">off</span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => void handleDeleteSkill(skill, e)}
                      title={`Remove ${skill.path}`}
                      aria-label={`Remove ${skill.path}`}
                      className="w-3.5 h-3.5 rounded flex items-center justify-center text-text-secondary/70 hover:text-status-error hover:bg-black/10 transition cursor-pointer focus:outline-none shrink-0"
                    >
                      <HugeiconsIcon icon={Cancel01Icon} size={10} />
                    </button>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={handleCreateSkill}
              className="h-5.5 px-2 rounded hover:bg-element text-[11px] text-text-secondary hover:text-text-primary flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer focus:outline-none"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={11} />
              <span>New SKILL.md</span>
            </button>
          </div>
        )}

        {/* Flat Editor Surface — zero nested rounded card box */}
        <div className="flex-1 min-h-0 flex flex-col bg-ovl overflow-hidden">
          {fileTab === 'liate.json' && (
            <CodeEditor
              value={jsonDraft}
              onChange={(val) => {
                setJsonDraft(val);
                setJsonDirty(true);
              }}
              language="json"
              placeholder='{ "spec": "liate/v1" }'
            />
          )}

          {fileTab === 'SKILL.md' && (
            <MarkdownEditor
              value={skillDraft}
              onChange={(val) => {
                setSkillDraft(val);
                setSkillDirty(true);
              }}
              placeholder="Write YAML frontmatter and Markdown instructions..."
            />
          )}

          {fileTab === 'evals.jsonl' && (
            <CodeMirror
              className="w-full h-full flex-1 min-h-0 overflow-hidden"
              style={{ height: '100%', width: '100%' }}
              value={evalsDraft}
              onChange={(val) => {
                setEvalsDraft(val);
                setEvalsDirty(true);
              }}
              theme="none"
              extensions={plainExtensions}
              basicSetup={{
                lineNumbers: true,
                foldGutter: false,
                highlightActiveLine: false,
                highlightActiveLineGutter: false,
                bracketMatching: true,
              }}
              height="100%"
            />
          )}
        </div>

        {/* Inline Validation / Metadata Strip */}
        <div className="flex items-center justify-between gap-3 text-[11px] px-1 shrink-0 min-h-[20px]">
          <div className="flex items-center gap-2 min-w-0">
            {fileTab === 'liate.json' &&
              (jsonCheck.ok ? (
                <span className="flex items-center gap-1.5 text-text-secondary">
                  <HugeiconsIcon icon={CheckmarkCircle01Icon} size={12} className="text-status-success shrink-0" />
                  <span className="font-mono text-[10.5px]">
                    Valid JSON · spec: {String(jsonCheck.value.spec || 'liate/v1')}
                  </span>
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-status-error truncate">
                  <HugeiconsIcon icon={AlertCircleIcon} size={12} className="shrink-0" />
                  <span className="font-mono text-[10.5px] truncate">{jsonCheck.error}</span>
                </span>
              ))}

            {fileTab === 'SKILL.md' && (
              <span className="font-mono text-[10.5px] text-text-secondary truncate">
                {selectedSkill
                  ? `${selectedSkill.path} · stored in Workspace Registry`
                  : 'No SKILL.md yet — click New SKILL.md'}
              </span>
            )}

            {fileTab === 'evals.jsonl' &&
              (evalsCheck.ok ? (
                <span className="flex items-center gap-1.5 text-text-secondary">
                  <HugeiconsIcon icon={CheckmarkCircle01Icon} size={12} className="text-status-success shrink-0" />
                  <span className="font-mono text-[10.5px]">
                    Valid JSONL · {evalsCheck.count} eval row{evalsCheck.count === 1 ? '' : 's'}
                  </span>
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-status-error truncate">
                  <HugeiconsIcon icon={AlertCircleIcon} size={12} className="shrink-0" />
                  <span className="font-mono text-[10.5px] truncate">{evalsCheck.error}</span>
                </span>
              ))}
          </div>

          <div className="flex items-center gap-2 font-mono text-[10.5px] text-text-secondary/80 shrink-0 hidden sm:flex">
            <span>{connectedMcpCount} MCP</span>
            <span>·</span>
            <span>{enabledSkillCount} skill{enabledSkillCount === 1 ? '' : 's'}</span>
            <span>·</span>
            <span>Ctrl+S</span>
          </div>
        </div>
    </div>
  );
};

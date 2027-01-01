import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  useDismiss,
  useFloating,
  useInteractions,
  type VirtualElement,
} from '@floating-ui/react';
import { toast } from 'sonner';
import { useStudioStore } from '../../store/studioStore';
import { useWorkspaceRegistry } from '../../store/workspaceRegistry';
import { AgentAvatar } from '../ui/AgentAvatar';
import { InlineAgentBlock, InlineAgentNode } from './InlineAgentBlock';
import { StudioEmptyState } from '../ui/StudioEmptyState';
import { HugeiconsIcon } from '@hugeicons/react';
import Note01Icon from '@hugeicons/core-free-icons/Note01Icon';
import Heading02Icon from '@hugeicons/core-free-icons/Heading02Icon';
import LeftToRightListBulletIcon from '@hugeicons/core-free-icons/LeftToRightListBulletIcon';
import CheckListIcon from '@hugeicons/core-free-icons/CheckListIcon';
import LeftToRightBlockQuoteIcon from '@hugeicons/core-free-icons/LeftToRightBlockQuoteIcon';
import PlayIcon from '@hugeicons/core-free-icons/PlayIcon';
import Wrench01Icon from '@hugeicons/core-free-icons/Wrench01Icon';
import TestTube01Icon from '@hugeicons/core-free-icons/TestTube01Icon';
import Rocket01Icon from '@hugeicons/core-free-icons/Rocket01Icon';
import CpuIcon from '@hugeicons/core-free-icons/CpuIcon';
import Database01Icon from '@hugeicons/core-free-icons/Database01Icon';
import BotIcon from '@hugeicons/core-free-icons/BotIcon';
import McpServerIcon from '@hugeicons/core-free-icons/McpServerIcon';
import Key01Icon from '@hugeicons/core-free-icons/Key01Icon';
import FileBracesIcon from '@hugeicons/core-free-icons/FileBracesIcon';
import Loading03Icon from '@hugeicons/core-free-icons/Loading03Icon';

type SlashCommandId = 'note' | 'heading' | 'bullet' | 'checklist' | 'callout' | 'inline-run';

interface SlashCommandItem {
  id: SlashCommandId;
  label: string;
  description: string;
  icon: typeof Note01Icon;
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  { id: 'note', label: 'Text', description: 'Plain paragraph', icon: Note01Icon },
  { id: 'heading', label: 'Heading', description: 'Section heading', icon: Heading02Icon },
  { id: 'bullet', label: 'List', description: 'Bulleted list', icon: LeftToRightListBulletIcon },
  { id: 'checklist', label: 'Checklist', description: 'Simple task item', icon: CheckListIcon },
  { id: 'callout', label: 'Quote', description: 'Indented note', icon: LeftToRightBlockQuoteIcon },
  { id: 'inline-run', label: 'Run inline', description: 'Insert agent prompt at cursor', icon: PlayIcon },
];

type TriggerMode = 'slash' | 'mention' | null;

interface TriggerState {
  mode: TriggerMode;
  query: string;
  startPos: number;
  endPos: number;
}

const DEFAULT_HTML = `<p></p>`;

function loadPageHtml(storageKey: string): string {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return DEFAULT_HTML;
    if (raw.trim().startsWith('{')) {
      const parsed = JSON.parse(raw) as { html?: string; embeds?: Array<{ agentId: string; prompt?: string }> };
      let html = typeof parsed.html === 'string' ? parsed.html : DEFAULT_HTML;
      // Cleanly ignore old boilerplate default copy if user never customized it
      if (html.includes('Capture how people should use this agent')) {
        html = DEFAULT_HTML;
      }
      if (Array.isArray(parsed.embeds) && parsed.embeds.length > 0) {
        const nodes = parsed.embeds
          .map(
            (e) =>
              `<div data-inline-agent="true" data-agent-id="${String(e.agentId).replace(/"/g, '&quot;')}" data-prompt="${String(e.prompt || '').replace(/"/g, '&quot;')}"></div>`
          )
          .join('');
        html += nodes;
      }
      return html;
    }
    return raw;
  } catch {
    return DEFAULT_HTML;
  }
}

type AgentStage = 'Build' | 'Test' | 'Run' | 'Ship';

const AGENT_STAGES: Array<{ id: AgentStage; icon: typeof Wrench01Icon; desc: string }> = [
  { id: 'Build', icon: Wrench01Icon, desc: 'Design liate.json, prompt & tools' },
  { id: 'Test', icon: TestTube01Icon, desc: 'Verify evals & edge cases' },
  { id: 'Run', icon: PlayIcon, desc: 'Run live locally or in cloud' },
  { id: 'Ship', icon: Rocket01Icon, desc: 'Shipped & summonable with @' },
];

const STAGE_STORAGE_KEY = 'liate_agent_stage_v1';

function loadAgentStage(agentId: string, shipped: boolean): AgentStage {
  if (shipped) return 'Ship';
  try {
    const raw = localStorage.getItem(STAGE_STORAGE_KEY);
    if (!raw) return 'Build';
    const map = JSON.parse(raw) as Record<string, AgentStage>;
    const saved = map[agentId];
    return saved === 'Build' || saved === 'Test' || saved === 'Run' || saved === 'Ship'
      ? saved
      : 'Build';
  } catch {
    return 'Build';
  }
}

function saveAgentStage(agentId: string, stage: AgentStage) {
  try {
    const raw = localStorage.getItem(STAGE_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, AgentStage>) : {};
    map[agentId] = stage;
    localStorage.setItem(STAGE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export const AgentPage: React.FC = () => {
  const {
    tabs,
    activeTabId,
    agents,
    runHistory,
    renameAgent,
    setActiveAgentDescription,
    openOrFocusAgentView,
    openConfigSection,
  } = useStudioStore();

  const bindings = useWorkspaceRegistry((s) => s.bindings);
  const mcpSources = useWorkspaceRegistry((s) => s.mcpSources);
  const skills = useWorkspaceRegistry((s) => s.skills);
  const toggleShipped = useWorkspaceRegistry((s) => s.toggleShipped);
  const getBinding = useWorkspaceRegistry((s) => s.getBinding);

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const agentId = activeTab ? activeTab.sourceAgentId || activeTab.agent.id : '';
  const agent = activeTab
    ? agents.find((a) => a.id === agentId) || activeTab.agent
    : undefined;

  const storageKey = `liate_agent_page_${agentId}`;
  const binding = getBinding(agentId);
  const shipped = binding.shipped;

  const [titleDraft, setTitleDraft] = useState<string>(agent?.name || '');
  const [descDraft, setDescDraft] = useState<string>(agent?.description || '');
  const [stageMenuOpen, setStageMenuOpen] = useState(false);
  const [stage, setStage] = useState<AgentStage>(() => loadAgentStage(agentId, shipped));

  useEffect(() => {
    setStage(loadAgentStage(agentId, shipped));
  }, [agentId, shipped]);

  const stageMenu = useFloating({
    open: stageMenuOpen,
    onOpenChange: setStageMenuOpen,
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [offset(4), flip(), shift({ padding: 8 })],
  });
  const stageDismiss = useDismiss(stageMenu.context);
  const stageInteractions = useInteractions([stageDismiss]);
  const [trigger, setTrigger] = useState<TriggerState>({
    mode: null,
    query: '',
    startPos: 0,
    endPos: 0,
  });
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [editorEmpty, setEditorEmpty] = useState<boolean>(true);

  const shippedAgents = useMemo(
    () => agents.filter((a) => Boolean(bindings[a.id]?.shipped)),
    [agents, bindings]
  );

  const filteredSlash = useMemo(() => {
    const q = trigger.query.trim().toLowerCase();
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (c) => c.label.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
    );
  }, [trigger.query]);

  const filteredMentions = useMemo(() => {
    const q = trigger.query.trim().toLowerCase();
    if (!q) return shippedAgents;
    return shippedAgents.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.sourceSlug || '').toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
    );
  }, [shippedAgents, trigger.query]);

  const { refs, floatingStyles, context } = useFloating({
    open: trigger.mode !== null,
    onOpenChange: (nextOpen) => {
      if (!nextOpen) {
        setTrigger({ mode: null, query: '', startPos: 0, endPos: 0 });
      }
    },
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip(), shift({ padding: 12 })],
  });
  const dismiss = useDismiss(context);
  const { getFloatingProps } = useInteractions([dismiss]);

  useEffect(() => {
    if (!agent) return;
    setTitleDraft(agent.name);
    setDescDraft(agent.description || '');
  }, [agent?.id, agent?.name, agent?.description]);

  const triggerRef = useRef(trigger);
  triggerRef.current = trigger;
  const selectedIndexRef = useRef(selectedIndex);
  selectedIndexRef.current = selectedIndex;
  const filteredSlashRef = useRef(filteredSlash);
  filteredSlashRef.current = filteredSlash;
  const filteredMentionsRef = useRef(filteredMentions);
  filteredMentionsRef.current = filteredMentions;
  const applySlashRef = useRef<(cmd: SlashCommandItem) => void>(() => {});
  const applyMentionRef = useRef<(targetAgentId: string, label?: string) => void>(() => {});

  const editor = useEditor({
    extensions: [StarterKit, InlineAgentNode],
    content: agentId ? loadPageHtml(storageKey) : DEFAULT_HTML,
    onCreate: ({ editor: ed }) => {
      setEditorEmpty(ed.isEmpty);
    },
    editorProps: {
      attributes: {
        class:
          'focus:outline-none min-h-[260px] text-[14px] leading-[1.68] text-text-primary select-text [&_h1]:text-[22px] [&_h1]:font-semibold [&_h1]:tracking-tight [&_h1]:mt-5 [&_h1]:mb-2 [&_h2]:text-[16.5px] [&_h2]:font-semibold [&_h2]:mt-5 [&_h2]:mb-1.5 [&_h3]:text-[14.5px] [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-1 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-2.5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-2.5 [&_ol]:space-y-1 [&_code]:font-mono [&_code]:text-[12px] [&_code]:text-text-primary [&_pre]:bg-element [&_pre]:rounded-lg [&_pre]:px-3.5 [&_pre]:py-2.5 [&_pre]:font-mono [&_pre]:text-[12px] [&_pre]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-[#4a4a4a] [&_blockquote]:pl-3.5 [&_blockquote]:my-3 [&_blockquote]:font-handwriting [&_blockquote]:text-[20px] [&_blockquote]:leading-[1.4] [&_blockquote]:text-text-primary/85',
      },
      handleKeyDown: (_view, event) => {
        const cur = triggerRef.current;
        if (!cur.mode) return false;
        const listLen =
          cur.mode === 'slash'
            ? filteredSlashRef.current.length
            : filteredMentionsRef.current.length;

        if (event.key === 'Escape') {
          event.preventDefault();
          setTrigger({ mode: null, query: '', startPos: 0, endPos: 0 });
          return true;
        }
        if (listLen === 0) return false;

        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setSelectedIndex((i) => (i + 1) % listLen);
          return true;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSelectedIndex((i) => (i - 1 + listLen) % listLen);
          return true;
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          event.preventDefault();
          const idx = selectedIndexRef.current % listLen;
          if (cur.mode === 'slash') {
            applySlashRef.current(filteredSlashRef.current[idx]);
          } else {
            const target = filteredMentionsRef.current[idx];
            if (target) applyMentionRef.current(target.id, target.name);
          }
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (agentId) {
        try {
          localStorage.setItem(storageKey, ed.getHTML());
        } catch {
          // ignore storage quota errors
        }
      }
      setEditorEmpty(ed.isEmpty);
      const { from } = ed.state.selection;
      const before = ed.state.doc.textBetween(Math.max(0, from - 48), from, '\n', ' ');
      const match = before.match(/(?:^|\s)([/@])([a-zA-Z0-9_-]*)$/);
      if (match) {
        const symbol = match[1];
        const query = match[2];
        const startPos = from - query.length - 1;
        const coords = ed.view.coordsAtPos(from);
        const virtualEl: VirtualElement = {
          getBoundingClientRect: () => ({
            width: 0,
            height: Math.max(16, coords.bottom - coords.top),
            x: coords.left,
            y: coords.top,
            top: coords.top,
            right: coords.left,
            bottom: coords.bottom,
            left: coords.left,
          }),
        };
        refs.setPositionReference(virtualEl);
        setTrigger({
          mode: symbol === '/' ? 'slash' : 'mention',
          query,
          startPos,
          endPos: from,
        });
        setSelectedIndex(0);
      } else if (triggerRef.current.mode !== null) {
        setTrigger({ mode: null, query: '', startPos: 0, endPos: 0 });
      }
    },
  });

  useEffect(() => {
    if (!agentId || !editor) return;
    editor.commands.setContent(loadPageHtml(storageKey), { emitUpdate: false });
    setEditorEmpty(editor.isEmpty);
    setTrigger({ mode: null, query: '', startPos: 0, endPos: 0 });
  }, [agentId, storageKey, editor]);

  const insertInlineAgentAtCursor = useCallback(
    (targetAgentId: string, prompt = '') => {
      if (!editor) return;
      const cur = triggerRef.current;
      const chain = editor.chain().focus();
      if (cur.mode && cur.endPos > cur.startPos) {
        chain.deleteRange({ from: cur.startPos, to: cur.endPos });
      }
      chain
        .insertContent([
          { type: 'inlineAgent', attrs: { agentId: targetAgentId, prompt } },
          { type: 'paragraph' },
        ])
        .run();
      setTrigger({ mode: null, query: '', startPos: 0, endPos: 0 });
    },
    [editor]
  );

  const applySlashCommand = useCallback(
    (cmd: SlashCommandItem) => {
      if (!editor) return;
      const cur = triggerRef.current;
      if (cur.mode === 'slash' && cur.endPos > cur.startPos) {
        editor.chain().focus().deleteRange({ from: cur.startPos, to: cur.endPos }).run();
      } else {
        editor.chain().focus().run();
      }

      if (cmd.id === 'note') {
        editor.chain().focus().setParagraph().run();
      } else if (cmd.id === 'heading') {
        editor.chain().focus().toggleHeading({ level: 2 }).run();
      } else if (cmd.id === 'bullet') {
        editor.chain().focus().toggleBulletList().run();
      } else if (cmd.id === 'checklist') {
        editor.chain().focus().insertContent('<p>☐ </p>').run();
      } else if (cmd.id === 'callout') {
        editor.chain().focus().toggleBlockquote().run();
      } else if (cmd.id === 'inline-run') {
        insertInlineAgentAtCursor(agentId);
      }
      setTrigger({ mode: null, query: '', startPos: 0, endPos: 0 });
    },
    [agentId, editor, insertInlineAgentAtCursor]
  );
  applySlashRef.current = applySlashCommand;

  const applyMention = useCallback(
    (targetAgentId: string, label?: string) => {
      insertInlineAgentAtCursor(targetAgentId);
      toast.success(`Summoned @${label || targetAgentId}`);
    },
    [insertInlineAgentAtCursor]
  );
  applyMentionRef.current = applyMention;

  if (!activeTab || !agent) {
    return <StudioEmptyState />;
  }

  const avatarSeed = agent.sourceSlug || agent.id || agent.name;
  const shareSlug = agent.sourceSlug || agent.id;

  const mcpToolCount = mcpSources.reduce((acc, s) => acc + s.enabledTools.length, 0);
  const skillCount = skills.filter((s) => s.enabled).length;

  const commitTitle = () => {
    const clean = titleDraft.trim();
    if (!clean) {
      setTitleDraft(agent.name);
      return;
    }
    if (clean !== agent.name) {
      renameAgent(agentId, clean);
    }
  };

  const commitDescription = () => {
    if (descDraft !== (agent.description || '')) {
      setActiveAgentDescription(agentId, descDraft.trim());
    }
  };

  const handleToggleShipped = () => {
    toggleShipped(agentId);
    toast.success(
      shipped
        ? `${agent.name} moved to Draft`
        : `${agent.name} shipped — type @ anywhere to summon`
    );
  };

  const handleShare = () => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?agent=${encodeURIComponent(shareSlug)}`
        : `/@${shareSlug}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(url);
    }
    toast.success('Copied share link');
  };

  const handleSelectStage = (next: AgentStage) => {
    setStage(next);
    saveAgentStage(agentId, next);
    if (next === 'Ship' && !shipped) toggleShipped(agentId);
    if (next !== 'Ship' && shipped) toggleShipped(agentId);
    setStageMenuOpen(false);
    toast.success(
      next === 'Ship' ? `${agent.name} shipped — type @ to summon` : `${agent.name} set to ${next}`
    );
  };

  const currentStageMeta = AGENT_STAGES.find((s) => s.id === stage) || AGENT_STAGES[0];

  const rawA = ((agent.rawManifest?.A ?? agent.rawManifest?.agent) as Record<string, any>) || {};
  const rawI = ((agent.rawManifest?.I ?? agent.rawManifest?.integration) as Record<string, any>) || {};
  const rawE = ((agent.rawManifest?.E ?? agent.rawManifest?.environment) as Record<string, any>) || {};

  // L: AI Model
  const modelValue = agent.modelConfig?.model
    ? agent.modelConfig.model.split('/').pop()
    : 'Empty';

  // I: Integration (memory & knowledge)
  const memName = agent.integrationConfig?.memory || (typeof rawI.memory === 'string' ? rawI.memory : '');
  const knowledgeCount = Array.isArray(agent.integrationConfig?.knowledge)
    ? agent.integrationConfig.knowledge.length
    : Array.isArray(rawI.knowledge)
    ? rawI.knowledge.length
    : 0;
  const integrationParts = [
    memName ? `Memory: ${memName}` : '',
    knowledgeCount > 0 ? `${knowledgeCount} doc${knowledgeCount === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  const integrationValue = integrationParts.length > 0 ? integrationParts.join(' · ') : 'Empty';

  // A: Agent (version, intent, SKILL.md)
  const agentVersion = typeof rawA.version === 'string' ? rawA.version : '';
  const agentIntent =
    (typeof rawA.intent === 'string' && rawA.intent.trim()) ||
    (agent.identityConfig?.role && agent.identityConfig.role.trim()) ||
    '';
  const attachedSkillCount =
    agent.identityConfig?.skills?.length ||
    (Array.isArray(rawA.skills) ? rawA.skills.length : skillCount);
  const agentParts = [
    agentVersion ? `v${agentVersion.replace(/^v/i, '')}` : '',
    agentIntent,
    attachedSkillCount > 0 ? `${attachedSkillCount} SKILL.md` : '',
  ].filter(Boolean);
  const agentSummary = agentParts.length > 0 ? agentParts.join(' · ') : 'Empty';

  // T: Tools (MCP servers — resolve real name when manifest key is generic "tool")
  const rawT = agent.rawManifest?.T ?? agent.rawManifest?.tools;
  const isA2AAgent =
    rawA?.type === 'a2a' || Boolean(agent.sourceSlug?.startsWith('a2a:'));
  const mcpServers = agent.toolsConfig?.mcpServers || [];
  const resolvedToolNames = mcpServers.map((name) => {
    if (name.toLowerCase() !== 'tool' || !rawT || typeof rawT !== 'object' || Array.isArray(rawT)) {
      return name;
    }
    const def = (rawT as Record<string, any>)[name];
    if (def && typeof def === 'object') {
      if (Array.isArray(def.args) && typeof def.args[0] === 'string' && def.args[0].trim()) {
        return def.args[0].trim();
      }
      if (typeof def.url === 'string' && def.url.trim()) {
        try {
          return new URL(def.url).hostname;
        } catch {
          return def.url.trim();
        }
      }
      if (typeof def.command === 'string' && def.command.trim()) {
        return def.command.trim();
      }
    }
    return name;
  });
  const toolsSummary = isA2AAgent
    ? 'Remote A2A'
    : resolvedToolNames.length > 0
    ? resolvedToolNames.join(', ')
    : mcpToolCount > 0
    ? `${mcpToolCount} MCP tool${mcpToolCount === 1 ? '' : 's'}`
    : 'Empty';

  const manifestFileLabel =
    agent.sourceSlug && agent.sourceSlug.endsWith('.json')
      ? agent.sourceSlug.split('/').pop() || 'liate.json'
      : isA2AAgent
      ? `${shareSlug}.json`
      : 'liate.json';

  // E: Environment (API key & $VAR names only — never raw values)
  const envKeyNames = Array.from(
    new Set([
      ...Object.keys(agent.executionConfig?.envVars || {}),
      ...Object.keys(rawE).filter((k) => /KEY|TOKEN|SECRET|API/i.test(k)),
    ])
  );
  const rawSpecText = JSON.stringify(agent.rawManifest || {});
  for (const m of rawSpecText.matchAll(/\$([A-Z_][A-Z0-9_]{2,})/g)) {
    if (!envKeyNames.includes(m[1])) envKeyNames.push(m[1]);
  }
  const envSummary = envKeyNames.length > 0 ? envKeyNames.map((k) => `$${k}`).join(', ') : 'Empty';

  return (
    <div className="flex-1 h-full overflow-y-auto bg-ovl">
      <div className="w-full max-w-3xl mx-auto px-10 py-10 space-y-6">
        {/* Exact Notion-style Title + 2-column L·I·A·T·E Properties block */}
        <header className="space-y-4 pb-5 border-b border-border/50">
          <div className="space-y-2.5">
            <AgentAvatar
              seed={avatarSeed}
              size={36}
              rounded="full"
              title={agent.name}
              className="shrink-0"
            />
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              placeholder="Untitled agent"
              aria-label="Agent title"
              className="w-full bg-transparent text-[32px] font-bold tracking-tight leading-tight text-text-primary placeholder:text-text-secondary/40 focus:outline-none"
            />
          </div>

          <div className="space-y-0.5 text-[13px]">
            {/* Status (ADE lifecycle: Build / Test / Run / Ship) */}
            <div className="h-7 flex items-center gap-2">
              <span className="w-32 shrink-0 flex items-center gap-2 text-text-secondary/80 select-none">
                <HugeiconsIcon icon={Loading03Icon} size={14} className="shrink-0" />
                <span>Status</span>
              </span>
              <button
                ref={stageMenu.refs.setReference}
                type="button"
                {...stageInteractions.getReferenceProps({
                  onClick: () => setStageMenuOpen((v) => !v),
                })}
                title="Change agent lifecycle status"
                className="h-5.5 px-2 rounded bg-element hover:bg-element-hover flex items-center gap-1.5 text-[12px] text-text-primary transition cursor-pointer focus:outline-none"
              >
                <HugeiconsIcon icon={currentStageMeta.icon} size={12} className="text-text-secondary shrink-0" />
                <span>{stage}</span>
              </button>
              {stageMenuOpen && (
                <FloatingPortal>
                  <div
                    ref={stageMenu.refs.setFloating}
                    style={stageMenu.floatingStyles}
                    {...stageInteractions.getFloatingProps()}
                    className="w-52 bg-panel border border-border rounded-lg p-1 shadow-xl z-[100] flex flex-col gap-0.5 select-none"
                  >
                    {AGENT_STAGES.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectStage(opt.id)}
                        className={`w-full px-2 py-1.5 rounded-md flex items-start gap-2 text-left transition cursor-pointer focus:outline-none ${
                          opt.id === stage
                            ? 'bg-element-hover text-text-primary'
                            : 'text-text-secondary hover:bg-element hover:text-text-primary'
                        }`}
                      >
                        <HugeiconsIcon icon={opt.icon} size={13} className="mt-0.5 text-text-secondary shrink-0" />
                        <span className="min-w-0">
                          <span className="block text-[12px] font-medium leading-tight text-text-primary">
                            {opt.id}
                          </span>
                          <span className="block text-[10px] text-text-secondary leading-tight">
                            {opt.desc}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </FloatingPortal>
              )}
            </div>

            {/* L — AI Model */}
            <div className="h-7 flex items-center gap-2">
              <span className="w-32 shrink-0 flex items-center gap-2 text-text-secondary/80 select-none">
                <HugeiconsIcon icon={CpuIcon} size={14} className="shrink-0" />
                <span>AI Model</span>
              </span>
              <button
                type="button"
                onClick={() => openConfigSection('models')}
                className={`h-5.5 px-1.5 -ml-1.5 rounded hover:bg-element text-[12.5px] font-mono transition cursor-pointer focus:outline-none truncate max-w-full ${
                  modelValue === 'Empty' ? 'text-text-secondary/50' : 'text-text-primary'
                }`}
              >
                {modelValue}
              </button>
            </div>

            {/* I — Integration (memory) */}
            <div className="h-7 flex items-center gap-2">
              <span className="w-32 shrink-0 flex items-center gap-2 text-text-secondary/80 select-none">
                <HugeiconsIcon icon={Database01Icon} size={14} className="shrink-0" />
                <span>Integration</span>
              </span>
              <button
                type="button"
                onClick={() => openConfigSection('memory')}
                className={`h-5.5 px-1.5 -ml-1.5 rounded hover:bg-element text-[12.5px] transition cursor-pointer focus:outline-none truncate max-w-full ${
                  integrationValue === 'Empty' ? 'text-text-secondary/50' : 'text-text-primary'
                }`}
              >
                {integrationValue}
              </button>
            </div>

            {/* A — Agent (version, intent, SKILL.md) */}
            <div className="h-7 flex items-center gap-2">
              <span className="w-32 shrink-0 flex items-center gap-2 text-text-secondary/80 select-none">
                <HugeiconsIcon icon={BotIcon} size={14} className="shrink-0" />
                <span>Agent</span>
              </span>
              <button
                type="button"
                onClick={() => openConfigSection('skills')}
                className={`h-5.5 px-1.5 -ml-1.5 rounded hover:bg-element text-[12.5px] transition cursor-pointer focus:outline-none truncate max-w-full ${
                  agentSummary === 'Empty' ? 'text-text-secondary/50' : 'text-text-primary'
                }`}
              >
                {agentSummary}
              </button>
            </div>

            {/* T — Tools (MCP servers) */}
            <div className="h-7 flex items-center gap-2">
              <span className="w-32 shrink-0 flex items-center gap-2 text-text-secondary/80 select-none">
                <HugeiconsIcon icon={McpServerIcon} size={14} className="shrink-0" />
                <span>Tools</span>
              </span>
              <button
                type="button"
                onClick={() => openConfigSection('mcp')}
                className={`h-5.5 px-1.5 -ml-1.5 rounded hover:bg-element text-[12.5px] font-mono transition cursor-pointer focus:outline-none truncate max-w-full ${
                  toolsSummary === 'Empty' ? 'text-text-secondary/50' : 'text-text-primary'
                }`}
              >
                {toolsSummary}
              </button>
            </div>

            {/* E — Environment (API key / variables) */}
            <div className="h-7 flex items-center gap-2">
              <span className="w-32 shrink-0 flex items-center gap-2 text-text-secondary/80 select-none">
                <HugeiconsIcon icon={Key01Icon} size={14} className="shrink-0" />
                <span>Environment</span>
              </span>
              <button
                type="button"
                onClick={() => openConfigSection('env')}
                className={`h-5.5 px-1.5 -ml-1.5 rounded hover:bg-element text-[12.5px] font-mono transition cursor-pointer focus:outline-none truncate max-w-full ${
                  envSummary === 'Empty' ? 'text-text-secondary/50' : 'text-text-primary'
                }`}
              >
                {envSummary}
              </button>
            </div>

            {/* Quiet link to raw liate.json */}
            <div className="h-7 flex items-center">
              <button
                type="button"
                onClick={() => openOrFocusAgentView(agentId, 'agent-spec')}
                className="flex items-center gap-2 text-[12.5px] text-text-secondary/65 hover:text-text-primary transition cursor-pointer focus:outline-none"
              >
                <HugeiconsIcon icon={FileBracesIcon} size={14} className="shrink-0" />
                <span>Open {manifestFileLabel}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Hero: True inline zero-box prompt directly on the page */}
        <section aria-label="Ask agent" className="pt-2">
          <InlineAgentBlock
            key={agentId}
            agentId={agentId}
            hideHeader
            placeholder={`Ask ${agent.name} anything…`}
          />
        </section>

        {/* Open inline canvas: notes + / commands + @agent directly at cursor */}
        <section className="pt-1 relative">
          <div
            onClick={() => {
              if (editor && editor.isEmpty) editor.commands.focus();
            }}
            className="relative"
          >
            {editor && editorEmpty && (
              <div className="pointer-events-none absolute top-0 left-0 text-[14px] text-text-secondary/35 select-none">
                Write notes, type / for options, or @ to summon a shipped agent inline…
              </div>
            )}
            <EditorContent editor={editor} />
          </div>
        </section>
      </div>

      {/* Borderless floating / or @ menu */}
      {trigger.mode && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            {...getFloatingProps()}
            className="w-60 max-h-60 overflow-y-auto bg-[#262626] rounded-lg p-1 shadow-xl space-y-0.5 z-[100] select-none focus:outline-none"
          >
            {trigger.mode === 'slash' ? (
              filteredSlash.length > 0 ? (
                filteredSlash.map((cmd, idx) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applySlashCommand(cmd)}
                    className={`w-full h-8 shrink-0 px-2 rounded-md flex items-center gap-2 text-left transition cursor-pointer focus:outline-none ${
                      idx === selectedIndex ? 'bg-[#343434]' : 'hover:bg-[#2e2e2e]'
                    }`}
                  >
                    <HugeiconsIcon
                      icon={cmd.icon}
                      size={13}
                      className="text-text-secondary shrink-0"
                    />
                    <span className="text-[12px] text-text-primary truncate">{cmd.label}</span>
                  </button>
                ))
              ) : (
                <div className="px-2 py-2 text-[11.5px] text-text-secondary">No matches</div>
              )
            ) : filteredMentions.length > 0 ? (
              filteredMentions.map((target, idx) => (
                <button
                  key={target.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyMention(target.id, target.name)}
                  className={`w-full h-8 shrink-0 px-2 rounded-md flex items-center gap-2 text-left transition cursor-pointer focus:outline-none ${
                    idx === selectedIndex ? 'bg-[#343434]' : 'hover:bg-[#2e2e2e]'
                  }`}
                >
                  <AgentAvatar
                    seed={target.sourceSlug || target.id || target.name}
                    size={18}
                    rounded="full"
                    title={target.name}
                  />
                  <span className="text-[12px] text-text-primary truncate">{target.name}</span>
                </button>
              ))
            ) : (
              <div className="px-2 py-2 space-y-1.5">
                <div className="text-[11.5px] text-text-secondary">No shipped agents yet.</div>
                {!shipped && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      toggleShipped(agentId);
                      applyMention(agentId, agent.name);
                    }}
                    className="w-full h-7 shrink-0 px-2 rounded bg-[#EDEDED] hover:bg-white text-[#141414] text-[11px] font-semibold cursor-pointer"
                  >
                    Ship & summon {agent.name}
                  </button>
                )}
              </div>
            )}
          </div>
        </FloatingPortal>
      )}
    </div>
  );
};

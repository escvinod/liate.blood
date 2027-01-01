import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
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
import { InlineAgentNode } from '../agent/InlineAgentBlock';
import { HugeiconsIcon } from '@hugeicons/react';
import AtIcon from '@hugeicons/core-free-icons/AtIcon';
import Copy01Icon from '@hugeicons/core-free-icons/Copy01Icon';

interface DocEditorProps {
  docId: string;
}

const DEFAULT_HTML = `<h2>Notes</h2>
<p>Type <code>@</code> anywhere to summon a shipped agent inline right at your cursor.</p>`;

export const DocEditor: React.FC<DocEditorProps> = ({ docId }) => {
  const storageKey = `liate_studio_doc_${docId}`;

  const agents = useStudioStore((s) => s.agents);
  const bindings = useWorkspaceRegistry((s) => s.bindings);

  const shippedAgents = useMemo(
    () => agents.filter((a) => Boolean(bindings[a.id]?.shipped)),
    [agents, bindings]
  );

  const [mentionState, setMentionState] = useState<{
    open: boolean;
    query: string;
    startPos: number;
    endPos: number;
  }>({ open: false, query: '', startPos: 0, endPos: 0 });
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const filteredAgents = useMemo(() => {
    const q = mentionState.query.trim().toLowerCase();
    if (!q) return shippedAgents;
    return shippedAgents.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.sourceSlug || '').toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
    );
  }, [shippedAgents, mentionState.query]);

  const { refs, floatingStyles, context } = useFloating({
    open: mentionState.open,
    onOpenChange: (nextOpen) => {
      if (!nextOpen) {
        setMentionState({ open: false, query: '', startPos: 0, endPos: 0 });
      }
    },
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [offset(6), flip(), shift({ padding: 12 })],
  });
  const dismiss = useDismiss(context);
  const { getFloatingProps } = useInteractions([dismiss]);

  const mentionRef = useRef(mentionState);
  mentionRef.current = mentionState;
  const filteredRef = useRef(filteredAgents);
  filteredRef.current = filteredAgents;
  const selectedRef = useRef(selectedIndex);
  selectedRef.current = selectedIndex;
  const selectMentionRef = useRef<(agentId: string, name: string) => void>(() => {});

  const editor = useEditor({
    extensions: [StarterKit, InlineAgentNode],
    content: (() => {
      try {
        return localStorage.getItem(storageKey) || DEFAULT_HTML;
      } catch {
        return DEFAULT_HTML;
      }
    })(),
    editorProps: {
      attributes: {
        class:
          'focus:outline-none min-h-[280px] text-[14px] leading-[1.68] text-text-primary select-text [&_h1]:text-[22px] [&_h1]:font-semibold [&_h1]:mb-2 [&_h2]:text-[16.5px] [&_h2]:font-semibold [&_h2]:mt-5 [&_h2]:mb-1.5 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-2.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-2.5 [&_code]:font-mono [&_code]:text-[12px] [&_code]:text-[#EDEDED] [&_pre]:border-l [&_pre]:border-[#303030] [&_pre]:pl-3 [&_pre]:py-1 [&_pre]:font-mono [&_pre]:text-[12px] [&_blockquote]:border-l [&_blockquote]:border-[#353535] [&_blockquote]:pl-3.5 [&_blockquote]:text-text-secondary',
      },
      handleKeyDown: (_view, event) => {
        if (!mentionRef.current.open) return false;
        const list = filteredRef.current;

        if (event.key === 'Escape') {
          event.preventDefault();
          setMentionState({ open: false, query: '', startPos: 0, endPos: 0 });
          return true;
        }
        if (list.length === 0) return false;

        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setSelectedIndex((i) => (i + 1) % list.length);
          return true;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSelectedIndex((i) => (i - 1 + list.length) % list.length);
          return true;
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          event.preventDefault();
          const chosen = list[selectedRef.current % list.length];
          if (chosen) selectMentionRef.current(chosen.id, chosen.name);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      try {
        localStorage.setItem(storageKey, ed.getHTML());
      } catch {
        // ignore quota errors
      }
      const { from } = ed.state.selection;
      const before = ed.state.doc.textBetween(Math.max(0, from - 48), from, '\n', ' ');
      const match = before.match(/(?:^|\s)@([a-zA-Z0-9_-]*)$/);
      if (match) {
        const query = match[1];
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
        setMentionState({ open: true, query, startPos, endPos: from });
        setSelectedIndex(0);
      } else if (mentionRef.current.open) {
        setMentionState({ open: false, query: '', startPos: 0, endPos: 0 });
      }
    },
  });

  useEffect(() => {
    if (!editor) return;
    try {
      const saved = localStorage.getItem(storageKey);
      editor.commands.setContent(saved || DEFAULT_HTML, { emitUpdate: false });
    } catch {
      // ignore
    }
    setMentionState({ open: false, query: '', startPos: 0, endPos: 0 });
  }, [docId, editor, storageKey]);

  const insertInlineAgent = useCallback(
    (agentId: string, name: string) => {
      if (!editor) return;
      const chain = editor.chain().focus();
      if (mentionRef.current.open && mentionRef.current.endPos > mentionRef.current.startPos) {
        chain.deleteRange({ from: mentionRef.current.startPos, to: mentionRef.current.endPos });
      }
      chain
        .insertContent([
          { type: 'inlineAgent', attrs: { agentId, prompt: '' } },
          { type: 'paragraph' },
        ])
        .run();
      setMentionState({ open: false, query: '', startPos: 0, endPos: 0 });
      toast.success(`Summoned @${name}`);
    },
    [editor]
  );
  selectMentionRef.current = insertInlineAgent;

  const btn = (label: string, active: boolean, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      className={`h-6 px-2 rounded text-[11px] font-medium transition cursor-pointer focus:outline-none ${
        active
          ? 'bg-[#EDEDED] text-[#141414]'
          : 'text-text-secondary hover:text-text-primary hover:bg-[#262626]'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex-1 flex flex-col h-full bg-ovl overflow-hidden">
      <div className="h-9 px-4 border-b border-[#262626] flex items-center justify-between gap-2 shrink-0 select-none">
        <div className="flex items-center gap-0.5 flex-wrap">
          {editor && (
            <>
              {btn('B', editor.isActive('bold'), () => editor.chain().focus().toggleBold().run())}
              {btn('I', editor.isActive('italic'), () =>
                editor.chain().focus().toggleItalic().run()
              )}
              {btn('H2', editor.isActive('heading', { level: 2 }), () =>
                editor.chain().focus().toggleHeading({ level: 2 }).run()
              )}
              {btn('List', editor.isActive('bulletList'), () =>
                editor.chain().focus().toggleBulletList().run()
              )}
              {btn('Code', editor.isActive('codeBlock'), () =>
                editor.chain().focus().toggleCodeBlock().run()
              )}
              {btn('Quote', editor.isActive('blockquote'), () =>
                editor.chain().focus().toggleBlockquote().run()
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              refs.setPositionReference(e.currentTarget);
              setMentionState((prev) => ({
                open: !prev.open,
                query: '',
                startPos: 0,
                endPos: 0,
              }));
              setSelectedIndex(0);
            }}
            className="h-6 px-2 rounded text-[11px] text-text-secondary hover:text-text-primary hover:bg-[#262626] flex items-center gap-1 transition cursor-pointer focus:outline-none"
          >
            <HugeiconsIcon icon={AtIcon} size={11} />
            <span>Agent</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!editor) return;
              void navigator.clipboard.writeText(editor.getText());
              toast.success('Copied text');
            }}
            className="h-6 px-2 rounded text-[11px] text-text-secondary hover:text-text-primary hover:bg-[#262626] flex items-center gap-1 transition cursor-pointer focus:outline-none"
          >
            <HugeiconsIcon icon={Copy01Icon} size={11} />
            <span>Copy</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-8 py-8">
        <div className="w-full">
          <EditorContent editor={editor} />
        </div>
      </div>

      {mentionState.open && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            {...getFloatingProps()}
            className="w-60 max-h-60 overflow-y-auto bg-[#262626] rounded-lg p-1 shadow-xl space-y-0.5 z-[100] select-none focus:outline-none"
          >
            {filteredAgents.length > 0 ? (
              filteredAgents.map((agent, idx) => (
                <button
                  key={agent.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertInlineAgent(agent.id, agent.name)}
                  className={`w-full h-8 shrink-0 px-2 rounded-md flex items-center gap-2 text-left transition cursor-pointer focus:outline-none ${
                    idx === selectedIndex ? 'bg-[#343434]' : 'hover:bg-[#2e2e2e]'
                  }`}
                >
                  <AgentAvatar
                    seed={agent.sourceSlug || agent.id || agent.name}
                    size={18}
                    rounded="full"
                    title={agent.name}
                  />
                  <span className="text-[12px] text-text-primary truncate">{agent.name}</span>
                </button>
              ))
            ) : (
              <div className="px-2 py-2 text-[11.5px] text-text-secondary">
                No shipped agents yet. Ship an agent on its Agent Page to summon it here.
              </div>
            )}
          </div>
        </FloatingPortal>
      )}
    </div>
  );
};

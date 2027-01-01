import React, { useState, useRef, useMemo } from 'react';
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
import { Node, mergeAttributes } from '@tiptap/core';
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { Streamdown } from 'streamdown';
import 'streamdown/styles.css';
import { toLiateJson, useStudioStore } from '../../store/studioStore';
import { defaultLapiClient, type RunStep } from '../../lib/lapiClient';
import { studioFetch } from '../../lib/studioAdapter';
import { AgentAvatar } from '../ui/AgentAvatar';
import {
  SketchResponseFrame,
  SKETCH_STYLES,
  type SketchStyle,
} from './SketchResponseFrame';
import { HugeiconsIcon } from '@hugeicons/react';
import ArrowRight01Icon from '@hugeicons/core-free-icons/ArrowRight01Icon';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import CornerDownLeftIcon from '@hugeicons/core-free-icons/CornerDownLeftIcon';
import BrushIcon from '@hugeicons/core-free-icons/BrushIcon';
import PinIcon from '@hugeicons/core-free-icons/PinIcon';
import PinOffIcon from '@hugeicons/core-free-icons/PinOffIcon';
import Delete02Icon from '@hugeicons/core-free-icons/Delete02Icon';
import DragDropVerticalIcon from '@hugeicons/core-free-icons/DragDropVerticalIcon';

export interface InlineAgentBlockProps {
  agentId: string;
  initialPrompt?: string;
  compact?: boolean;
  hideHeader?: boolean;
  onRemove?: () => void;
  onPromptChange?: (value: string) => void;
  className?: string;
  placeholder?: string;
}

interface InlineRunResult {
  isRunning: boolean;
  output: string;
  rawJson?: string;
  steps: RunStep[];
  latencyMs?: number;
  error?: string;
  tokenStats?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

const INITIAL_RUN: InlineRunResult = {
  isRunning: false,
  output: '',
  steps: [],
};

// Per-agent prompt/run cache so switching tabs keeps each agent's own output isolated
const inlineAgentCache = new Map<string, { prompt: string; run: InlineRunResult }>();
const a2aContextCache = new Map<string, string>();

interface PinnedResponseItem {
  id: string;
  prompt: string;
  output: string;
  latencyMs?: number;
  toolNames: string[];
  noteMode: boolean;
  sketchMode: boolean;
  sketchStyle: SketchStyle;
  pinnedAt: number;
}

function pinnedStorageKey(agentId: string): string {
  return `liate_pinned_responses_v1_${agentId}`;
}

function loadPinnedResponses(agentId: string): PinnedResponseItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(pinnedStorageKey(agentId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PinnedResponseItem[]) : [];
  } catch {
    return [];
  }
}

function savePinnedResponses(agentId: string, items: PinnedResponseItem[]) {
  try {
    localStorage.setItem(pinnedStorageKey(agentId), JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function nextSketchStyle(current: SketchStyle): SketchStyle {
  const idx = SKETCH_STYLES.findIndex((s) => s.id === current);
  return SKETCH_STYLES[(idx + 1) % SKETCH_STYLES.length].id;
}

const SortablePinnedResponse: React.FC<{
  item: PinnedResponseItem;
  onToggleNote: () => void;
  onToggleSketch: () => void;
  onCycleSketchStyle: () => void;
  onRemove: () => void;
}> = ({ item, onToggleNote, onToggleSketch, onCycleSketchStyle, onRemove }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });
  const style: React.CSSProperties = {
    transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined,
    transition,
    zIndex: isDragging ? 30 : undefined,
    position: isDragging ? 'relative' : undefined,
    opacity: isDragging ? 0.88 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group/pin py-2.5 border-b border-border/50 space-y-1.5 ${
        isDragging ? 'bg-element/60 rounded px-2 -mx-2' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            {...attributes}
            {...listeners}
            title="Drag to reorder pinned response"
            className="w-4 h-5 flex items-center justify-center rounded text-text-secondary/50 group-hover/pin:text-text-primary cursor-grab active:cursor-grabbing touch-none shrink-0"
          >
            <HugeiconsIcon icon={DragDropVerticalIcon} size={12} />
          </span>
          <HugeiconsIcon icon={PinIcon} size={11} className="text-text-secondary/80 shrink-0" />
          <span className="text-[12px] font-medium text-text-primary/85 truncate">
            {item.prompt || 'Pinned response'}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[10.5px] font-mono text-text-secondary/65 shrink-0">
          {item.latencyMs !== undefined && <span>{item.latencyMs}ms</span>}
          <button
            type="button"
            onClick={onToggleNote}
            title="Toggle handwritten note style"
            className={`cursor-pointer transition focus:outline-none ${
              item.noteMode
                ? 'text-text-primary font-handwriting text-[14px] leading-none'
                : 'hover:text-text-primary'
            }`}
          >
            Note
          </button>
          <button
            type="button"
            onClick={onToggleSketch}
            title="Toggle roughjs sketch rendering"
            className={`inline-flex items-center gap-0.5 cursor-pointer transition focus:outline-none ${
              item.sketchMode ? 'text-text-primary font-medium' : 'hover:text-text-primary'
            }`}
          >
            <HugeiconsIcon icon={BrushIcon} size={10} />
            <span>Sketch</span>
          </button>
          {item.sketchMode && (
            <button
              type="button"
              onClick={onCycleSketchStyle}
              title="Cycle brush style"
              className="px-1 py-px rounded bg-element text-text-primary text-[9.5px] hover:bg-element-hover cursor-pointer"
            >
              {SKETCH_STYLES.find((s) => s.id === item.sketchStyle)?.label || item.sketchStyle}
            </button>
          )}
          <button
            type="button"
            onClick={onRemove}
            title="Unpin and remove"
            className="p-0.5 text-text-secondary/60 hover:text-status-error transition cursor-pointer focus:outline-none"
          >
            <HugeiconsIcon icon={PinOffIcon} size={11} />
          </button>
        </div>
      </div>

      <SketchResponseFrame
        active={item.sketchMode}
        style={item.sketchStyle}
        contentKey={`${item.id}-${item.noteMode}-${item.output.length}`}
      >
        <div
          className={`liate-prose select-text pl-5 text-[13px] leading-[1.65] text-text-primary/95 [&_pre]:m-0 [&_pre]:overflow-x-auto [&_code]:font-mono [&_code]:text-[12px] [&_p]:mb-1.5 [&_p:last-child]:mb-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:text-[15.5px] [&_h1]:font-semibold [&_h2]:text-[14.5px] [&_h2]:font-semibold [&_h3]:text-[13px] [&_h3]:font-semibold [&_a]:underline [&_a]:text-text-primary ${
            item.noteMode ? 'liate-handwriting-mode' : ''
          }`}
        >
          <Streamdown mode="static">{item.output}</Streamdown>
        </div>
      </SketchResponseFrame>
    </div>
  );
};

export const InlineAgentBlock: React.FC<InlineAgentBlockProps> = ({
  agentId,
  initialPrompt = '',
  compact = false,
  hideHeader = false,
  onRemove,
  onPromptChange,
  className = '',
  placeholder,
}) => {
  const agents = useStudioStore((s) => s.agents);
  const tabs = useStudioStore((s) => s.tabs);
  const runtimeStatus = useStudioStore((s) => s.runtimeStatus);
  const runtimeKeys = useStudioStore((s) => s.runtimeKeys);
  const openOrFocusAgentView = useStudioStore((s) => s.openOrFocusAgentView);

  const agent = useMemo(
    () =>
      agents.find((a) => a.id === agentId) ||
      tabs.find((t) => t.sourceAgentId === agentId || t.agent.id === agentId)?.agent,
    [agents, tabs, agentId]
  );

  const cached = !compact ? inlineAgentCache.get(agentId) : undefined;
  const [prompt, setPrompt] = useState<string>(cached?.prompt ?? initialPrompt);
  const [run, setRun] = useState<InlineRunResult>(cached?.run ?? INITIAL_RUN);
  const [showTrace, setShowTrace] = useState<boolean>(false);
  const [handwritingMode, setHandwritingMode] = useState<boolean>(false);
  const [sketchMode, setSketchMode] = useState<boolean>(false);
  const [sketchStyle, setSketchStyle] = useState<SketchStyle>('underline');
  const [pinnedItems, setPinnedItems] = useState<PinnedResponseItem[]>(() =>
    compact ? [] : loadPinnedResponses(agentId)
  );
  const pinSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } })
  );
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const updatePinned = (updater: (prev: PinnedResponseItem[]) => PinnedResponseItem[]) => {
    setPinnedItems((prev) => {
      const next = updater(prev);
      savePinnedResponses(agentId, next);
      return next;
    });
  };

  const handlePinCurrent = () => {
    if (!run.output) return;
    const item: PinnedResponseItem = {
      id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      prompt: prompt.trim() || `Ask ${agent?.name || 'agent'}`,
      output: run.output,
      latencyMs: run.latencyMs,
      toolNames,
      noteMode: handwritingMode,
      sketchMode,
      sketchStyle,
      pinnedAt: Date.now(),
    };
    updatePinned((prev) => [item, ...prev]);
  };

  const handleClearResponse = () => {
    setRun(INITIAL_RUN);
    setShowTrace(false);
    if (!compact) inlineAgentCache.set(agentId, { prompt, run: INITIAL_RUN });
  };

  const handlePinnedDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    updatePinned((prev) => {
      const oldIdx = prev.findIndex((p) => p.id === active.id);
      const newIdx = prev.findIndex((p) => p.id === over.id);
      if (oldIdx < 0 || newIdx < 0) return prev;
      return arrayMove(prev, oldIdx, newIdx);
    });
  };

  const saveCache = (nextPrompt: string, nextRun: InlineRunResult) => {
    if (!compact) inlineAgentCache.set(agentId, { prompt: nextPrompt, run: nextRun });
  };

  if (!agent) {
    return (
      <div
        className={`py-2 flex items-center justify-between gap-2 text-[12px] text-text-secondary/70 border-b border-[#282828] ${className}`}
      >
        <span>Referenced agent not found ({agentId}).</span>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            title="Remove"
            className="p-1 text-text-secondary/60 hover:text-text-primary transition cursor-pointer focus:outline-none"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={12} />
          </button>
        )}
      </div>
    );
  }

  const rawA = (agent.rawManifest?.A ?? agent.rawManifest?.agent) as Record<string, any> | undefined;
  const isA2AAgent =
    rawA?.type === 'a2a' ||
    Boolean(agent.sourceSlug?.startsWith('a2a:')) ||
    (/^https?:\/\//i.test(agent.endpoint || '') &&
      /\/(a2a|v1\/message:send)$/i.test(agent.endpoint || ''));
  const a2aEndpointUrl = String(rawA?.url || agent.endpoint || '');

  const avatarSeed = agent.sourceSlug || agent.id || agent.name;
  const toolNames = Array.from(
    new Set(
      run.steps
        .filter((s) => (s.type === 'act' || (s.type as string) === 'tool_call') && Boolean(s.toolName))
        .map((s) => s.toolName!)
        .filter(Boolean)
    )
  );

  const hasResult =
    run.isRunning || Boolean(run.output) || Boolean(run.error) || run.steps.length > 0;

  const handleRun = async () => {
    if (run.isRunning) return;
    const effectivePrompt = prompt.trim() || `Hello ${agent.name}!`;
    const runAgentId = agentId;

    const startState: InlineRunResult = {
      isRunning: true,
      output: '',
      rawJson: undefined,
      steps: [],
      latencyMs: undefined,
      error: undefined,
      tokenStats: undefined,
    };
    setRun(startState);
    if (!compact) inlineAgentCache.set(runAgentId, { prompt, run: startState });

    try {
      if (isA2AAgent) {
        const endpointUrl = a2aEndpointUrl;
        const protocolBinding = String(rawA?.protocolBinding || 'JSONRPC');
        const envVars = agent.executionConfig?.envVars || {};
        const reqHeaders: Record<string, string> = {};
        const envKeySet = new Set<string>(Object.keys(envVars));
        const rawE = (agent.rawManifest?.E ?? agent.rawManifest?.environment) as Record<string, unknown> | undefined;
        if (rawE && typeof rawE === 'object') {
          for (const k of Object.keys(rawE)) envKeySet.add(k);
        }
        const rawSpecText = JSON.stringify(agent.rawManifest || {});
        for (const m of rawSpecText.matchAll(/\$([A-Z_][A-Z0-9_]{2,})/g)) {
          envKeySet.add(m[1]);
        }
        for (const [k, v] of Object.entries(envVars)) {
          const trimmed = (v || '').trim();
          if (!trimmed) continue;
          if (/BEARER|TOKEN|AUTH/i.test(k)) {
            reqHeaders.Authorization = trimmed.startsWith('Bearer ') ? trimmed : `Bearer ${trimmed}`;
          } else if (/KEY/i.test(k)) {
            reqHeaders['x-api-key'] = trimmed;
          }
        }
        const res = await studioFetch('/api/a2a/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpointUrl,
            protocolBinding,
            text: effectivePrompt,
            contextId: a2aContextCache.get(runAgentId),
            headers: reqHeaders,
            envKeys: Array.from(envKeySet),
          }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          output?: string;
          state?: string;
          taskId?: string;
          contextId?: string;
          latencyMs?: number;
          raw?: unknown;
          error?: string;
        };
        if (data.contextId) a2aContextCache.set(runAgentId, data.contextId);
        let errMessage = data.ok ? undefined : data.error || 'A2A request failed';
        if (errMessage && /\b401\b|unauthoriz/i.test(errMessage)) {
          const candidateKeys = Array.from(envKeySet).filter((k) => !(envVars[k] || '').trim());
          const hint =
            candidateKeys.length > 0
              ? `Set ${candidateKeys.map((k) => `$${k}`).join(', ')} in Agent Config → Environment (saved to .liate/.env).`
              : 'Check your token in Agent Config → Environment (.liate/.env).';
          errMessage = `${errMessage} — ${hint}`;
        }
        const steps: RunStep[] = [
          {
            id: `a2a-send-${Date.now()}`,
            type: 'act',
            toolName: 'A2A v1.0 SendMessage',
            content: `${protocolBinding} → ${endpointUrl}`,
            timestamp: Date.now(),
          },
          {
            id: `a2a-done-${Date.now() + 1}`,
            type: data.ok ? 'done' : 'error',
            content: data.ok
              ? `${data.state || 'TASK_STATE_COMPLETED'}${data.taskId ? ` (${data.taskId})` : ''}`
              : errMessage || 'A2A request failed',
            timestamp: Date.now() + 1,
          },
        ];
        const next: InlineRunResult = {
          isRunning: false,
          output: data.ok ? data.output || '' : '',
          rawJson: data.raw ? JSON.stringify(data.raw, null, 2) : undefined,
          latencyMs: data.latencyMs,
          error: errMessage,
          steps,
        };
        setRun(next);
        if (!compact) inlineAgentCache.set(runAgentId, { prompt, run: next });
        return;
      }

      const result = await defaultLapiClient.runAgent(
        {
          agentName: agent.name,
          endpoint: agent.endpoint || '/run',
          method: agent.method || 'RUN',
          payload: JSON.stringify({ prompt: effectivePrompt }),
          runtimeUrl: runtimeStatus.runtimeUrl,
          headers: agent.headers,
          auth: agent.auth,
          params: agent.params,
          modelConfig: agent.modelConfig,
          intent: agent.identityConfig.role,
          spec: toLiateJson(agent),
          skills: agent.identityConfig.skills,
          runtimeKeys,
          tools: agent.toolsConfig.enabledTools,
          maxTurns: agent.executionConfig.maxTurns,
        },
        (step) => {
          setRun((prev) => {
            const next: InlineRunResult = {
              ...prev,
              steps: [...prev.steps, step],
              output:
                step.type === 'token' || (step.type === 'done' && !prev.output)
                  ? prev.output + step.content
                  : prev.output,
            };
            if (!compact) inlineAgentCache.set(runAgentId, { prompt, run: next });
            return next;
          });
        }
      );

      setRun((prev) => {
        const next: InlineRunResult = {
          ...prev,
          isRunning: false,
          output: result.output || prev.output,
          rawJson: result.rawJson,
          latencyMs: result.latencyMs,
          error: result.error,
          tokenStats: result.tokenStats,
          steps: result.steps.length > 0 ? result.steps : prev.steps,
        };
        if (!compact) inlineAgentCache.set(runAgentId, { prompt, run: next });
        return next;
      });
    } catch (err) {
      setRun((prev) => {
        const next: InlineRunResult = {
          ...prev,
          isRunning: false,
          error: err instanceof Error ? err.message : String(err),
        };
        if (!compact) inlineAgentCache.set(runAgentId, { prompt, run: next });
        return next;
      });
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setPrompt(val);
    saveCache(val, run);
    onPromptChange?.(val);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Keep typing & editing completely isolated when mounted inside TipTap
    e.stopPropagation();
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleRun();
    }
  };

  return (
    <div
      className={`group/inline ${
        compact ? 'my-3 pl-3.5 border-l border-[#303030]' : ''
      } ${className}`}
    >
      {/* Inline attribution line (skipped when used as hero under AgentPage title) */}
      {!hideHeader && (
        <div className="flex items-center justify-between gap-2 mb-1 select-none">
          <div className="flex items-center gap-1 min-w-0">
            {compact && (
              <span
                data-drag-handle=""
                title="Drag block to reorder"
                className="w-4 h-5 flex items-center justify-center rounded text-text-secondary/40 group-hover/inline:text-text-primary cursor-grab active:cursor-grabbing shrink-0"
              >
                <HugeiconsIcon icon={DragDropVerticalIcon} size={12} />
              </span>
            )}
            <button
              type="button"
              onClick={() => openOrFocusAgentView(agent.id, 'lapi')}
              className="inline-flex items-center gap-1.5 text-[11.5px] text-text-secondary hover:text-text-primary transition cursor-pointer focus:outline-none"
              title={`Open ${agent.name}`}
            >
              <AgentAvatar seed={avatarSeed} size={16} rounded="full" title={agent.name} />
              <span className="font-medium text-text-primary/90">@{agent.sourceSlug || agent.name}</span>
            </button>
          </div>

          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              title="Remove"
              className="opacity-0 group-hover/inline:opacity-100 p-0.5 text-text-secondary/60 hover:text-text-primary transition cursor-pointer focus:outline-none"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={12} />
            </button>
          )}
        </div>
      )}

      {/* Flat zero-box prompt line sitting directly on the page */}
      <div className="flex items-center gap-2 pb-2 border-b border-[#2a2a2a] focus-within:border-[#4a4a4a] transition-colors">
        <textarea
          ref={inputRef}
          rows={1}
          value={prompt}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onMouseDown={(e) => e.stopPropagation()}
          placeholder={placeholder || `Ask ${agent.name} anything…`}
          className={`flex-1 min-w-0 bg-transparent text-text-primary placeholder:text-text-secondary/50 resize-none focus:outline-none select-text leading-relaxed py-0.5 ${
            compact ? 'text-[13px]' : 'text-[14px]'
          }`}
        />

        <button
          type="button"
          onClick={() => void handleRun()}
          disabled={run.isRunning}
          title={run.isRunning ? 'Running…' : 'Run (Enter · Shift+Enter for newline)'}
          className="h-6 px-1.5 rounded text-[11.5px] font-medium text-text-secondary hover:text-text-primary hover:bg-[#282828] flex items-center gap-1 shrink-0 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none"
        >
          {run.isRunning ? (
            <div className="w-3 h-3 border-[1.5px] border-[#666666] border-t-[#EDEDED] rounded-full animate-spin" />
          ) : (
            <HugeiconsIcon icon={CornerDownLeftIcon} size={13} />
          )}
        </button>
      </div>

      {/* Inline streamed output directly on the page surface — zero card wrapper */}
      {hasResult && (
        <div className="pt-3 pb-1 space-y-2">
          {run.error ? (
            <div className="text-[12.5px] text-status-error/90 leading-relaxed whitespace-pre-wrap break-words">
              {run.error}
              <span className="block text-[11px] font-mono text-text-secondary/60 mt-0.5">
                {isA2AAgent ? `Endpoint: ${a2aEndpointUrl}` : `Runtime: ${runtimeStatus.runtimeUrl}`}
              </span>
            </div>
          ) : run.output ? (
            <SketchResponseFrame
              active={sketchMode && !run.isRunning}
              style={sketchStyle}
              contentKey={`${agentId}-${handwritingMode}-${run.output.length}`}
            >
              <div
                className={`liate-prose select-text text-[13.5px] leading-[1.68] text-text-primary/95 [&_pre]:m-0 [&_pre]:overflow-x-auto [&_code]:font-mono [&_code]:text-[12px] [&_p]:mb-2 [&_p:last-child]:mb-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:text-[16px] [&_h1]:font-semibold [&_h2]:text-[15px] [&_h2]:font-semibold [&_h3]:text-[13.5px] [&_h3]:font-semibold [&_a]:underline [&_a]:text-text-primary ${
                  handwritingMode ? 'liate-handwriting-mode' : ''
                }`}
              >
                <Streamdown mode={run.isRunning ? 'streaming' : 'static'}>
                  {run.output}
                </Streamdown>
              </div>
            </SketchResponseFrame>
          ) : run.isRunning ? (
            <div className="text-[12.5px] text-text-secondary/75 py-0.5">Thinking…</div>
          ) : null}

          {/* Quiet single-line inline metadata */}
          <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono text-text-secondary/65 select-none">
            {toolNames.length > 0 && (
              <>
                <span>{toolNames.join(', ')}</span>
                <span className="text-text-secondary/35">·</span>
              </>
            )}
            {run.latencyMs !== undefined && !run.isRunning && (
              <>
                <span>{run.latencyMs}ms</span>
                <span className="text-text-secondary/35">·</span>
              </>
            )}
            {run.tokenStats && (
              <>
                <span>{run.tokenStats.totalTokens} tok</span>
                <span className="text-text-secondary/35">·</span>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowTrace((v) => !v)}
              className="inline-flex items-center gap-0.5 hover:text-text-primary transition cursor-pointer focus:outline-none"
            >
              <HugeiconsIcon
                icon={showTrace ? ArrowDown01Icon : ArrowRight01Icon}
                size={11}
              />
              <span>Trace{run.steps.length > 0 ? ` (${run.steps.length})` : ''}</span>
            </button>
            <span className="text-text-secondary/35">·</span>
            <button
              type="button"
              onClick={() => setHandwritingMode((v) => !v)}
              title="Toggle handwritten note style for prose (tables & code stay mono)"
              className={`inline-flex items-center gap-1 transition cursor-pointer focus:outline-none ${
                handwritingMode
                  ? 'text-text-primary font-handwriting text-[15px] leading-none'
                  : 'hover:text-text-primary'
              }`}
            >
              <span>Note</span>
            </button>
            <span className="text-text-secondary/35">·</span>
            <button
              type="button"
              onClick={() => setSketchMode((v) => !v)}
              title="Toggle hand-drawn roughjs + brushed rough-notation sketch rendering"
              className={`inline-flex items-center gap-1 transition cursor-pointer focus:outline-none ${
                sketchMode ? 'text-text-primary font-medium' : 'hover:text-text-primary'
              }`}
            >
              <HugeiconsIcon icon={BrushIcon} size={11} />
              <span>Sketch</span>
            </button>
            {sketchMode && (
              <button
                type="button"
                onClick={() => setSketchStyle((s) => nextSketchStyle(s))}
                title="Cycle sketch brush style (Highlight / Underline / Box / Circle)"
                className="px-1.5 py-px rounded bg-element hover:bg-element-hover text-[10px] text-text-primary cursor-pointer"
              >
                {SKETCH_STYLES.find((s) => s.id === sketchStyle)?.label || sketchStyle}
              </button>
            )}
            {!compact && run.output && !run.isRunning && (
              <>
                <span className="text-text-secondary/35">·</span>
                <button
                  type="button"
                  onClick={handlePinCurrent}
                  title="Pin this response (draggable & saved locally)"
                  className="inline-flex items-center gap-1 hover:text-text-primary transition cursor-pointer focus:outline-none"
                >
                  <HugeiconsIcon icon={PinIcon} size={11} />
                  <span>Pin</span>
                </button>
              </>
            )}
            {!run.isRunning && (
              <>
                <span className="text-text-secondary/35">·</span>
                <button
                  type="button"
                  onClick={onRemove && compact ? onRemove : handleClearResponse}
                  title="Remove response"
                  className="inline-flex items-center gap-1 hover:text-status-error transition cursor-pointer focus:outline-none"
                >
                  <HugeiconsIcon icon={Delete02Icon} size={11} />
                  <span>Remove</span>
                </button>
              </>
            )}
          </div>

          {/* Flat expandable trace — hairline indented, zero nested rectangles */}
          {showTrace && (
            <div className="mt-1 pl-3 border-l border-[#2e2e2e] space-y-2 text-[11px] font-mono text-text-secondary">
              {run.steps.length > 0 && (
                <div className="space-y-1.5">
                  {run.steps.map((step, idx) => (
                    <div key={step.id || idx} className="leading-relaxed">
                      <span
                        className={`uppercase tracking-wider mr-2 ${
                          step.type === 'act'
                            ? 'text-text-primary font-medium'
                            : 'text-text-secondary/60'
                        }`}
                      >
                        {step.type === 'act'
                          ? `tool call · ${step.toolName || 'tool'}`
                          : step.type === 'observe' && step.toolName
                            ? `tool result · ${step.toolName}`
                            : `${step.type}${step.toolName ? ` · ${step.toolName}` : ''}`}
                      </span>
                      <span className="text-text-primary/80 whitespace-pre-wrap break-words">
                        {step.content}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {run.rawJson && (
                <pre className="whitespace-pre-wrap break-words text-text-primary/75 max-h-56 overflow-y-auto pt-1 border-t border-[#262626]">
                  {run.rawJson}
                </pre>
              )}
            </div>
          )}
        </div>
      )}

      {/* Draggable Pinned Responses (persisted per agent locally) */}
      {!compact && pinnedItems.length > 0 && (
        <div className="pt-4 mt-2 border-t border-border/40 space-y-1">
          <div className="flex items-center justify-between text-[10.5px] font-mono text-text-secondary/65 select-none pb-1">
            <span className="inline-flex items-center gap-1">
              <HugeiconsIcon icon={PinIcon} size={10} />
              <span>Pinned ({pinnedItems.length})</span>
            </span>
            <span>Drag to reorder</span>
          </div>
          <DndContext
            sensors={pinSensors}
            collisionDetection={closestCenter}
            onDragEnd={handlePinnedDragEnd}
          >
            <SortableContext
              items={pinnedItems.map((p) => p.id)}
              strategy={verticalListSortingStrategy}
            >
              <div>
                {pinnedItems.map((item) => (
                  <SortablePinnedResponse
                    key={item.id}
                    item={item}
                    onToggleNote={() =>
                      updatePinned((prev) =>
                        prev.map((p) =>
                          p.id === item.id ? { ...p, noteMode: !p.noteMode } : p
                        )
                      )
                    }
                    onToggleSketch={() =>
                      updatePinned((prev) =>
                        prev.map((p) =>
                          p.id === item.id ? { ...p, sketchMode: !p.sketchMode } : p
                        )
                      )
                    }
                    onCycleSketchStyle={() =>
                      updatePinned((prev) =>
                        prev.map((p) =>
                          p.id === item.id
                            ? { ...p, sketchStyle: nextSketchStyle(p.sketchStyle) }
                            : p
                        )
                      )
                    }
                    onRemove={() =>
                      updatePinned((prev) => prev.filter((p) => p.id !== item.id))
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}
    </div>
  );
};

const InlineAgentNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  deleteNode,
}) => {
  const agentId = String(node.attrs.agentId || '');
  const prompt = typeof node.attrs.prompt === 'string' ? node.attrs.prompt : '';

  return (
    <NodeViewWrapper contentEditable={false} data-inline-agent-node="">
      <InlineAgentBlock
        agentId={agentId}
        initialPrompt={prompt}
        compact
        onPromptChange={(value) => updateAttributes({ prompt: value })}
        onRemove={deleteNode}
      />
    </NodeViewWrapper>
  );
};

export const InlineAgentNode = Node.create({
  name: 'inlineAgent',
  group: 'block',
  atom: true,
  selectable: false,
  draggable: true,

  addAttributes() {
    return {
      agentId: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-agent-id') || '',
        renderHTML: (attrs) => ({ 'data-agent-id': attrs.agentId }),
      },
      prompt: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-prompt') || '',
        renderHTML: (attrs) => ({ 'data-prompt': attrs.prompt }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-inline-agent]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-inline-agent': 'true' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(InlineAgentNodeView, {
      stopEvent: ({ event }) => {
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        const tag = target.tagName;
        return (
          tag === 'TEXTAREA' ||
          tag === 'INPUT' ||
          tag === 'BUTTON' ||
          Boolean(target.closest('button, textarea, input, a'))
        );
      },
    });
  },
});

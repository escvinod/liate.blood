import React, { useState, useRef } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { toLiateJson, useStudioStore } from '../../store/studioStore';
import { defaultLapiClient } from '../../lib/lapiClient';
import { MethodDropdown } from '../ui/MethodDropdown';
import { describeCron, type AgentVerb } from '../../lib/agentVerbs';
import { PayloadEditor } from '../editor/request/PayloadEditor';
import { HeadersEditor } from '../editor/request/HeadersEditor';
import { AuthEditor } from '../editor/request/AuthEditor';
import { ParamsEditor } from '../editor/request/ParamsEditor';
import { TraceViewer } from '../trace/TraceViewer';
import { VerticalResizer } from '../ui/ResizablePanels';
import { StudioEmptyState } from '../ui/StudioEmptyState';
import { HugeiconsIcon } from '@hugeicons/react';
import PlayIcon from '@hugeicons/core-free-icons/PlayIcon';
import ArrowUp01Icon from '@hugeicons/core-free-icons/ArrowUp01Icon';

type ApiSubTab = 'body' | 'headers' | 'auth' | 'params';

const LIATE_V1_PATHS: Array<{ label: string; method: AgentVerb; path: string }> = [
  { label: '/run', method: 'RUN', path: '/v1/agent/run' },
  { label: '/stream', method: 'STREAM', path: '/v1/agent/stream' },
  { label: '/chat', method: 'CHAT', path: '/v1/agent/chat' },
  { label: '/resume', method: 'POST', path: '/v1/agent/resume' },
  { label: '/card', method: 'CARD', path: '/v1/agent/card' },
];

export const AgentsApiRunner: React.FC = () => {
  const {
    tabs,
    activeTabId,
    updateActiveAgent,
    updateActiveAgentPayload,
    saveActiveAgent,
    runtimeStatus,
    runtimeKeys,
    runState,
    startRun,
    addRunStep,
    finishRun,
  } = useStudioStore();

  const [subTab, setSubTab] = useState<ApiSubTab>('body');
  const [bottomHeight, setBottomHeight] = useState<number>(250);
  const [isBottomCollapsed, setIsBottomCollapsed] = useState<boolean>(false);
  const [cronExpr, setCronExpr] = useState<string>('*/15 * * * *');
  const prevHeightRef = useRef<number>(250);

  const activeTab = tabs.find((t) => t.id === activeTabId);

  useHotkeys(
    'mod+enter',
    (e) => {
      e.preventDefault();
      if (activeTab && !runState.isRunning) void handleRun();
    },
    { enableOnFormTags: true }
  );

  useHotkeys(
    'mod+s',
    (e) => {
      e.preventDefault();
      if (activeTab) void saveActiveAgent();
    },
    { enableOnFormTags: true }
  );

  if (!activeTab) {
    return <StudioEmptyState />;
  }

  const { agent } = activeTab;

  const handleRun = async () => {
    if (runState.isRunning) return;

    if (isBottomCollapsed) {
      setIsBottomCollapsed(false);
      setBottomHeight(prevHeightRef.current || 250);
    }

    startRun();

    try {
      const result = await defaultLapiClient.runAgent(
        {
          agentName: agent.name,
          endpoint: agent.endpoint,
          method: agent.method,
          payload: agent.payload,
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
          addRunStep(step);
        }
      );

      finishRun({
        output: result.output,
        rawJson: result.rawJson,
        latencyMs: result.latencyMs,
        error: result.error,
        tokenStats: result.tokenStats,
      });
    } catch (err) {
      finishRun({
        output: '',
        latencyMs: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleResize = (delta: number) => {
    if (isBottomCollapsed) {
      if (delta < -2) {
        setIsBottomCollapsed(false);
        const restored = Math.max(prevHeightRef.current, 160) - delta;
        setBottomHeight(Math.min(restored, window.innerHeight - 200));
      }
      return;
    }

    setBottomHeight((prev) => {
      const next = prev - delta;
      if (next < 50) {
        prevHeightRef.current = Math.max(prev, 160);
        setIsBottomCollapsed(true);
        return prevHeightRef.current;
      }
      const maxHeight = Math.max(window.innerHeight - 200, 200);
      return Math.min(next, maxHeight);
    });
  };

  const toggleBottomCollapse = () => {
    if (!isBottomCollapsed) {
      prevHeightRef.current = Math.max(bottomHeight, 160);
      setIsBottomCollapsed(true);
    } else {
      setIsBottomCollapsed(false);
      setBottomHeight(prevHeightRef.current || 250);
    }
  };

  const headerCount = Object.keys(agent.headers || {}).length;
  const paramCount = agent.params?.length || 0;

  return (
    <div className="flex-1 flex flex-col h-full bg-ovl overflow-hidden">
      {/* Balanced Request Workspace — aligned px-3 with BreadcrumbBar */}
      <div className="flex-1 min-h-[180px] overflow-hidden flex flex-col">
        <div className="w-full flex-1 min-h-0 flex flex-col px-3 pt-2.5 pb-2 gap-2.5">
          {/* Compact Endpoint Bar (the ONLY screen with an HTTP/SSE request bar) */}
          <div className="flex items-center gap-2 shrink-0 z-20">
            <MethodDropdown
              value={agent.method}
              onChange={(newMethod) =>
                updateActiveAgent((prev) => ({ ...prev, method: newMethod }))
              }
            />

            <div className="flex-1 min-w-0 flex items-center bg-[#232323] hover:bg-[#282828] focus-within:bg-[#282828] rounded-md px-2.5 h-8 transition">
              {!/^https?:\/\//i.test(agent.endpoint.trim()) && (
                <span className="text-[11px] font-mono text-text-secondary/75 select-none mr-1.5 shrink-0 hidden md:inline">
                  {runtimeStatus.runtimeUrl}
                </span>
              )}
              <input
                type="text"
                value={agent.endpoint}
                onChange={(e) => {
                  const val = e.target.value;
                  updateActiveAgent((prev) => ({ ...prev, endpoint: val }));
                }}
                placeholder="/v1/agent/run"
                className="flex-1 min-w-0 bg-transparent text-[11.5px] font-mono text-text-primary focus:outline-none select-text"
              />
            </div>

            <button
              type="button"
              onClick={handleRun}
              disabled={runState.isRunning}
              className={`h-8 px-4 rounded-md font-semibold text-[11.5px] flex items-center gap-1.5 transition cursor-pointer shrink-0 focus:outline-none ${
                runState.isRunning
                  ? 'bg-[#2a2a2a] text-text-secondary cursor-not-allowed opacity-70'
                  : 'bg-[#EDEDED] hover:bg-white text-[#141414]'
              }`}
            >
              {runState.isRunning ? (
                <>
                  <div className="w-3 h-3 border-2 border-[#999999]/50 border-t-[#EDEDED] rounded-full animate-spin" />
                  <span>Sending</span>
                </>
              ) : (
                <>
                  <HugeiconsIcon icon={PlayIcon} size={12} />
                  <span>Send</span>
                </>
              )}
            </button>
          </div>

          {/* Quick v1 route pills */}
          <div className="flex items-center gap-1.5 shrink-0 select-none flex-wrap">
            <span className="text-[10px] font-mono uppercase tracking-wider text-text-secondary/60 mr-0.5">
              v1
            </span>
            {LIATE_V1_PATHS.map((route) => {
              const isSelected = agent.endpoint === route.path;
              return (
                <button
                  key={route.path}
                  type="button"
                  onClick={() =>
                    updateActiveAgent((prev) => ({
                      ...prev,
                      method: route.method,
                      endpoint: route.path,
                    }))
                  }
                  className={`h-5 px-2 rounded font-mono text-[10.5px] transition cursor-pointer focus:outline-none ${
                    isSelected
                      ? 'bg-element-hover text-text-primary'
                      : 'text-text-secondary hover:text-text-primary hover:bg-element'
                  }`}
                >
                  {route.label}
                </button>
              );
            })}
          </div>

          {/* Cron Schedule Preview */}
          {agent.method === 'SCHEDULE' && (() => {
            const parsed = describeCron(cronExpr);
            return (
              <div className="flex items-center gap-2 shrink-0 bg-[#232323] rounded-md px-2.5 py-1.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#EDEDED] bg-[#2f2f2f] px-1.5 py-0.5 rounded shrink-0">
                  CRON
                </span>
                <input
                  type="text"
                  value={cronExpr}
                  onChange={(e) => setCronExpr(e.target.value)}
                  placeholder="*/15 * * * *"
                  className="w-40 h-6 rounded bg-[#1c1c1c] px-2 font-mono text-[11px] text-text-primary focus:outline-none select-text"
                />
                <span
                  className={`text-[11px] truncate ${
                    parsed.ok ? 'text-text-secondary' : 'text-status-error'
                  }`}
                >
                  {parsed.text}
                </span>
              </div>
            );
          })()}

          {/* Request Card: Body | Headers | Auth | Params */}
          <div className="flex-1 min-h-0 flex flex-col bg-[#232323] rounded-lg overflow-hidden">
            <div className="h-8 px-2.5 flex items-center justify-between border-b border-border/60 shrink-0 select-none">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'body', label: 'Body' },
                    { id: 'headers', label: `Headers (${headerCount})` },
                    { id: 'auth', label: 'Auth' },
                    { id: 'params', label: `Params (${paramCount})` },
                  ] as Array<{ id: ApiSubTab; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSubTab(item.id)}
                    className={`h-6 px-2 rounded text-[11px] font-medium transition cursor-pointer focus:outline-none ${
                      subTab === item.id
                        ? 'bg-[#303030] text-[#EDEDED]'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <span className="text-[10px] font-mono text-text-secondary/60 hidden sm:inline">
                Ctrl+Enter to send · Ctrl+S to save
              </span>
            </div>

            <div className={`flex-1 min-h-0 overflow-y-auto flex flex-col ${subTab === 'body' ? 'p-0' : 'p-3'}`}>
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
        </div>
      </div>

      {/* Vertical Resizer */}
      <VerticalResizer onResize={handleResize} onDoubleClick={toggleBottomCollapse} />

      {/* Collapsible Response & Trace Viewer */}
      {!isBottomCollapsed ? (
        <div style={{ height: `${bottomHeight}px` }} className="shrink-0 overflow-hidden flex flex-col">
          <div className="w-full flex-1 min-h-0 flex flex-col">
            <TraceViewer onClose={toggleBottomCollapse} />
          </div>
        </div>
      ) : (
        <div
          onClick={toggleBottomCollapse}
          className="h-7 px-4 bg-ovl flex items-center justify-center text-[11px] text-text-secondary hover:text-text-primary cursor-pointer select-none shrink-0 transition-colors"
          title="Click to open Response & Trace (or drag divider up)"
        >
          <div className="w-full flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[11px] text-text-primary">Response</span>
              {runState.isRunning && (
                <span className="w-1.5 h-1.5 rounded-full bg-text-primary animate-ping" />
              )}
              {runState.output && !runState.error && (
                <span className="text-[10px] text-status-success font-mono">200 OK</span>
              )}
              {runState.error && (
                <span className="text-[10px] text-status-error font-mono">ERROR</span>
              )}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-text-secondary font-mono">
              <span>Click or drag up to expand</span>
              <HugeiconsIcon icon={ArrowUp01Icon} size={12} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

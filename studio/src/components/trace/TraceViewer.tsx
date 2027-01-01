import React, { useState } from 'react';
import { Streamdown } from 'streamdown';
import 'streamdown/styles.css';
import { toast } from 'sonner';
import { useStudioStore, ResponseTab } from '../../store/studioStore';
import { formatStatusLabel, StatusCodes } from '../../lib/agentVerbs';
import { SlidingCapsules } from '../ui/SlidingCapsules';
import { CodeEditor } from '../ui/CodeEditor';
import { HugeiconsIcon } from '@hugeicons/react';
import Copy01Icon from '@hugeicons/core-free-icons/Copy01Icon';
import CheckmarkSquare01Icon from '@hugeicons/core-free-icons/CheckmarkSquare01Icon';
import Clock01Icon from '@hugeicons/core-free-icons/Clock01Icon';
import AlertCircleIcon from '@hugeicons/core-free-icons/AlertCircleIcon';
import CheckmarkCircle01Icon from '@hugeicons/core-free-icons/CheckmarkCircle01Icon';
import AiBrain01Icon from '@hugeicons/core-free-icons/AiBrain01Icon';
import HammerIcon from '@hugeicons/core-free-icons/HammerIcon';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';
import { HyphenEmptyState } from '../ui/HyphenEmptyState';

interface TraceViewerProps {
  onClose?: () => void;
}

export const TraceViewer: React.FC<TraceViewerProps> = ({ onClose }) => {
  const { runState, activeResponseTab, setActiveResponseTab } = useStudioStore();
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!runState.output) return;
    navigator.clipboard.writeText(runState.output);
    setCopied(true);
    toast.success('Copied output');
    setTimeout(() => setCopied(false), 2000);
  };

  const responseTabs: Array<{ id: ResponseTab; label: React.ReactNode }> = [
    { id: 'output', label: 'Output' },
    {
      id: 'trace',
      label: (
        <span className="flex items-center gap-1.5">
          Trace
          {runState.steps.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-element text-[9px] font-mono">
              {runState.steps.length}
            </span>
          )}
        </span>
      ),
    },
    { id: 'raw', label: 'Raw JSON' },
    { id: 'tokens', label: 'Token Metrics' },
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-ovl overflow-hidden">
      {/* Response Navigation Header */}
      <div className="h-8 px-3 flex items-center justify-between shrink-0 bg-ovl">
        <div className="flex items-center gap-2.5">
          <span className="text-[11.5px] font-semibold text-text-primary shrink-0">Response</span>
          <SlidingCapsules
            options={responseTabs}
            activeId={activeResponseTab}
            onChange={setActiveResponseTab}
            size="sm"
            variant="pill"
          />

          {/* Status Badge */}
          {runState.isRunning ? (
            <span className="flex items-center gap-1.5 text-[10px] font-mono text-[#EDEDED] bg-[#262626] px-2 py-0.5 rounded animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-[#EDEDED] animate-ping" />
              RUNNING STREAM
            </span>
          ) : runState.error ? (
            <span className="flex items-center gap-1 text-[10px] font-mono text-status-error bg-element px-2 py-0.5 rounded">
              <HugeiconsIcon icon={AlertCircleIcon} size={11} />
              {formatStatusLabel(StatusCodes.SERVICE_UNAVAILABLE)}
            </span>
          ) : runState.output ? (
            <span className="flex items-center gap-1 text-[10px] font-mono text-status-success bg-element px-2 py-0.5 rounded">
              <HugeiconsIcon icon={CheckmarkCircle01Icon} size={11} />
              {formatStatusLabel(StatusCodes.OK)}
            </span>
          ) : null}

          {runState.latencyMs !== undefined && (
            <span className="text-[10px] font-mono text-text-secondary flex items-center gap-1">
              <HugeiconsIcon icon={Clock01Icon} size={10} />
              {runState.latencyMs}ms
            </span>
          )}
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-1.5">
          {runState.output && (
            <button
              onClick={handleCopy}
              className="flex items-center gap-1 px-2 py-1 rounded bg-element/60 hover:bg-element text-text-secondary hover:text-text-primary text-[10.5px] transition cursor-pointer"
            >
              <HugeiconsIcon icon={copied ? CheckmarkSquare01Icon : Copy01Icon} size={12} />
              <span>{copied ? 'Copied' : 'Copy Output'}</span>
            </button>
          )}

          {onClose && (
            <button
              onClick={onClose}
              title="Close response drawer"
              className="p-1 rounded hover:bg-element text-text-secondary hover:text-text-primary transition cursor-pointer flex items-center justify-center"
            >
              <HugeiconsIcon icon={ArrowDown01Icon} size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Response Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 pb-6 text-xs font-mono">
        {runState.isRunning && runState.steps.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-text-secondary gap-2">
            <div className="w-5 h-5 border-2 border-[#EDEDED] border-t-transparent rounded-full animate-spin" />
            <span className="text-[11px]">Connecting to liate.cpp runtime & streaming execution...</span>
          </div>
        ) : runState.error ? (
          <div className="p-4 rounded-lg bg-[#232323] space-y-2">
            <div className="flex items-center gap-2 text-status-error font-semibold">
              <HugeiconsIcon icon={AlertCircleIcon} size={16} />
              <span>Execution Error</span>
            </div>
            <p className="text-text-primary text-xs whitespace-pre-wrap">{runState.error}</p>
            <div className="p-2.5 rounded bg-[#1c1c1c] text-[11px] text-text-secondary space-y-1">
              <p className="font-semibold text-text-primary">Troubleshooting:</p>
              <p>1. Ensure liate.cpp is running: <code className="text-[#EDEDED]">liate serve hub/agents -p 7071</code></p>
              <p>2. Default runtime port is <code className="text-[#EDEDED]">http://127.0.0.1:7071</code>.</p>
              <p>3. Check runtime status in the bottom-left status bar.</p>
            </div>
          </div>
        ) : activeResponseTab === 'output' ? (
          runState.output ? (
            <div className="liate-prose select-text font-sans text-[12.5px] leading-relaxed text-text-primary [&_pre]:m-0 [&_pre]:overflow-x-auto [&_code]:font-mono [&_code]:text-[11.5px] [&_p]:mb-2 [&_p:last-child]:mb-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:text-[14px] [&_h1]:font-semibold [&_h2]:text-[13px] [&_h2]:font-semibold [&_h3]:text-[12px] [&_h3]:font-semibold [&_a]:text-text-primary [&_a]:underline">
              <Streamdown mode={runState.isRunning ? 'streaming' : 'static'}>
                {runState.output}
              </Streamdown>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center gap-2 text-[11.5px] text-text-secondary/80 font-sans select-none">
              <span>Run request to get a response</span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#262626] text-[10px] font-mono text-text-secondary">
                Ctrl ↵
              </kbd>
            </div>
          )
        ) : activeResponseTab === 'trace' ? (
          <div className="space-y-2">
            {runState.steps.length === 0 ? (
              <HyphenEmptyState
                icon={<HugeiconsIcon icon={AiBrain01Icon} size={20} />}
                title="No Trace Steps Recorded"
                description="Live tool calls, reasoning steps, and stream events will appear here during execution."
                className="my-3"
              />
            ) : (
              runState.steps.map((step, idx) => (
                <div
                  key={step.id || idx}
                  className="p-2.5 rounded-md bg-[#232323] space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[10.5px]">
                    <div className="flex items-center gap-1.5">
                      {step.type === 'act' || (step.type as any) === 'tool_call' ? (
                        <HugeiconsIcon icon={HammerIcon} size={12} className="text-[#EDEDED]" />
                      ) : step.type === 'error' ? (
                        <HugeiconsIcon icon={AlertCircleIcon} size={12} className="text-status-error" />
                      ) : (
                        <HugeiconsIcon icon={AiBrain01Icon} size={12} className="text-text-secondary" />
                      )}
                      <span className="font-semibold uppercase tracking-wider text-text-secondary">
                        {step.type}
                      </span>
                      {step.toolName && (
                        <span className="px-1.5 py-0.5 rounded bg-[#2c2c2c] font-mono text-[#EDEDED]">
                          {step.toolName}
                        </span>
                      )}
                    </div>
                    {step.durationMs && (
                      <span className="text-text-secondary/70">{step.durationMs}ms</span>
                    )}
                  </div>
                  <pre className="whitespace-pre-wrap break-words overflow-x-auto text-[11px] text-text-primary leading-relaxed pt-1">
                    {step.content}
                  </pre>
                </div>
              ))
            )}
          </div>
        ) : activeResponseTab === 'raw' ? (
          <div className="rounded-md overflow-hidden bg-[#232323] h-full min-h-[160px]">
            <CodeEditor
              value={runState.rawJson || runState.output || '{}'}
              language="json"
              readOnly
            />
          </div>
        ) : activeResponseTab === 'tokens' ? (
          <div className="p-3 space-y-3 max-w-sm">
            <h4 className="font-semibold text-text-secondary text-[11px] uppercase tracking-wider">
              Token Consumption
            </h4>
            <div className="space-y-1.5">
              <div className="flex justify-between py-1 border-b border-border/40">
                <span className="text-text-secondary">Prompt Tokens</span>
                <span className="font-bold text-text-primary">
                  {runState.tokenStats?.promptTokens ?? 'N/A'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/40">
                <span className="text-text-secondary">Completion Tokens</span>
                <span className="font-bold text-text-primary">
                  {runState.tokenStats?.completionTokens ?? 'N/A'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/40">
                <span className="text-text-secondary">Total Tokens</span>
                <span className="font-bold text-[#EDEDED]">
                  {runState.tokenStats?.totalTokens ?? 'N/A'}
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

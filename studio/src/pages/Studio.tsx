import React, { useState, useEffect } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { BreadcrumbBar } from '../components/layout/BreadcrumbBar';
import { StatusBar } from '../components/layout/StatusBar';
import { CollectionTree } from '../components/collection/CollectionTree';
import { AgentPage } from '../components/agent/AgentPage';
import { AgentSpecEditor } from '../components/agent/AgentSpecEditor';
import { AgentsApiRunner } from '../components/runner/AgentsApiRunner';
import { StudioEmptyState } from '../components/ui/StudioEmptyState';
import { FlowCanvas } from '../components/workspace/FlowCanvas';
import { DocEditor } from '../components/workspace/DocEditor';
import { DatasetTable } from '../components/workspace/DatasetTable';
import { SpecDiffViewer } from '../components/workspace/SpecDiffViewer';
import { RightSidebar } from '../components/panels/RightSidebar';
import { HorizontalResizer } from '../components/ui/ResizablePanels';
import { CommandPalette } from '../components/ui/CommandPalette';
import { defaultLapiClient } from '../lib/lapiClient';
import { useStudioStore } from '../store/studioStore';

const MIN_LEFT_WIDTH = 220;
const MAX_LEFT_WIDTH = 380;
const DEFAULT_LEFT_WIDTH = 260;

const MIN_RIGHT_WIDTH = 280;
const DEFAULT_RIGHT_WIDTH = 340;

const MIN_CENTER_WIDTH = 420;

interface StudioProps {
  onOpenSettings?: () => void;
  /** Optional host-injected header bar (used by liate.dev/platform, omitted in OSS Studio). */
  topBar?: React.ReactNode;
  workspaceName?: string;
  ownerName?: string;
  ownerAvatarUrl?: string;
}

export const Studio: React.FC<StudioProps> = ({
  onOpenSettings,
  topBar,
  workspaceName,
  ownerName,
  ownerAvatarUrl,
}) => {
  const {
    tabs,
    activeTabId,
    setRuntimeStatus,
    mergeRuntimeAgents,
    runtimeStatus,
    leftPanelOpen,
    rightPanelOpen,
    toggleLeftPanel,
    toggleRightPanel,
  } = useStudioStore();
  const activeProtocol = tabs.find((t) => t.id === activeTabId)?.protocol || 'lapi';
  const [leftWidth, setLeftWidth] = useState(DEFAULT_LEFT_WIDTH);
  const [rightWidth, setRightWidth] = useState(DEFAULT_RIGHT_WIDTH);
  const [commandOpen, setCommandOpen] = useState(false);

  // Global hotkeys via react-hotkeys-hook
  useHotkeys(
    'mod+\\',
    (e) => {
      e.preventDefault();
      toggleLeftPanel();
    },
    { enableOnFormTags: true }
  );

  useHotkeys(
    'mod+k',
    (e) => {
      e.preventDefault();
      setCommandOpen((v) => !v);
    },
    { enableOnFormTags: true }
  );

  // Poll liate.cpp health every 4 seconds and load mounted agents on connect
  useEffect(() => {
    let mounted = true;
    let agentsLoadedForUrl = '';
    const check = async () => {
      const targetUrl = runtimeStatus.runtimeUrl;
      const res = await defaultLapiClient.checkHealth(targetUrl);
      if (!mounted) return;
      setRuntimeStatus({
        connected: res.connected,
        latencyMs: res.latencyMs,
        runtimeUrl: targetUrl,
        protocol: res.protocol || 'liate.blood',
        checking: false,
      });

      if (res.connected && agentsLoadedForUrl !== targetUrl) {
        const mountedAgents = await defaultLapiClient.fetchAgents(targetUrl);
        if (mounted && mountedAgents.length > 0) {
          agentsLoadedForUrl = targetUrl;
          mergeRuntimeAgents(
            mountedAgents.map((a) => {
              const rawModel = a.model || '';
              const slash = rawModel.indexOf('/');
              const provider = slash >= 0 ? rawModel.slice(0, slash) : '';
              const model = slash >= 0 ? rawModel.slice(slash + 1) : rawModel;
              return {
                id: `runtime-${a.slug}`,
                name: a.slug,
                sourceSlug: a.slug,
                endpoint: a.endpoints?.run || `/agents/${a.slug}/run`,
                method: 'POST',
                description: [
                  a.name,
                  a.version ? `v${a.version}` : '',
                  a.strategy ? `(${a.strategy})` : '',
                ]
                  .filter(Boolean)
                  .join(' '),
                payload: JSON.stringify({ prompt: '' }, null, 2),
                headers: { 'Content-Type': 'application/json' },
                auth: { type: 'none', token: '' },
                params: [],
                modelConfig: {
                  provider,
                  model,
                  temperature: 0.7,
                  maxTokens: 4096,
                },
                promptConfig: {
                  systemPrompt: '',
                  rules: [],
                },
                identityConfig: {
                  name: a.name || a.slug,
                  role: a.framework || a.sdk || a.strategy || 'Agent',
                  subagents: [],
                  rules: [],
                },
                toolsConfig: {
                  enabledTools: [],
                  mockTools: false,
                  mcpServers: [],
                },
                executionConfig: {
                  maxTurns: 5,
                  timeoutSeconds: 30,
                  hitlApproval: false,
                },
              };
            })
          );
        }
      } else if (!res.connected) {
        agentsLoadedForUrl = '';
      }
    };

    check();
    const interval = setInterval(check, 4000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [setRuntimeStatus, mergeRuntimeAgents, runtimeStatus.runtimeUrl]);

  const handleLeftResize = (delta: number) => {
    setLeftWidth((prev) => {
      const windowWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const currentRight = rightPanelOpen ? rightWidth : 0;
      const maxAllowed = Math.max(MIN_LEFT_WIDTH, Math.min(MAX_LEFT_WIDTH, windowWidth - currentRight - MIN_CENTER_WIDTH));
      const next = prev + delta;
      if (next < 140) {
        toggleLeftPanel();
        return DEFAULT_LEFT_WIDTH;
      }
      return Math.min(Math.max(next, MIN_LEFT_WIDTH), maxAllowed);
    });
  };

  const handleRightResize = (delta: number) => {
    setRightWidth((prev) => {
      const windowWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const currentLeft = leftPanelOpen ? leftWidth : 0;
      const maxAllowed = Math.max(
        MIN_RIGHT_WIDTH,
        Math.min(Math.round((windowWidth - currentLeft) * 0.5), windowWidth - currentLeft - MIN_CENTER_WIDTH)
      );
      const next = prev - delta;
      if (next < 140) {
        toggleRightPanel();
        return DEFAULT_RIGHT_WIDTH;
      }
      return Math.min(Math.max(next, MIN_RIGHT_WIDTH), maxAllowed);
    });
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-panel text-text-primary select-none">
      {topBar}
      {/* Option A: Borderless Left Sidebar on #262626 chrome + ONE spacious rounded #1c1c1c main canvas sheet */}
      <div
        className={`flex-1 flex overflow-hidden px-1.5 min-h-0 ${
          topBar ? '' : 'pt-1.5'
        }`}
      >
        {/* Left Explorer Panel — sits borderless directly on #262626 outer chrome */}
        {leftPanelOpen && (
          <>
            <div
              style={{
                width: `${leftWidth}px`,
                minWidth: `${MIN_LEFT_WIDTH}px`,
                maxWidth: `${MAX_LEFT_WIDTH}px`,
              }}
              className="shrink-0 overflow-hidden flex flex-col bg-panel"
            >
              <CollectionTree />
            </div>
            <HorizontalResizer onResize={handleLeftResize} onDoubleClick={toggleLeftPanel} />
          </>
        )}

        {/* Center Main Canvas Sheet — ONE calm rounded #1c1c1c surface */}
        <main className="@container flex-1 min-w-0 flex flex-col overflow-hidden rounded-lg bg-ovl">
          <BreadcrumbBar workspaceName={workspaceName} />
          {!activeTabId ? (
            <StudioEmptyState
              workspaceName={workspaceName}
              ownerName={ownerName}
              ownerAvatarUrl={ownerAvatarUrl}
              onOpenSettings={onOpenSettings}
            />
          ) : activeProtocol === 'agent-spec' ? (
            <AgentSpecEditor />
          ) : activeProtocol === 'agents-api' || activeProtocol === 'http' ? (
            <AgentsApiRunner />
          ) : activeProtocol === 'flow' ? (
            <FlowCanvas />
          ) : activeProtocol === 'doc' ? (
            <DocEditor docId={activeTabId} />
          ) : activeProtocol === 'dataset' ? (
            <DatasetTable />
          ) : activeProtocol === 'diff' ? (
            <SpecDiffViewer />
          ) : (
            <AgentPage />
          )}
        </main>

        {/* Right Agent Config Sheet (closed by default; resizable up to 50%) */}
        {rightPanelOpen && (
          <>
            <HorizontalResizer onResize={handleRightResize} onDoubleClick={toggleRightPanel} />
            <div
              style={{
                width: `${rightWidth}px`,
                minWidth: `${MIN_RIGHT_WIDTH}px`,
                maxWidth: '50%',
              }}
              className="shrink-0 overflow-hidden flex flex-col rounded-lg bg-ovl"
            >
              <RightSidebar />
            </div>
          </>
        )}
      </div>

      {/* Bottom Status Bar with Left & Right Panel Collapse Toggles */}
      <StatusBar
        leftPanelOpen={leftPanelOpen}
        rightPanelOpen={rightPanelOpen}
        toggleLeftPanel={toggleLeftPanel}
        toggleRightPanel={toggleRightPanel}
        onOpenSettings={onOpenSettings}
      />

      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        onOpenSettings={onOpenSettings}
      />
    </div>
  );
};

// Backwards-compatible export alias
export const Workspace = Studio;

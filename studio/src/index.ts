'use client';

// Core Components
export { AgentRunner } from './components/runner/AgentRunner';
export { AgentsApiRunner } from './components/runner/AgentsApiRunner';
export { AgentPage } from './components/agent/AgentPage';
export { AgentSpecEditor } from './components/agent/AgentSpecEditor';
export { TraceViewer } from './components/trace/TraceViewer';
export { CollectionTree } from './components/collection/CollectionTree';
export { BlockEditor } from './components/editor/BlockEditor';
export { SkillsBrowser } from './components/skills/SkillsBrowser';
export { RightSidebar } from './components/panels/RightSidebar';

// Layout & UI
export { HeaderBar } from './components/layout/HeaderBar';
export { StatusBar } from './components/layout/StatusBar';
export { AgentAvatar } from './components/ui/AgentAvatar';
export { CodeEditor } from './components/ui/CodeEditor';
export { MethodDropdown } from './components/ui/MethodDropdown';
export { SlidingCapsules } from './components/ui/SlidingCapsules';
export { ThemedNumberInput } from './components/ui/ThemedNumberInput';
export { EnvironmentDropdown } from './components/ui/EnvironmentDropdown';
export { HorizontalResizer, VerticalResizer } from './components/ui/ResizablePanels';

// Pages
export { Studio, Workspace } from './pages/Studio';
export { SettingsModal } from './pages/Settings';
export { App } from './App';

// Store & Types
export {
  useStudioStore,
  toLiateJson,
  type AgentSpec,
  type AgentModelConfig,
  type StudioTab,
  type BlockTab,
  type ResponseTab,
  type RightTab,
} from './store/studioStore';
export { useWorkspaceRegistry } from './store/workspaceRegistry';

// LAPI Client & Types
export {
  LapiClient,
  defaultLapiClient,
  type RunStep,
  type RunAgentParams,
  type RunAgentResult,
} from './lib/lapiClient';

// Host Adapter Contract (Local OSS vs liate.dev/platform)
export {
  localStudioAdapter,
  configureStudioAdapter,
  getStudioAdapter,
  studioApiUrl,
  studioFetch,
  type StudioMode,
  type StudioAdapter,
} from './lib/studioAdapter';

import React, { useEffect, useState } from 'react';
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
import { AgentSpec } from '../../../store/studioStore';
import { studioFetch } from '../../../lib/studioAdapter';
import { SlidingCapsules } from '../../ui/SlidingCapsules';
import { HugeiconsIcon } from '@hugeicons/react';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import HammerIcon from '@hugeicons/core-free-icons/HammerIcon';
import McpServerIcon from '@hugeicons/core-free-icons/McpServerIcon';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';
import ArrowRight01Icon from '@hugeicons/core-free-icons/ArrowRight01Icon';
import Tick02Icon from '@hugeicons/core-free-icons/Tick02Icon';

export interface WorkspaceMcpServer {
  name: string;
  transport: 'http' | 'sse' | 'stdio';
  url?: string;
  command?: string;
  args?: string[];
  headerKeys?: string[];
  envKeys?: string[];
  source: 'workspace' | 'global' | 'inline';
}

interface DiscoveredMcpTool {
  name: string;
  description: string;
}

interface ToolsLayerProps {
  agent: AgentSpec;
  updateActiveAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
}

type TransportOption = 'auto' | 'stdio' | 'http' | 'sse';

const TRANSPORT_OPTIONS: Array<{ value: TransportOption; label: string }> = [
  { value: 'auto', label: 'auto detect' },
  { value: 'stdio', label: 'stdio (uvx / npx)' },
  { value: 'http', label: 'http (streamable)' },
  { value: 'sse', label: 'sse' },
];

const TransportDropdown: React.FC<{
  value: TransportOption;
  onChange: (value: TransportOption) => void;
}> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-start',
    whileElementsMounted: autoUpdate,
    middleware: [offset(4), flip(), shift({ padding: 8 })],
  });
  const dismiss = useDismiss(context);
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);

  const current = TRANSPORT_OPTIONS.find((o) => o.value === value) || TRANSPORT_OPTIONS[0];

  return (
    <>
      <button
        ref={refs.setReference}
        type="button"
        {...getReferenceProps({ onClick: () => setOpen((v) => !v) })}
        className="h-7 px-2 rounded bg-ovl hover:bg-[#242424] text-[11px] font-mono text-text-primary flex items-center justify-between gap-1.5 focus:outline-none cursor-pointer w-full"
      >
        <span className="truncate">{current.label}</span>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={11}
          className={`text-text-secondary shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-text-primary' : ''
          }`}
        />
      </button>

      {open && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            {...getFloatingProps()}
            className="w-48 max-h-56 overflow-y-auto rounded-lg bg-[#2a2a2a] p-1 space-y-0.5 z-[100] select-none"
          >
            {TRANSPORT_OPTIONS.map((opt) => {
              const selected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full h-7 shrink-0 px-2 rounded-md flex items-center justify-between gap-2 text-left font-mono text-[11px] transition cursor-pointer focus:outline-none ${
                    selected
                      ? 'bg-[#363636] text-[#EDEDED]'
                      : 'text-[#999999] hover:bg-[#303030] hover:text-[#EDEDED]'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {selected && (
                    <HugeiconsIcon icon={Tick02Icon} size={11} className="text-[#EDEDED] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </FloatingPortal>
      )}
    </>
  );
};

function parseCommandLine(input: string): { command: string; args: string[] } {
  const parts = input.match(/(?:[^\s"]+|"[^"]*")+/g)?.map((p) => p.replace(/^"|"$/g, '')) || [];
  return { command: parts[0] || '', args: parts.slice(1) };
}

function detectTransport(
  selected: TransportOption,
  target: string
): 'stdio' | 'http' | 'sse' {
  if (selected !== 'auto') return selected;
  if (/^https?:\/\//i.test(target)) {
    return /\/sse(\?|$)/i.test(target) ? 'sse' : 'http';
  }
  return 'stdio';
}

export const ToolsLayer: React.FC<ToolsLayerProps> = ({ agent, updateActiveAgent }) => {
  const [newToolInput, setNewToolInput] = useState('');

  // Real .liate/mcp.json + ~/.liate/liate_mcp.json state
  const [servers, setServers] = useState<WorkspaceMcpServer[]>([]);
  const [toolsByServer, setToolsByServer] = useState<Record<string, DiscoveredMcpTool[]>>({});
  const [loadingServer, setLoadingServer] = useState<Record<string, boolean>>({});
  const [errorByServer, setErrorByServer] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [toolFilter, setToolFilter] = useState<Record<string, string>>({});

  // Inline Add / Boot MCP form (HTTP, SSE, stdio uvx/npx)
  const [adding, setAdding] = useState(false);
  const [srvName, setSrvName] = useState('');
  const [srvTransport, setSrvTransport] = useState<TransportOption>('auto');
  const [srvTarget, setSrvTarget] = useState('');
  const [srvMetaJson, setSrvMetaJson] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [probingInline, setProbingInline] = useState(false);
  const [inlineResult, setInlineResult] = useState<{
    ok: boolean;
    transport: string;
    tools: DiscoveredMcpTool[];
    error?: string;
  } | null>(null);

  const attachedServers = agent.toolsConfig.mcpServers || [];
  const enabledMcpTools = agent.toolsConfig.enabledMcpTools || {};

  const fetchToolsFor = async (serverName: string, refresh = false) => {
    setLoadingServer((prev) => ({ ...prev, [serverName]: true }));
    setErrorByServer((prev) => {
      const next = { ...prev };
      delete next[serverName];
      return next;
    });
    try {
      const res = await fetch(
        `/api/mcp/${encodeURIComponent(serverName)}/tools${refresh ? '?refresh=1' : ''}`
      );
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && Array.isArray(data.tools)) {
        setToolsByServer((prev) => ({ ...prev, [serverName]: data.tools }));
      } else {
        setErrorByServer((prev) => ({
          ...prev,
          [serverName]: data?.error || `HTTP ${res.status}`,
        }));
      }
    } catch (err) {
      setErrorByServer((prev) => ({
        ...prev,
        [serverName]: err instanceof Error ? err.message : 'Discovery failed',
      }));
    } finally {
      setLoadingServer((prev) => ({ ...prev, [serverName]: false }));
    }
  };

  useEffect(() => {
    studioFetch('/api/mcp')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!Array.isArray(data?.servers)) return;
        setServers(data.servers as WorkspaceMcpServer[]);
      })
      .catch(() => {});
  }, []);

  const handleRegisterTool = () => {
    if (!newToolInput.trim()) return;
    const trimmed = newToolInput.trim();
    if (!agent.toolsConfig.enabledTools.includes(trimmed)) {
      updateActiveAgent((ag) => ({
        ...ag,
        toolsConfig: {
          ...ag.toolsConfig,
          enabledTools: [...ag.toolsConfig.enabledTools, trimmed],
        },
      }));
    }
    setNewToolInput('');
  };

  const toggleServerAttached = (serverName: string) => {
    const isAttached = attachedServers.includes(serverName);
    updateActiveAgent((ag) => {
      const current = ag.toolsConfig.mcpServers || [];
      const nextServers = isAttached
        ? current.filter((s) => s !== serverName)
        : [...current, serverName];
      return {
        ...ag,
        toolsConfig: {
          ...ag.toolsConfig,
          mcpServers: nextServers,
        },
      };
    });
    if (!isAttached && !toolsByServer[serverName] && !loadingServer[serverName]) {
      void fetchToolsFor(serverName);
    }
  };

  const toggleMcpTool = (serverName: string, toolName: string) => {
    updateActiveAgent((ag) => {
      const currentMap = ag.toolsConfig.enabledMcpTools || {};
      const list = currentMap[serverName] || [];
      const nextList = list.includes(toolName)
        ? list.filter((t) => t !== toolName)
        : [...list, toolName];
      const currentServers = ag.toolsConfig.mcpServers || [];
      const nextServers =
        nextList.length > 0 && !currentServers.includes(serverName)
          ? [...currentServers, serverName]
          : currentServers;
      return {
        ...ag,
        toolsConfig: {
          ...ag.toolsConfig,
          mcpServers: nextServers,
          enabledMcpTools: {
            ...currentMap,
            [serverName]: nextList,
          },
        },
      };
    });
  };

  const buildPayload = () => {
    const cleanName = srvName.trim();
    const cleanTarget = srvTarget.trim();
    if (!cleanTarget) {
      return { error: 'Enter a URL (http/sse) or command (uvx/npx ...).' };
    }
    const resolvedTransport = detectTransport(srvTransport, cleanTarget);
    let extraMeta: Record<string, string> | undefined;
    if (srvMetaJson.trim()) {
      try {
        const parsed = JSON.parse(srvMetaJson);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return { error: 'Headers/Env must be a JSON object.' };
        }
        extraMeta = Object.fromEntries(
          Object.entries(parsed as Record<string, unknown>).map(([k, v]) => [k, String(v)])
        );
      } catch {
        return { error: 'Invalid JSON in Headers/Env.' };
      }
    }

    if (resolvedTransport === 'stdio') {
      const { command, args } = parseCommandLine(cleanTarget);
      return {
        payload: {
          name: cleanName || command || 'inline-mcp',
          transport: 'stdio' as const,
          command,
          args,
          ...(extraMeta ? { env: extraMeta } : {}),
        },
      };
    }

    return {
      payload: {
        name: cleanName || 'inline-mcp',
        transport: resolvedTransport,
        url: cleanTarget,
        ...(extraMeta ? { headers: extraMeta } : {}),
      },
    };
  };

  const handleTestInline = async () => {
    setFormError(null);
    setInlineResult(null);
    const built = buildPayload();
    if (built.error || !built.payload) {
      setFormError(built.error || 'Invalid MCP input');
      return;
    }
    setProbingInline(true);
    try {
      const res = await studioFetch('/api/mcp/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(built.payload),
      });
      const data = await res.json().catch(() => null);
      setInlineResult({
        ok: Boolean(res.ok && data?.ok),
        transport: data?.transport || built.payload.transport,
        tools: Array.isArray(data?.tools) ? data.tools : [],
        error: data?.error || (!res.ok ? `HTTP ${res.status}` : undefined),
      });
    } catch (err) {
      setInlineResult({
        ok: false,
        transport: built.payload.transport,
        tools: [],
        error: err instanceof Error ? err.message : 'Probe failed',
      });
    } finally {
      setProbingInline(false);
    }
  };

  const handleSaveServer = async () => {
    setFormError(null);
    if (!srvName.trim()) {
      setFormError('Enter a server name (e.g. time, agentmail).');
      return;
    }
    const built = buildPayload();
    if (built.error || !built.payload) {
      setFormError(built.error || 'Invalid MCP input');
      return;
    }
    try {
      const res = await studioFetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(built.payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setFormError(data?.error || `HTTP ${res.status}`);
        return;
      }
      const cleanName = srvName.trim();
      setServers(data.servers || []);
      setExpanded((prev) => ({ ...prev, [cleanName]: true }));
      updateActiveAgent((ag) => ({
        ...ag,
        toolsConfig: {
          ...ag.toolsConfig,
          mcpServers: (ag.toolsConfig.mcpServers || []).includes(cleanName)
            ? ag.toolsConfig.mcpServers || []
            : [...(ag.toolsConfig.mcpServers || []), cleanName],
        },
      }));
      setSrvName('');
      setSrvTarget('');
      setSrvMetaJson('');
      setSrvTransport('auto');
      setInlineResult(null);
      setAdding(false);
      void fetchToolsFor(cleanName, true);
    } catch {
      setFormError('Studio server offline');
    }
  };

  const handleDeleteServer = async (name: string) => {
    try {
      const res = await studioFetch(`/api/mcp/${encodeURIComponent(name)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setServers(data.servers || []);
        setToolsByServer((prev) => {
          const next = { ...prev };
          delete next[name];
          return next;
        });
        updateActiveAgent((ag) => ({
          ...ag,
          toolsConfig: {
            ...ag.toolsConfig,
            mcpServers: (ag.toolsConfig.mcpServers || []).filter((s) => s !== name),
          },
        }));
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-3 font-sans text-xs">
      {/* Tool Execution Mode */}
      <div className="flex items-center justify-between p-2 rounded bg-[#232323]">
        <div>
          <span className="text-text-primary font-medium block">Tool Execution Mode</span>
          <span className="text-[11px] text-text-secondary">
            Simulate tool responses or dispatch live tool execution
          </span>
        </div>
        <SlidingCapsules
          options={[
            { id: 'mock', label: 'MOCK SIMULATION' },
            { id: 'live', label: 'LIVE DISPATCH' },
          ]}
          activeId={agent.toolsConfig.mockTools ? 'mock' : 'live'}
          onChange={(id) =>
            updateActiveAgent((ag) => ({
              ...ag,
              toolsConfig: { ...ag.toolsConfig, mockTools: id === 'mock' },
            }))
          }
        />
      </div>

      {/* Registered Local Tools */}
      <div>
        <label className="text-[11px] text-text-secondary block mb-1">Registered Local Tools</label>
        <div className="space-y-1.5 mb-2">
          {agent.toolsConfig.enabledTools.map((t, idx) => (
            <div
              key={t}
              className="flex items-center justify-between py-1.5 px-2.5 rounded bg-[#232323]"
            >
              <span className="font-mono text-xs text-text-primary flex items-center gap-1.5">
                <HugeiconsIcon icon={HammerIcon} size={12} className="text-[#999999]" />
                {t}
              </span>
              <button
                type="button"
                onClick={() => {
                  const updated = agent.toolsConfig.enabledTools.filter((_, i) => i !== idx);
                  updateActiveAgent((ag) => ({
                    ...ag,
                    toolsConfig: { ...ag.toolsConfig, enabledTools: updated },
                  }));
                }}
                className="text-text-secondary hover:text-[#EDEDED] cursor-pointer"
                title="Remove Tool"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={12} />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 max-w-sm">
          <input
            type="text"
            value={newToolInput}
            onChange={(e) => setNewToolInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleRegisterTool();
            }}
            placeholder="+ Register tool (e.g. builtin:math)..."
            className="flex-1 bg-[#232323] px-2.5 py-1 rounded text-xs font-mono text-text-primary focus:outline-none"
          />
          <button
            type="button"
            onClick={handleRegisterTool}
            className="flex items-center gap-1 px-2.5 py-1 bg-[#2a2a2a] hover:bg-[#333333] text-[#EDEDED] rounded text-xs transition cursor-pointer"
          >
            <HugeiconsIcon icon={PlusSignIcon} size={12} />
            <span>Register</span>
          </button>
        </div>
      </div>

      {/* Real MCP Servers (.liate/mcp.json + Inline HTTP / SSE / stdio uvx & npx) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label className="text-[11px] text-text-secondary">
              MCP Servers (.liate/mcp.json)
            </label>
            <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-[#232323] text-text-secondary">
              {servers.length} loaded · {attachedServers.length} attached
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setAdding((v) => !v);
              setFormError(null);
              setInlineResult(null);
            }}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#2a2a2a] hover:bg-[#343434] text-[10.5px] font-medium text-[#EDEDED] transition cursor-pointer"
          >
            <HugeiconsIcon icon={adding ? Cancel01Icon : PlusSignIcon} size={11} />
            <span>{adding ? 'Close' : 'Add MCP'}</span>
          </button>
        </div>

        {/* Inline Add & Boot Form (HTTP, SSE, stdio uvx/npx) */}
        {adding && (
          <div className="p-2.5 rounded bg-[#232323] space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={srvName}
                onChange={(e) => setSrvName(e.target.value)}
                placeholder="name (e.g. time)"
                className="h-7 px-2 rounded bg-ovl text-[11px] font-mono text-text-primary focus:outline-none"
              />
              <TransportDropdown value={srvTransport} onChange={setSrvTransport} />
              <input
                type="text"
                value={srvTarget}
                onChange={(e) => setSrvTarget(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleTestInline();
                }}
                placeholder="uvx mcp-server-time | npx -y pkg | https://.../mcp"
                className="sm:col-span-2 h-7 px-2 rounded bg-ovl text-[11px] font-mono text-text-primary focus:outline-none"
              />
            </div>

            <input
              type="text"
              value={srvMetaJson}
              onChange={(e) => setSrvMetaJson(e.target.value)}
              placeholder='Optional headers (http/sse) or env (stdio) JSON, e.g. {"x-api-key": "$AGENTMAIL_API_KEY"}'
              className="w-full h-7 px-2 rounded bg-ovl text-[10.5px] font-mono text-text-primary focus:outline-none"
            />

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10.5px] text-status-error">{formError || ''}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={probingInline}
                  onClick={() => void handleTestInline()}
                  className="h-6 px-2.5 rounded bg-[#2d2d2d] hover:bg-[#383838] text-[10.5px] font-mono text-[#EDEDED] transition cursor-pointer disabled:opacity-60"
                >
                  {probingInline ? 'Booting...' : 'Test & Boot'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveServer()}
                  className="h-6 px-3 rounded bg-[#EDEDED] hover:bg-white text-[#141414] text-[10.5px] font-semibold transition cursor-pointer"
                >
                  Save to .liate/mcp.json
                </button>
              </div>
            </div>

            {inlineResult && (
              <div
                className={`p-2 rounded text-[10.5px] font-mono bg-ovl ${
 inlineResult.ok ? 'text-status-success' : 'text-status-error'
 }`}
              >
                {inlineResult.ok
                  ? `Connected (${inlineResult.transport}) — ${inlineResult.tools.length} tool(s): ${
                      inlineResult.tools.map((t) => t.name).join(', ') || 'none'
                    }`
                  : `Failed (${inlineResult.transport}): ${inlineResult.error || 'unknown error'}`}
              </div>
            )}
          </div>
        )}

        {/* Loaded Servers List */}
        {servers.length === 0 ? (
          <div className="py-3 px-3 rounded text-[11px] text-text-secondary">
            No MCP servers found in <code className="text-text-primary font-mono">.liate/mcp.json</code>.
            Click <span className="text-[#EDEDED] font-medium">+ Add MCP</span> to connect HTTP, SSE, or
            stdio (<code className="font-mono">uvx</code> / <code className="font-mono">npx</code>) servers.
          </div>
        ) : (
          <div className="space-y-1.5">
            {servers.map((srv) => {
              const isAttached = attachedServers.includes(srv.name);
              const isExp = Boolean(expanded[srv.name]);
              const isLoading = Boolean(loadingServer[srv.name]);
              const tools = toolsByServer[srv.name] || [];
              const err = errorByServer[srv.name];
              const selectedTools = enabledMcpTools[srv.name] || [];
              const filterText = (toolFilter[srv.name] || '').trim().toLowerCase();
              const visibleTools = filterText
                ? tools.filter(
                    (t) =>
                      t.name.toLowerCase().includes(filterText) ||
                      t.description.toLowerCase().includes(filterText)
                  )
                : tools;

              return (
                <div
                  key={srv.name}
                  className="rounded bg-[#232323] overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isAttached}
                        onClick={() => toggleServerAttached(srv.name)}
                        title={isAttached ? 'Detach from agent' : 'Attach to agent'}
                        className={`relative w-7 h-4 rounded-full transition-colors shrink-0 cursor-pointer ${
                          isAttached ? 'bg-[#EDEDED]' : 'bg-[#3a3a3a]'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 w-3 h-3 rounded-full transition-all duration-150 ${
                            isAttached ? 'left-[14px] bg-[#141414]' : 'left-0.5 bg-[#999999]'
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const next = !isExp;
                          setExpanded((prev) => ({ ...prev, [srv.name]: next }));
                          if (next && !toolsByServer[srv.name] && !loadingServer[srv.name]) {
                            void fetchToolsFor(srv.name);
                          }
                        }}
                        className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                      >
                        <HugeiconsIcon
                          icon={isExp ? ArrowDown01Icon : ArrowRight01Icon}
                          size={11}
                          className="text-[#999999] shrink-0"
                        />
                        <HugeiconsIcon
                          icon={McpServerIcon}
                          size={12}
                          className="text-[#999999] shrink-0"
                        />
                        <span className="font-mono text-[11.5px] font-medium text-[#EDEDED] truncate">
                          {srv.name}
                        </span>
                        <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-[#2c2c2c] text-[#999999] shrink-0">
                          {srv.transport}
                        </span>
                        <span className="text-[9px] font-mono text-text-secondary/70 truncate hidden sm:inline">
                          {srv.url || [srv.command, ...(srv.args || [])].filter(Boolean).join(' ')}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setExpanded((prev) => ({ ...prev, [srv.name]: true }));
                          void fetchToolsFor(srv.name, true);
                        }}
                        className="text-[10px] font-mono text-[#999999] hover:text-[#EDEDED] cursor-pointer"
                        title="Boot MCP and refresh tools/list"
                      >
                        {isLoading
                          ? 'booting...'
                          : err
                          ? 'retry'
                          : tools.length > 0
                          ? `${selectedTools.length}/${tools.length} tools`
                          : 'discover'}
                      </button>

                      {srv.source === 'workspace' && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteServer(srv.name)}
                          className="text-[#999999] hover:text-[#EDEDED] cursor-pointer"
                          title={`Remove ${srv.name} from .liate/mcp.json`}
                        >
                          <HugeiconsIcon icon={Cancel01Icon} size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {isExp && (
                    <div className="px-3 py-2 border-t border-border/30 bg-ovl/60 space-y-2">
                      {isLoading ? (
                        <div className="text-[10.5px] font-mono text-text-secondary">
                          Booting {srv.transport} MCP server & running tools/list...
                        </div>
                      ) : err ? (
                        <div className="text-[10.5px] font-mono text-status-error flex items-center justify-between gap-2">
                          <span className="truncate">{err}</span>
                          <button
                            type="button"
                            onClick={() => void fetchToolsFor(srv.name, true)}
                            className="text-[#EDEDED] hover:underline shrink-0 cursor-pointer"
                          >
                            Retry
                          </button>
                        </div>
                      ) : tools.length === 0 ? (
                        <div className="text-[10.5px] text-text-secondary">
                          No tools discovered yet. Click <span className="font-mono">discover</span> to boot this MCP server.
                        </div>
                      ) : (
                        <>
                          {tools.length > 5 && (
                            <input
                              type="text"
                              value={toolFilter[srv.name] || ''}
                              onChange={(e) =>
                                setToolFilter((prev) => ({ ...prev, [srv.name]: e.target.value }))
                              }
                              placeholder={`Filter ${tools.length} tools...`}
                              className="w-full h-6 px-2 rounded bg-[#232323] text-[10.5px] font-mono text-text-primary focus:outline-none"
                            />
                          )}
                          <div className="max-h-40 overflow-y-auto space-y-0.5">
                            {visibleTools.map((tool) => {
                              const checked = selectedTools.includes(tool.name);
                              return (
                                <div
                                  key={tool.name}
                                  onClick={() => toggleMcpTool(srv.name, tool.name)}
                                  className="flex items-center justify-between gap-3 px-2 py-1.5 rounded hover:bg-[#2a2a2a] transition-colors cursor-pointer"
                                  title={tool.description || tool.name}
                                >
                                  <div className="min-w-0">
                                    <span
                                      className={`font-mono text-[11px] block truncate ${
                                        checked ? 'text-[#EDEDED] font-medium' : 'text-[#999999]'
                                      }`}
                                    >
                                      {tool.name}
                                    </span>
                                    {tool.description && (
                                      <span className="text-[10px] text-text-secondary/80 line-clamp-1 block">
                                        {tool.description}
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={checked}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleMcpTool(srv.name, tool.name);
                                    }}
                                    className={`relative w-6 h-3.5 rounded-full transition-colors shrink-0 cursor-pointer ${
                                      checked ? 'bg-[#EDEDED]' : 'bg-[#3a3a3a]'
                                    }`}
                                  >
                                    <span
                                      className={`absolute top-0.5 w-2.5 h-2.5 rounded-full transition-all duration-150 ${
                                        checked ? 'left-[12px] bg-[#141414]' : 'left-0.5 bg-[#999999]'
                                      }`}
                                    />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

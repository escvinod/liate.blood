import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { type AgentSpec } from '../../store/studioStore';
import { studioFetch } from '../../lib/studioAdapter';
import { ThemeSelect } from '../ui/ThemeSelect';
import { HugeiconsIcon } from '@hugeicons/react';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';
import ArrowRight01Icon from '@hugeicons/core-free-icons/ArrowRight01Icon';
import RefreshIcon from '@hugeicons/core-free-icons/RefreshIcon';
import Search01Icon from '@hugeicons/core-free-icons/Search01Icon';

interface McpServerEntry {
  name: string;
  transport: 'http' | 'sse' | 'stdio';
  url?: string;
  command?: string;
  args?: string[];
}

interface DiscoveredMcpTool {
  name: string;
  description: string;
}

interface McpConfigPanelProps {
  agent: AgentSpec;
  onPatchAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
  headerSlot?: HTMLElement | null;
}

export const McpConfigPanel: React.FC<McpConfigPanelProps> = ({
  agent,
  onPatchAgent,
  headerSlot,
}) => {
  const [servers, setServers] = useState<McpServerEntry[]>([]);
  const [toolsByServer, setToolsByServer] = useState<Record<string, DiscoveredMcpTool[]>>({});
  const [toolFilter, setToolFilter] = useState('');
  const [loadingServer, setLoadingServer] = useState<Record<string, boolean>>({});
  const [errorByServer, setErrorByServer] = useState<Record<string, string>>({});
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  // Add MCP form (stdio / http / sse)
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [transport, setTransport] = useState<'auto' | 'stdio' | 'http' | 'sse'>('auto');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const attachedServers = agent.toolsConfig?.mcpServers || [];
  const enabledMcpTools = agent.toolsConfig?.enabledMcpTools || {};

  const fetchToolsFor = async (serverName: string, refresh = false) => {
    setLoadingServer((prev) => ({ ...prev, [serverName]: true }));
    setErrorByServer((prev) => {
      const next = { ...prev };
      delete next[serverName];
      return next;
    });
    try {
      const res = await studioFetch(
        `/api/mcp/${encodeURIComponent(serverName)}/tools${refresh ? '?refresh=1' : ''}`
      );
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && Array.isArray(data.tools)) {
        setToolsByServer((prev) => ({ ...prev, [serverName]: data.tools as DiscoveredMcpTool[] }));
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

  // Load servers AND auto-discover tools for every configured server so all tools + descriptions show immediately
  useEffect(() => {
    studioFetch('/api/mcp')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!Array.isArray(d?.servers)) return;
        const list = d.servers as McpServerEntry[];
        setServers(list);
        for (const s of list) {
          void fetchToolsFor(s.name);
        }
      })
      .catch(() => {});
  }, []);

  const toggleServer = (serverName: string) => {
    onPatchAgent((ag) => {
      const current = ag.toolsConfig.mcpServers || [];
      const next = current.includes(serverName)
        ? current.filter((n) => n !== serverName)
        : [...current, serverName];
      return { ...ag, toolsConfig: { ...ag.toolsConfig, mcpServers: next } };
    });
  };

  const toggleTool = (serverName: string, toolName: string) => {
    onPatchAgent((ag) => {
      const currentServers = ag.toolsConfig.mcpServers || [];
      const nextServers = currentServers.includes(serverName)
        ? currentServers
        : [...currentServers, serverName];
      const currentMap = ag.toolsConfig.enabledMcpTools || {};
      const currentList = currentMap[serverName] || [];
      const nextList = currentList.includes(toolName)
        ? currentList.filter((t) => t !== toolName)
        : [...currentList, toolName];
      return {
        ...ag,
        toolsConfig: {
          ...ag.toolsConfig,
          mcpServers: nextServers,
          enabledMcpTools: { ...currentMap, [serverName]: nextList },
        },
      };
    });
  };

  const setAllTools = (serverName: string, list: string[]) => {
    onPatchAgent((ag) => {
      const currentServers = ag.toolsConfig.mcpServers || [];
      const nextServers =
        list.length > 0 && !currentServers.includes(serverName)
          ? [...currentServers, serverName]
          : currentServers;
      return {
        ...ag,
        toolsConfig: {
          ...ag.toolsConfig,
          mcpServers: nextServers,
          enabledMcpTools: { ...(ag.toolsConfig.enabledMcpTools || {}), [serverName]: list },
        },
      };
    });
  };

  const handleSave = async () => {
    setFormError(null);
    const cleanName = name.trim();
    const cleanTarget = target.trim();
    if (!cleanName || !cleanTarget) {
      setFormError('Enter server name and URL or command');
      return;
    }
    const isUrl = /^https?:\/\//i.test(cleanTarget);
    const chosenTransport: 'stdio' | 'http' | 'sse' =
      transport === 'auto'
        ? isUrl
          ? /\/sse(\?|$)/i.test(cleanTarget)
            ? 'sse'
            : 'http'
          : 'stdio'
        : transport;
    const parts =
      chosenTransport === 'stdio'
        ? cleanTarget.match(/(?:[^\s"]+|"[^"]*")+/g)?.map((p) => p.replace(/^"|"$/g, '')) || []
        : [];

    setSaving(true);
    try {
      const res = await studioFetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          chosenTransport === 'stdio'
            ? { name: cleanName, transport: 'stdio', command: parts[0], args: parts.slice(1) }
            : { name: cleanName, transport: chosenTransport, url: cleanTarget }
        ),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setFormError(data?.error || 'Failed to save MCP server');
        return;
      }
      setServers((data.servers || []) as McpServerEntry[]);
      if (!attachedServers.includes(cleanName)) {
        onPatchAgent((ag) => ({
          ...ag,
          toolsConfig: {
            ...ag.toolsConfig,
            mcpServers: [...(ag.toolsConfig.mcpServers || []), cleanName],
          },
        }));
      }
      setName('');
      setTarget('');
      setTransport('auto');
      setAdding(false);
      toast.success(`Added ${cleanName} (${chosenTransport})`);
      void fetchToolsFor(cleanName, true);
    } catch {
      setFormError('Studio server offline');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (slug: string) => {
    try {
      const res = await studioFetch(`/api/mcp/${encodeURIComponent(slug)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setServers((data.servers || []) as McpServerEntry[]);
        onPatchAgent((ag) => {
          const nextMap = { ...(ag.toolsConfig.enabledMcpTools || {}) };
          delete nextMap[slug];
          return {
            ...ag,
            toolsConfig: {
              ...ag.toolsConfig,
              mcpServers: (ag.toolsConfig.mcpServers || []).filter((n) => n !== slug),
              enabledMcpTools: nextMap,
            },
          };
        });
        toast.success(`Removed ${slug}`);
      }
    } catch {
      // ignore
    }
  };

  const totalDiscovered = Object.values(toolsByServer).reduce((sum, list) => sum + list.length, 0);
  const query = toolFilter.trim().toLowerCase();

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full">
      {headerSlot &&
        createPortal(
          <div className="flex items-center gap-2.5">
            <span className="text-[10.5px] font-mono text-text-secondary hidden sm:inline">
              {servers.length} · {totalDiscovered}t
            </span>
            <button
              type="button"
              onClick={() => setAdding((v) => !v)}
              className="h-5.5 px-2 rounded hover:bg-element text-[11px] font-medium text-text-primary flex items-center gap-1 transition cursor-pointer shrink-0"
            >
              <HugeiconsIcon icon={adding ? Cancel01Icon : PlusSignIcon} size={11} />
              <span>{adding ? 'Cancel' : 'Add MCP'}</span>
            </button>
          </div>,
          headerSlot
        )}

      {/* Top bar */}
      <div className="px-3 py-2 border-b border-border/60 space-y-2 shrink-0">
        {/* Flat Add MCP form — zero nested box wrapper */}
        {adding && (
          <div className="pt-1 pb-2 border-b border-border/50 space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="server-name"
                className="h-7 px-2.5 rounded-md bg-element font-mono text-[11px] text-text-primary placeholder:text-text-secondary/55 focus:outline-none select-text"
              />
              <ThemeSelect
                value={transport}
                onChange={(v) => setTransport(v as 'auto' | 'stdio' | 'http' | 'sse')}
                options={[
                  { value: 'auto', label: 'Auto detect' },
                  { value: 'stdio', label: 'stdio (uvx / npx)' },
                  { value: 'http', label: 'http' },
                  { value: 'sse', label: 'sse' },
                ]}
              />
            </div>
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSave();
              }}
              placeholder="uvx mcp-server-time, npx -y pkg, or https://..."
              className="w-full h-7 px-2.5 rounded-md bg-element font-mono text-[11px] text-text-primary placeholder:text-text-secondary/55 focus:outline-none select-text"
            />
            {formError && <div className="text-[10px] text-status-error">{formError}</div>}
            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="h-6.5 px-3 rounded-md bg-btn-primary hover:bg-btn-primary-hover text-btn-primary-text text-[11px] font-medium cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save MCP'}
              </button>
            </div>
          </div>
        )}

        {/* Global search across all servers & tools */}
        <div className="relative flex items-center">
          <HugeiconsIcon icon={Search01Icon} size={12} className="absolute left-2.5 text-text-secondary" />
          <input
            type="text"
            value={toolFilter}
            onChange={(e) => setToolFilter(e.target.value)}
            placeholder="Filter servers, tools, or descriptions..."
            className="w-full h-7 pl-7.5 pr-2 rounded-md bg-element text-[11px] text-text-primary placeholder:text-text-secondary/55 focus:outline-none select-text"
          />
        </div>
      </div>

      {/* Full-height scrollable servers + ALL tools with toggles & descriptions */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-4">
        {servers.length === 0 ? (
          <div className="py-10 text-center text-[11.5px] text-text-secondary">
            No MCP servers configured — click <strong>+ Add MCP</strong> above.
          </div>
        ) : (
          servers.map((srv) => {
            const isOn = attachedServers.includes(srv.name);
            const isOpen = !collapsed[srv.name];
            const isLoading = Boolean(loadingServer[srv.name]);
            const tools = toolsByServer[srv.name] || [];
            const err = errorByServer[srv.name];
            const selectedToolList = enabledMcpTools[srv.name] || [];
            const visibleTools = query
              ? tools.filter(
                  (t) =>
                    t.name.toLowerCase().includes(query) ||
                    (t.description || '').toLowerCase().includes(query) ||
                    srv.name.toLowerCase().includes(query)
                )
              : tools;

            if (query && !srv.name.toLowerCase().includes(query) && visibleTools.length === 0) {
              return null;
            }

            const targetText =
              srv.url || [srv.command, ...(srv.args || [])].filter(Boolean).join(' ') || 'configured';

            return (
              <section key={srv.name} className="space-y-1.5">
                {/* Server Header */}
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/60">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsed((prev) => ({ ...prev, [srv.name]: !prev[srv.name] }))
                    }
                    className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer focus:outline-none"
                  >
                    <HugeiconsIcon
                      icon={isOpen ? ArrowDown01Icon : ArrowRight01Icon}
                      size={12}
                      className="text-text-secondary shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[12px] font-semibold text-text-primary truncate">
                          {srv.name}
                        </span>
                        <span className="text-[9.5px] font-mono px-1 rounded bg-element text-text-secondary shrink-0">
                          {srv.transport}
                        </span>
                        <span className="text-[10px] font-mono text-text-secondary/75 shrink-0">
                          {isLoading
                            ? 'loading...'
                            : err
                            ? 'err'
                            : `${selectedToolList.length}/${tools.length}`}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-text-secondary/75 truncate">
                        {targetText}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {tools.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setAllTools(
                              srv.name,
                              visibleTools.map((t) => t.name)
                            )
                          }
                          className="h-5 px-1.5 rounded text-[9.5px] text-text-secondary hover:text-text-primary hover:bg-element cursor-pointer"
                        >
                          All
                        </button>
                        <button
                          type="button"
                          onClick={() => setAllTools(srv.name, [])}
                          className="h-5 px-1.5 rounded text-[9.5px] text-text-secondary hover:text-text-primary hover:bg-element cursor-pointer"
                        >
                          None
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void fetchToolsFor(srv.name, true)}
                      title="Refresh tools"
                      className="w-5 h-5 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-element cursor-pointer"
                    >
                      <HugeiconsIcon icon={RefreshIcon} size={11} />
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isOn}
                      onClick={() => toggleServer(srv.name)}
                      title={isOn ? 'Detach server' : 'Attach server'}
                      className={`w-6.5 h-3.5 rounded-full p-0.5 flex items-center transition shrink-0 cursor-pointer ${
                        isOn ? 'bg-btn-primary justify-end' : 'bg-element-hover justify-start'
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full transition ${
                          isOn ? 'bg-btn-primary-text' : 'bg-text-secondary'
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(srv.name)}
                      title={`Remove ${srv.name}`}
                      className="w-4.5 h-4.5 rounded flex items-center justify-center text-text-secondary hover:text-status-error hover:bg-element cursor-pointer"
                    >
                      <HugeiconsIcon icon={Cancel01Icon} size={10} />
                    </button>
                  </div>
                </div>

                {/* Every tool visible immediately with toggle + full readable description */}
                {isOpen && (
                  <div className="pl-3 divide-y divide-border/40">
                    {isLoading ? (
                      <div className="py-2 text-[11px] font-mono text-text-secondary">
                        Discovering tools via MCP tools/list...
                      </div>
                    ) : err ? (
                      <div className="py-2 flex items-center justify-between gap-2 text-[10.5px] text-status-error">
                        <span className="break-words min-w-0">{err}</span>
                        <button
                          type="button"
                          onClick={() => void fetchToolsFor(srv.name, true)}
                          className="text-text-primary hover:underline shrink-0 cursor-pointer"
                        >
                          Retry
                        </button>
                      </div>
                    ) : visibleTools.length === 0 ? (
                      <div className="py-2 text-[10.5px] text-text-secondary">
                        No tools reported by this MCP server.
                      </div>
                    ) : (
                      visibleTools.map((tool) => {
                        const toolOn = selectedToolList.includes(tool.name);
                        return (
                          <div
                            key={tool.name}
                            onClick={() => toggleTool(srv.name, tool.name)}
                            className="py-2 flex items-start justify-between gap-3 cursor-pointer hover:bg-element/35 px-1.5 -mx-1.5 rounded transition"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="font-mono text-[11.5px] font-medium text-text-primary break-words">
                                {tool.name}
                              </div>
                              {tool.description && (
                                <div className="text-[11px] text-text-secondary leading-snug select-text">
                                  {tool.description}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={toolOn}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleTool(srv.name, tool.name);
                              }}
                              title={toolOn ? 'Disable tool' : 'Enable tool'}
                              className={`w-6 h-3.5 rounded-full p-0.5 flex items-center transition shrink-0 mt-0.5 cursor-pointer ${
                                toolOn
                                  ? 'bg-btn-primary justify-end'
                                  : 'bg-element-hover justify-start'
                              }`}
                            >
                              <span
                                className={`w-2.5 h-2.5 rounded-full transition ${
                                  toolOn ? 'bg-btn-primary-text' : 'bg-text-secondary'
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>
    </div>
  );
};

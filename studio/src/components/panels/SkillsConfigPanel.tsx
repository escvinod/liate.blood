import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Streamdown } from 'streamdown';
import 'streamdown/styles.css';
import { toast } from 'sonner';
import { type AgentSpec } from '../../store/studioStore';
import { useWorkspaceRegistry } from '../../store/workspaceRegistry';
import { studioFetch } from '../../lib/studioAdapter';
import { MarkdownEditor } from '../ui/MarkdownEditor';
import { HugeiconsIcon } from '@hugeicons/react';
import Search01Icon from '@hugeicons/core-free-icons/Search01Icon';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import ArrowLeft01Icon from '@hugeicons/core-free-icons/ArrowLeft01Icon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import FloppyDiskIcon from '@hugeicons/core-free-icons/FloppyDiskIcon';

interface InstalledSkill {
  skillId: string;
  path: string;
  bytes: number;
  preview?: string;
  content?: string;
}

interface SkillSearchResult {
  id: string;
  source: string;
  skillId: string;
  name: string;
  installs?: number;
}

interface SkillsConfigPanelProps {
  agent: AgentSpec;
  onPatchAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
  headerSlot?: HTMLElement | null;
}

const DEFAULT_CUSTOM_SKILL = (name: string) =>
  `---\nname: ${name}\ndescription: Custom workspace skill.\n---\n\n# ${name}\n\n- Add concise instructions here.\n`;

function splitFrontmatter(raw: string): {
  meta: Array<{ key: string; value: string }>;
  body: string;
} {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { meta: [], body: normalized };
  const meta: Array<{ key: string; value: string }> = [];
  for (const line of match[1].split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf(':');
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    if (key && value) meta.push({ key, value });
  }
  return { meta, body: match[2].trimStart() };
}

export const SkillsConfigPanel: React.FC<SkillsConfigPanelProps> = ({
  agent,
  onPatchAgent,
  headerSlot,
}) => {
  const [filter, setFilter] = useState('');
  const [skills, setSkills] = useState<InstalledSkill[]>([]);
  const [remoteSkills, setRemoteSkills] = useState<SkillSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Full-height focused view for a single SKILL.md (or creating a new custom one)
  const [activeSkill, setActiveSkill] = useState<InstalledSkill | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [viewMode, setViewMode] = useState<'preview' | 'edit'>('preview');
  const [loadedContent, setLoadedContent] = useState<Record<string, string>>({});
  const [editDraft, setEditDraft] = useState<string>('');
  const [loadingContent, setLoadingContent] = useState(false);
  const [saving, setSaving] = useState(false);

  const attached = agent.identityConfig?.skills || [];

  const syncIntoRegistry = (list: InstalledSkill[]) => {
    const reg = useWorkspaceRegistry.getState();
    for (const item of list) {
      const fullContent = item.content || item.preview || '';
      const existing = reg.skills.find((sk) => sk.path === item.path || sk.slug === item.skillId);
      if (!existing) {
        reg.addSkill({
          id: `skill-${item.skillId}`,
          slug: item.skillId,
          title: item.skillId,
          summary: item.preview || 'Local SKILL.md in .liate/skills',
          path: item.path,
          content: fullContent,
          enabled: attached.includes(item.path),
          source: 'local',
        });
      } else if (item.content && existing.content.length < item.content.length) {
        reg.updateSkill(existing.id, { content: item.content, summary: item.preview || existing.summary });
      }
      if (item.content) {
        setLoadedContent((prev) =>
          prev[item.skillId] !== undefined ? prev : { ...prev, [item.skillId]: item.content! }
        );
      }
    }
  };

  const loadInstalled = async (): Promise<InstalledSkill[]> => {
    try {
      const r = await studioFetch('/api/skills/installed');
      if (!r.ok) return [];
      const data = await r.json();
      if (Array.isArray(data?.skills)) {
        const list = data.skills as InstalledSkill[];
        setSkills(list);
        syncIntoRegistry(list);
        return list;
      }
    } catch {
      // ignore
    }
    return [];
  };

  useEffect(() => {
    void loadInstalled();
  }, []);

  const toggleSkill = (skillPath: string) => {
    onPatchAgent((ag) => {
      const current = ag.identityConfig.skills || [];
      const next = current.includes(skillPath)
        ? current.filter((s) => s !== skillPath)
        : [...current, skillPath];
      return { ...ag, identityConfig: { ...ag.identityConfig, skills: next } };
    });
  };

  const openSkillFullView = async (skill: InstalledSkill, mode: 'preview' | 'edit' = 'preview') => {
    setCreatingNew(false);
    setActiveSkill(skill);
    setViewMode(mode);
    setError(null);
    if (loadedContent[skill.skillId] !== undefined) {
      setEditDraft(loadedContent[skill.skillId]);
      return;
    }
    if (skill.content) {
      setLoadedContent((prev) => ({ ...prev, [skill.skillId]: skill.content! }));
      setEditDraft(skill.content);
      return;
    }
    setLoadingContent(true);
    try {
      const res = await studioFetch(`/api/skills/${encodeURIComponent(skill.skillId)}`);
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && typeof data.content === 'string') {
        setLoadedContent((prev) => ({ ...prev, [skill.skillId]: data.content }));
        setEditDraft(data.content);
      } else {
        setError(data?.error || 'Failed to read SKILL.md');
      }
    } catch {
      setError('Studio server offline');
    } finally {
      setLoadingContent(false);
    }
  };

  const startNewSkill = () => {
    setActiveSkill(null);
    setCreatingNew(true);
    setNewName('');
    setEditDraft(DEFAULT_CUSTOM_SKILL('my-skill'));
    setViewMode('edit');
    setError(null);
  };

  const handleSave = async () => {
    const targetId = creatingNew ? newName.trim() || 'custom-skill' : activeSkill?.skillId;
    if (!targetId) return;
    setSaving(true);
    setError(null);
    try {
      const res = await studioFetch('/api/skills/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skillId: targetId, content: editDraft }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && typeof data.path === 'string') {
        setLoadedContent((prev) => ({ ...prev, [data.skillId]: editDraft }));
        const reg = useWorkspaceRegistry.getState();
        const existing = reg.skills.find((s) => s.slug === data.skillId || s.path === data.path);
        if (existing) reg.updateSkill(existing.id, { content: editDraft });
        if (creatingNew) {
          onPatchAgent((ag) => {
            const current = ag.identityConfig.skills || [];
            return current.includes(data.path)
              ? ag
              : { ...ag, identityConfig: { ...ag.identityConfig, skills: [...current, data.path] } };
          });
          setCreatingNew(false);
        }
        const refreshed = await loadInstalled();
        const found = refreshed.find((s) => s.skillId === data.skillId);
        setActiveSkill(
          found || {
            skillId: data.skillId,
            path: data.path,
            bytes: data.bytes ?? editDraft.length,
          }
        );
        toast.success(`Saved ${data.path}`);
      } else {
        setError(data?.error || 'Save failed');
      }
    } catch {
      setError('Studio server offline');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (skill: InstalledSkill) => {
    try {
      const res = await studioFetch(`/api/skills/${encodeURIComponent(skill.skillId)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        if (activeSkill?.skillId === skill.skillId) setActiveSkill(null);
        onPatchAgent((ag) => ({
          ...ag,
          identityConfig: {
            ...ag.identityConfig,
            skills: (ag.identityConfig.skills || []).filter((p) => p !== skill.path),
          },
        }));
        setSkills(Array.isArray(data.skills) ? data.skills : []);
        toast.success(`Deleted ${skill.skillId}`);
      }
    } catch {
      setError('Delete failed');
    }
  };

  const searchRemote = async () => {
    const q = filter.trim();
    if (!q) return;
    setSearching(true);
    setError(null);
    try {
      const res = await studioFetch(`/api/skills/search?q=${encodeURIComponent(q)}&limit=12`);
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && Array.isArray(data.skills)) {
        setRemoteSkills(data.skills as SkillSearchResult[]);
      } else {
        setError(data?.error || `skills.sh HTTP ${res.status}`);
      }
    } catch {
      setError('Studio server offline');
    } finally {
      setSearching(false);
    }
  };

  const installSkill = async (s: SkillSearchResult) => {
    setInstallingId(s.id);
    setError(null);
    try {
      const res = await studioFetch('/api/skills/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: s.source, skillId: s.skillId }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && typeof data.path === 'string') {
        if (typeof data.content === 'string') {
          setLoadedContent((prev) => ({ ...prev, [data.skillId]: data.content }));
          setEditDraft(data.content);
        }
        onPatchAgent((ag) => {
          const current = ag.identityConfig.skills || [];
          return current.includes(data.path)
            ? ag
            : { ...ag, identityConfig: { ...ag.identityConfig, skills: [...current, data.path] } };
        });
        toast.success(`Installed ${data.skillId}`);
        const list = await loadInstalled();
        const installed = list.find((item) => item.skillId === data.skillId);
        if (installed) void openSkillFullView(installed, 'preview');
      } else {
        setError(data?.error || `Could not locate SKILL.md in ${s.source}`);
      }
    } catch {
      setError('Install failed');
    } finally {
      setInstallingId(null);
    }
  };

  // FULL-HEIGHT FRONTIER SKILL.md PREVIEW / EDITOR VIEW
  if (activeSkill || creatingNew) {
    const isAttached = activeSkill ? attached.includes(activeSkill.path) : true;
    return (
      <div className="flex flex-col flex-1 min-h-0 h-full">
        {/* Sticky Toolbar */}
        <div className="px-3 py-2 border-b border-border/60 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveSkill(null);
              setCreatingNew(false);
              setError(null);
            }}
            className="flex items-center gap-1 text-[11px] text-text-secondary hover:text-text-primary transition cursor-pointer shrink-0"
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={13} />
            <span>Skills</span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`h-5.5 px-2 rounded text-[10.5px] cursor-pointer transition ${
                viewMode === 'preview'
                  ? 'bg-element-hover text-text-primary font-medium'
                  : 'text-text-secondary hover:text-text-primary hover:bg-element'
              }`}
            >
              Preview
            </button>
            <button
              type="button"
              onClick={() => setViewMode('edit')}
              className={`h-5.5 px-2 rounded text-[10.5px] cursor-pointer transition ${
                viewMode === 'edit'
                  ? 'bg-element-hover text-text-primary font-medium'
                  : 'text-text-secondary hover:text-text-primary hover:bg-element'
              }`}
            >
              Edit
            </button>
            {activeSkill && (
              <button
                type="button"
                role="switch"
                aria-checked={isAttached}
                onClick={() => toggleSkill(activeSkill.path)}
                title={isAttached ? 'Detach from agent' : 'Attach to agent'}
                className={`ml-1 w-6.5 h-3.5 rounded-full p-0.5 flex items-center transition shrink-0 cursor-pointer ${
                  isAttached ? 'bg-btn-primary justify-end' : 'bg-element-hover justify-start'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full transition ${
                    isAttached ? 'bg-btn-primary-text' : 'bg-text-secondary'
                  }`}
                />
              </button>
            )}
          </div>
        </div>

        {/* Title / Filename bar */}
        <div className="px-3.5 py-2 border-b border-border/40 flex items-center justify-between gap-2 shrink-0">
          {creatingNew ? (
            <input
              type="text"
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="skill-name (e.g. code-review)"
              className="flex-1 bg-transparent font-mono text-[13px] font-semibold text-text-primary placeholder:text-text-secondary/45 focus:outline-none select-text"
            />
          ) : (
            <div className="min-w-0">
              <div className="font-mono text-[13px] font-semibold text-text-primary truncate">
                {activeSkill?.skillId}
              </div>
              <div className="font-mono text-[10px] text-text-secondary truncate">
                {activeSkill?.path} · {activeSkill?.bytes}B
              </div>
            </div>
          )}

          {(viewMode === 'edit' || creatingNew) && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="h-6 px-2.5 rounded bg-btn-primary hover:bg-btn-primary-hover text-btn-primary-text text-[10.5px] font-medium flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
            >
              <HugeiconsIcon icon={FloppyDiskIcon} size={11} />
              <span>{saving ? 'Saving...' : 'Save'}</span>
            </button>
          )}
        </div>

        {error && (
          <div className="mx-3.5 mt-2 px-2 py-1.5 rounded bg-element text-[10.5px] font-mono text-status-error shrink-0">
            {error}
          </div>
        )}

        {/* Full-height Content Surface */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {loadingContent ? (
            <div className="p-4 text-[11.5px] text-text-secondary font-mono">Loading SKILL.md...</div>
          ) : viewMode === 'preview' ? (() => {
            const { meta, body } = splitFrontmatter(editDraft || activeSkill?.content || activeSkill?.preview || '');
            return (
              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-4 select-text">
                {meta.length > 0 && (
                  <div className="pb-3 border-b border-border/50 space-y-1 text-[11.5px]">
                    {meta.map((row) => (
                      <div key={row.key} className="flex items-start gap-2 leading-snug">
                        <span className="w-24 shrink-0 font-mono text-[10.5px] text-text-secondary/80">
                          {row.key}
                        </span>
                        {/^https?:\/\//i.test(row.value) ? (
                          <a
                            href={row.value}
                            target="_blank"
                            rel="noreferrer"
                            className="text-text-primary underline break-all"
                          >
                            {row.value}
                          </a>
                        ) : (
                          <span className="text-text-primary break-words min-w-0">
                            {row.value}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <div className="liate-prose text-[12.5px] leading-[1.68] text-text-primary">
                  <Streamdown mode="static">{body}</Streamdown>
                </div>
              </div>
            );
          })() : (
            <MarkdownEditor
              value={editDraft}
              onChange={setEditDraft}
              placeholder="Write YAML frontmatter and Markdown instructions..."
            />
          )}
        </div>
      </div>
    );
  }

  // FULL-HEIGHT SKILLS DIRECTORY & skills.sh SEARCH
  const filteredLocal = skills.filter(
    (s) =>
      s.skillId.toLowerCase().includes(filter.toLowerCase()) ||
      (s.preview || '').toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full">
      {headerSlot &&
        createPortal(
          <div className="flex items-center gap-2.5">
            <span className="text-[10.5px] font-mono text-text-secondary hidden sm:inline">
              {skills.length} installed
            </span>
            <button
              type="button"
              onClick={startNewSkill}
              className="h-5.5 px-2 rounded hover:bg-element text-[11px] font-medium text-text-primary flex items-center gap-1 transition cursor-pointer shrink-0"
            >
              <HugeiconsIcon icon={PlusSignIcon} size={11} />
              <span>New SKILL.md</span>
            </button>
          </div>,
          headerSlot
        )}

      {/* Top search bar */}
      <div className="px-3 py-2 border-b border-border/60 space-y-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="relative flex items-center flex-1 min-w-0">
            <HugeiconsIcon icon={Search01Icon} size={12} className="absolute left-2.5 text-text-secondary" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filter.trim()) void searchRemote();
              }}
              placeholder="Search local or skills.sh (1.26M+)..."
              className="w-full h-7 pl-7.5 pr-2 rounded-md bg-element text-[11px] text-text-primary placeholder:text-text-secondary/55 focus:outline-none select-text"
            />
          </div>
          <button
            type="button"
            disabled={searching || !filter.trim()}
            onClick={() => void searchRemote()}
            className="h-7 px-2.5 rounded-md bg-btn-primary hover:bg-btn-primary-hover text-btn-primary-text text-[11px] font-medium shrink-0 cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {searching ? '...' : 'Search'}
          </button>
        </div>

        {error && (
          <div className="px-2 py-1.5 rounded bg-element text-[10.5px] font-mono text-status-error">
            {error}
          </div>
        )}
      </div>

      {/* Scrollable full-height list */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-4">
        {/* Installed Skills */}
        <div className="divide-y divide-border/50">
          {filteredLocal.map((skill) => {
            const on = attached.includes(skill.path);
            return (
              <div
                key={skill.path}
                className="py-2.5 flex items-start justify-between gap-2 group"
              >
                <button
                  type="button"
                  onClick={() => void openSkillFullView(skill, 'preview')}
                  className="min-w-0 flex-1 text-left cursor-pointer focus:outline-none space-y-0.5"
                >
                  <div className="font-mono text-[12px] font-medium text-text-primary group-hover:underline truncate">
                    {skill.skillId}
                  </div>
                  {skill.preview && (
                    <div className="text-[11px] text-text-secondary line-clamp-2 leading-snug">
                      {skill.preview}
                    </div>
                  )}
                  <div className="text-[10px] font-mono text-text-secondary/65">
                    {skill.path} · {skill.bytes}B
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                  <button
                    type="button"
                    onClick={() => void openSkillFullView(skill, 'edit')}
                    className="h-5 px-1.5 rounded text-[10px] text-text-secondary hover:text-text-primary hover:bg-element cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    onClick={() => toggleSkill(skill.path)}
                    title={on ? 'Detach from agent' : 'Attach to agent'}
                    className={`w-6.5 h-3.5 rounded-full p-0.5 flex items-center transition shrink-0 cursor-pointer ${
                      on ? 'bg-btn-primary justify-end' : 'bg-element-hover justify-start'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full transition ${
                        on ? 'bg-btn-primary-text' : 'bg-text-secondary'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(skill)}
                    title={`Delete ${skill.skillId}`}
                    className="w-4.5 h-4.5 rounded flex items-center justify-center text-text-secondary hover:text-status-error hover:bg-element cursor-pointer"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} size={10} />
                  </button>
                </div>
              </div>
            );
          })}

          {filteredLocal.length === 0 && remoteSkills.length === 0 && (
            <div className="py-10 text-center text-[11.5px] text-text-secondary">
              No skills in <span className="font-mono">.liate/skills</span> — search{' '}
              <span className="font-mono">skills.sh</span> or click <strong>+ New SKILL.md</strong>.
            </div>
          )}
        </div>

        {/* skills.sh Registry Results */}
        {remoteSkills.length > 0 && (
          <div className="pt-2 border-t border-border/60 space-y-1">
            <div className="flex items-center justify-between text-[10.5px] text-text-secondary pb-1">
              <span className="font-medium">skills.sh ({remoteSkills.length})</span>
              <button
                type="button"
                onClick={() => setRemoteSkills([])}
                className="text-[10px] hover:text-text-primary cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="divide-y divide-border/50">
              {remoteSkills.map((s) => (
                <div key={s.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[11.5px] text-text-primary truncate">
                      {s.name || s.skillId}
                    </div>
                    <div className="text-[10px] font-mono text-text-secondary truncate">
                      {s.source}
                      {typeof s.installs === 'number' ? ` · ${s.installs.toLocaleString()} installs` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={installingId === s.id}
                    onClick={() => void installSkill(s)}
                    className="h-6 px-2.5 rounded bg-btn-primary hover:bg-btn-primary-hover text-btn-primary-text text-[10.5px] font-medium cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {installingId === s.id ? '...' : 'Install'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

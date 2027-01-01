import React, { useEffect, useState } from 'react';
import { AgentSpec } from '../../../store/studioStore';
import { useWorkspaceRegistry } from '../../../store/workspaceRegistry';
import { studioFetch } from '../../../lib/studioAdapter';
import { SlidingCapsules } from '../../ui/SlidingCapsules';
import { HugeiconsIcon } from '@hugeicons/react';
import PlusSignIcon from '@hugeicons/core-free-icons/PlusSignIcon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import AiBrain01Icon from '@hugeicons/core-free-icons/AiBrain01Icon';
import PuzzleIcon from '@hugeicons/core-free-icons/PuzzleIcon';
import Search01Icon from '@hugeicons/core-free-icons/Search01Icon';

interface SkillSearchResult {
  id: string;
  source: string;
  skillId: string;
  name: string;
  installs?: number;
}

interface InstalledSkill {
  skillId: string;
  path: string;
  bytes: number;
  preview?: string;
}

interface AgentLayerProps {
  agent: AgentSpec;
  updateActiveAgent: (fn: (prev: AgentSpec) => AgentSpec) => void;
}

const STARTER_SKILL_TEMPLATE = `---
name: custom-skill
description: Describe when the agent should use this skill
---

# Instructions

1. Follow concise, deterministic steps.
2. Verify results before responding.
`;

export const AgentLayer: React.FC<AgentLayerProps> = ({ agent, updateActiveAgent }) => {
  const [newSubagentInput, setNewSubagentInput] = useState('');

  // Layer [A] Skills (skills.sh 1.26M+ + .liate/skills + inline write/paste)
  const [skillMode, setSkillMode] = useState<'search' | 'installed' | 'write'>('search');
  const [installedSkills, setInstalledSkills] = useState<InstalledSkill[]>([]);
  const [skillQuery, setSkillQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SkillSearchResult[]>([]);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [skillError, setSkillError] = useState<string | null>(null);
  const [skillStatus, setSkillStatus] = useState<string | null>(null);

  // Inline write / paste editor state
  const [editorSkillId, setEditorSkillId] = useState('custom-skill');
  const [editorContent, setEditorContent] = useState(STARTER_SKILL_TEMPLATE);
  const [savingSkill, setSavingSkill] = useState(false);

  const attachedSkills = agent.identityConfig.skills || [];

  const loadInstalledSkills = async () => {
    try {
      const res = await studioFetch('/api/skills/installed');
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.skills)) {
        setInstalledSkills(data.skills as InstalledSkill[]);
      }
    } catch {
      // Studio server offline
    }
  };

  useEffect(() => {
    void loadInstalledSkills();
  }, []);

  const attachSkillPath = (skillPath: string) => {
    updateActiveAgent((ag) => {
      const current = ag.identityConfig.skills || [];
      if (current.includes(skillPath)) return ag;
      return {
        ...ag,
        identityConfig: {
          ...ag.identityConfig,
          skills: [...current, skillPath],
        },
      };
    });
  };

  const toggleSkillPath = (skillPath: string) => {
    updateActiveAgent((ag) => {
      const current = ag.identityConfig.skills || [];
      const next = current.includes(skillPath)
        ? current.filter((s) => s !== skillPath)
        : [...current, skillPath];
      return {
        ...ag,
        identityConfig: {
          ...ag.identityConfig,
          skills: next,
        },
      };
    });
  };

  const handleAttachSubagent = () => {
    if (!newSubagentInput.trim()) return;
    const trimmed = newSubagentInput.trim();
    const current = agent.identityConfig.subagents || [];
    if (!current.includes(trimmed)) {
      updateActiveAgent((ag) => ({
        ...ag,
        identityConfig: {
          ...ag.identityConfig,
          subagents: [...current, trimmed],
        },
      }));
    }
    setNewSubagentInput('');
  };

  const handleSearchSkills = async () => {
    const q = skillQuery.trim();
    if (!q) return;
    setSearching(true);
    setSkillError(null);
    setSkillStatus(null);
    try {
      const res = await studioFetch(`/api/skills/search?q=${encodeURIComponent(q)}&limit=8`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setSkillError(data?.error || `HTTP ${res.status}`);
        return;
      }
      setSearchResults(Array.isArray(data.skills) ? data.skills : []);
    } catch {
      setSkillError('Studio server offline');
    } finally {
      setSearching(false);
    }
  };

  const handleInstallSkill = async (s: SkillSearchResult) => {
    setInstallingId(s.id);
    setSkillError(null);
    setSkillStatus(null);
    try {
      const res = await studioFetch('/api/skills/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: s.source, skillId: s.skillId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setSkillError(data?.error || `Could not locate SKILL.md in ${s.source}`);
        return;
      }
      attachSkillPath(data.path);
      useWorkspaceRegistry.getState().addSkill({
        id: `skill-${s.skillId}`,
        slug: s.skillId,
        title: s.name || s.skillId,
        summary: `Installed from skills.sh (${s.source})`,
        path: data.path,
        content: typeof data.content === 'string' ? data.content : '',
        enabled: true,
        source: 'skills.sh',
      });
      setSkillStatus(`Installed ${data.path} (${data.bytes}B)`);
      await loadInstalledSkills();
    } catch {
      setSkillError('Failed to download SKILL.md');
    } finally {
      setInstallingId(null);
    }
  };

  const handleEditInstalledSkill = async (skillId: string) => {
    setSkillError(null);
    try {
      const res = await studioFetch(`/api/skills/${encodeURIComponent(skillId)}`);
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && typeof data.content === 'string') {
        setEditorSkillId(data.skillId);
        setEditorContent(data.content);
        setSkillMode('write');
      } else {
        setSkillError(data?.error || 'Failed to read SKILL.md');
      }
    } catch {
      setSkillError('Failed to read SKILL.md');
    }
  };

  const handleSaveInlineSkill = async () => {
    setSkillError(null);
    setSkillStatus(null);
    if (!editorContent.trim()) {
      setSkillError('Write or paste SKILL.md content first.');
      return;
    }
    setSavingSkill(true);
    try {
      const res = await studioFetch('/api/skills/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skillId: editorSkillId.trim() || 'custom-skill',
          content: editorContent,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setSkillError(data?.error || 'Failed to save SKILL.md');
        return;
      }
      attachSkillPath(data.path);
      const savedSlug = editorSkillId.trim() || 'custom-skill';
      useWorkspaceRegistry.getState().addSkill({
        id: `skill-${savedSlug}`,
        slug: savedSlug,
        title: savedSlug,
        summary: 'Inline workspace SKILL.md',
        path: data.path,
        content: editorContent,
        enabled: true,
        source: 'local',
      });
      setSkillStatus(`Saved ${data.path} (${data.bytes}B)`);
      await loadInstalledSkills();
    } catch {
      setSkillError('Studio server offline');
    } finally {
      setSavingSkill(false);
    }
  };

  const handleDeleteSkill = async (skillId: string, skillPath: string) => {
    try {
      const res = await studioFetch(`/api/skills/${encodeURIComponent(skillId)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setInstalledSkills(Array.isArray(data.skills) ? data.skills : []);
        const reg = useWorkspaceRegistry.getState();
        const match = reg.skills.find((sk) => sk.path === skillPath || sk.slug === skillId);
        if (match) reg.removeSkill(match.id);
        updateActiveAgent((ag) => ({
          ...ag,
          identityConfig: {
            ...ag.identityConfig,
            skills: (ag.identityConfig.skills || []).filter((s) => s !== skillPath),
          },
        }));
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-3 font-sans text-xs">
      {/* Name & Intent */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-[11px] text-text-secondary block mb-1">Agent Name</label>
          <input
            type="text"
            value={agent.name}
            onChange={(e) => {
              const val = e.target.value;
              updateActiveAgent((ag) => ({
                ...ag,
                name: val,
                identityConfig: { ...ag.identityConfig, name: val },
              }));
            }}
            placeholder="e.g. SupportBot, HelloAgent"
            className="w-full bg-element/40 px-3 py-1.5 rounded font-mono text-xs text-text-primary focus:outline-none"
          />
        </div>
        <div>
          <label className="text-[11px] text-text-secondary block mb-1">Intent / Role</label>
          <input
            type="text"
            value={agent.identityConfig.role}
            onChange={(e) => {
              const val = e.target.value;
              updateActiveAgent((ag) => ({
                ...ag,
                identityConfig: { ...ag.identityConfig, role: val },
              }));
            }}
            placeholder="e.g. Autonomous Backend Engineer"
            className="w-full bg-element/40 px-3 py-1.5 rounded font-mono text-xs text-text-primary focus:outline-none"
          />
        </div>
      </div>

      {/* Subagents */}
      <div>
        <label className="text-[11px] text-text-secondary block mb-1">
          Subagents (A2A Multi-Agent Orchestration)
        </label>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          {(agent.identityConfig.subagents || []).map((sub, idx) => (
            <span
              key={sub}
              className="px-2.5 py-1 bg-element/40 rounded text-[11px] font-mono text-text-primary flex items-center gap-1.5"
            >
              <HugeiconsIcon icon={AiBrain01Icon} size={12} className="text-text-secondary" />
              <span>{sub}</span>
              <button
                type="button"
                onClick={() => {
                  const updated = (agent.identityConfig.subagents || []).filter((_, i) => i !== idx);
                  updateActiveAgent((ag) => ({
                    ...ag,
                    identityConfig: { ...ag.identityConfig, subagents: updated },
                  }));
                }}
                className="ml-1 text-text-secondary hover:text-red-400 cursor-pointer"
                title="Remove Subagent"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={11} />
              </button>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2 max-w-sm">
          <input
            type="text"
            value={newSubagentInput}
            onChange={(e) => setNewSubagentInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAttachSubagent();
            }}
            placeholder="+ Subagent ID (e.g. billing-verifier)..."
            className="flex-1 bg-element/20 px-2.5 py-1 rounded text-xs font-mono text-text-primary focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAttachSubagent}
            className="flex items-center gap-1 px-2.5 py-1 bg-element hover:bg-element/80 text-text-secondary hover:text-text-primary rounded text-xs transition cursor-pointer"
          >
            <HugeiconsIcon icon={PlusSignIcon} size={12} />
            <span>Attach</span>
          </button>
        </div>
      </div>

      {/* Skills (SKILL.md inside Layer [A] — skills.sh 1.26M+ registry + inline write/paste) */}
      <div className="space-y-2 pt-2 border-t border-border/40">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-[11px] text-text-secondary flex items-center gap-1.5">
              <HugeiconsIcon icon={PuzzleIcon} size={12} className="text-text-secondary" />
              <span>Skills (SKILL.md · skills.sh)</span>
            </label>
            <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-element text-text-secondary">
              {attachedSkills.length} attached · {installedSkills.length} installed
            </span>
          </div>

          <SlidingCapsules
            size="sm"
            options={[
              { id: 'search', label: 'Search skills.sh' },
              { id: 'installed', label: `Installed (${installedSkills.length})` },
              { id: 'write', label: 'Write / Paste' },
            ]}
            activeId={skillMode}
            onChange={(id) => {
              setSkillMode(id as 'search' | 'installed' | 'write');
              setSkillError(null);
              if (id === 'installed') void loadInstalledSkills();
            }}
          />
        </div>

        {/* Attached Skills Badges */}
        {attachedSkills.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {attachedSkills.map((skillPath) => (
              <span
                key={skillPath}
                className="px-2.5 py-1 bg-element rounded text-[11px] font-mono text-text-primary flex items-center gap-1.5"
              >
                <HugeiconsIcon icon={PuzzleIcon} size={11} className="text-text-secondary shrink-0" />
                <span className="truncate max-w-[240px]">{skillPath}</span>
                <button
                  type="button"
                  onClick={() => toggleSkillPath(skillPath)}
                  className="text-text-secondary hover:text-status-error cursor-pointer"
                  title="Detach skill"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={10} />
                </button>
              </span>
            ))}
          </div>
        )}

        {(skillError || skillStatus) && (
          <div
            className={`px-2.5 py-1.5 rounded bg-element text-[10.5px] font-mono ${
 skillError ? 'text-status-error' : 'text-status-success'
 }`}
          >
            {skillError || skillStatus}
          </div>
        )}

        {/* Mode 1: Search 1.26M+ skills on skills.sh */}
        {skillMode === 'search' && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <HugeiconsIcon
                  icon={Search01Icon}
                  size={12}
                  className="absolute left-2.5 text-text-secondary"
                />
                <input
                  type="text"
                  value={skillQuery}
                  onChange={(e) => setSkillQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSearchSkills();
                    }
                  }}
                  placeholder="Search SKILL.md on skills.sh (1.26M+ skills)..."
                  className="w-full h-7 pl-7 pr-2.5 rounded bg-element/40 text-[11px] font-mono text-text-primary focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={searching || !skillQuery.trim()}
                onClick={() => void handleSearchSkills()}
                className="h-7 px-3 rounded bg-[#EDEDED] hover:bg-white text-[#141414] text-[11px] font-medium cursor-pointer disabled:opacity-50 shrink-0 transition"
              >
                {searching ? 'Searching...' : 'Search'}
              </button>
            </div>

            {searchResults.length > 0 && (
              <div className="rounded-lg bg-[#232323] p-1 space-y-0.5 max-h-64 overflow-y-auto">
                {searchResults.map((s) => {
                  const expectedPath = `.liate/skills/${s.skillId.toLowerCase()}.md`;
                  const isAttached = attachedSkills.some(
                    (p) => p.toLowerCase() === expectedPath
                  );
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md hover:bg-[#2c2c2c] transition-colors shrink-0"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] font-medium text-text-primary truncate">
                          {s.name || s.skillId}
                        </div>
                        <div className="font-mono text-[10px] text-text-secondary truncate">
                          {s.source}
                          {typeof s.installs === 'number' ? ` · ${s.installs.toLocaleString()} installs` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={installingId === s.id}
                        onClick={() => void handleInstallSkill(s)}
                        className={`px-2.5 py-1 rounded-md text-[10.5px] font-medium cursor-pointer shrink-0 transition-colors outline-none focus:outline-none ${
                          isAttached
                            ? 'bg-[#EDEDED] text-[#141414]'
                            : 'bg-[#303030] hover:bg-[#3a3a3a] text-[#EDEDED]'
                        }`}
                      >
                        {installingId === s.id
                          ? 'Installing...'
                          : isAttached
                          ? 'Attached'
                          : 'Install & Attach'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Mode 2: Installed .liate/skills/*.md with modern pill toggles */}
        {skillMode === 'installed' && (
          <div className="rounded-lg bg-[#232323] p-1 space-y-0.5 max-h-64 overflow-y-auto">
            {installedSkills.length > 0 ? (
              installedSkills.map((s) => {
                const isAttached = attachedSkills.includes(s.path);
                return (
                  <div
                    key={s.path}
                    onClick={() => toggleSkillPath(s.path)}
                    className={`flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer shrink-0 ${
                      isAttached ? 'bg-[#303030]' : 'hover:bg-[#2c2c2c]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-[11px] truncate ${
                            isAttached ? 'text-text-primary font-medium' : 'text-text-secondary'
                          }`}
                        >
                          {s.skillId}
                        </span>
                        <span className="text-[9.5px] font-mono text-text-secondary/70 shrink-0">
                          {s.bytes}B
                        </span>
                      </div>
                      {s.preview && (
                        <span className="text-[10px] text-text-secondary/80 line-clamp-1 block">
                          {s.preview}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleEditInstalledSkill(s.skillId);
                        }}
                        className="px-1.5 py-0.5 rounded bg-element hover:bg-element-hover text-[10px] font-mono text-text-secondary hover:text-text-primary cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isAttached}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSkillPath(s.path);
                        }}
                        className={`relative w-6 h-3.5 rounded-full transition-colors shrink-0 cursor-pointer ${
                          isAttached ? 'bg-[#EDEDED]' : 'bg-[#3a3a3a]'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 w-2.5 h-2.5 rounded-full transition-all duration-150 ${
                            isAttached ? 'left-[12px] bg-[#141414]' : 'left-0.5 bg-[#EDEDED]/75'
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteSkill(s.skillId, s.path);
                        }}
                        title={`Delete ${s.path}`}
                        className="text-text-secondary hover:text-status-error cursor-pointer"
                      >
                        <HugeiconsIcon icon={Cancel01Icon} size={11} />
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-5 text-center text-[11px] text-text-secondary">
                No local skills in <code className="font-mono">.liate/skills</code> yet.
              </div>
            )}
          </div>
        )}

        {/* Mode 3: Write or Paste SKILL.md inline */}
        {skillMode === 'write' && (
          <div className="p-2.5 rounded-lg bg-[#232323] space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={editorSkillId}
                onChange={(e) => setEditorSkillId(e.target.value)}
                placeholder="skill-id (saves as .liate/skills/<id>.md)"
                className="flex-1 h-7 px-2.5 rounded bg-ovl font-mono text-[11px] text-text-primary focus:outline-none"
              />
              <button
                type="button"
                disabled={savingSkill}
                onClick={() => void handleSaveInlineSkill()}
                className="h-7 px-3 rounded bg-[#EDEDED] hover:bg-white text-[#141414] text-[11px] font-medium cursor-pointer disabled:opacity-50 shrink-0 transition"
              >
                {savingSkill ? 'Saving...' : 'Save & Attach'}
              </button>
            </div>
            <textarea
              value={editorContent}
              onChange={(e) => setEditorContent(e.target.value)}
              rows={7}
              placeholder="Write or paste SKILL.md markdown here..."
              className="w-full p-2.5 rounded bg-ovl font-mono text-[11px] text-text-primary leading-relaxed focus:outline-none resize-y select-text"
            />
          </div>
        )}
      </div>
    </div>
  );
};

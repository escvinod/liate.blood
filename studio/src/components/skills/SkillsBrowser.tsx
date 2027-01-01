import React, { useEffect, useState } from 'react';
import { defaultLapiClient } from '../../lib/lapiClient';
import { useWorkspaceRegistry } from '../../store/workspaceRegistry';
import { HugeiconsIcon } from '@hugeicons/react';
import HammerIcon from '@hugeicons/core-free-icons/HammerIcon';
import ReloadIcon from '@hugeicons/core-free-icons/ReloadIcon';
import CheckmarkCircle01Icon from '@hugeicons/core-free-icons/CheckmarkCircle01Icon';

const toSlug = (raw: string): string =>
  raw
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'skill';

export const SkillsBrowser: React.FC = () => {
  const [skills, setSkills] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const registrySkills = useWorkspaceRegistry((s) => s.skills);
  const addSkill = useWorkspaceRegistry((s) => s.addSkill);

  const loadSkills = async () => {
    setLoading(true);
    try {
      const list = await defaultLapiClient.fetchSkills();
      setSkills(list);
      const existing = useWorkspaceRegistry.getState().skills;
      for (const name of list) {
        const slug = toSlug(name);
        const id = `runtime-${slug}`;
        const path = `./.liate/skills/${slug}.md`;
        if (!existing.some((sk) => sk.id === id || sk.slug === slug || sk.path === path)) {
          addSkill({
            id,
            slug,
            title: name,
            summary: 'Detected from local liate.cpp runtime.',
            path,
            content: `---\nname: ${slug}\ndescription: Skill ${name} from liate.cpp runtime\n---\n\n# ${name}\n`,
            enabled: true,
            source: 'local',
          });
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSkills();
  }, []);

  const displayedSkills = Array.from(
    new Set([
      ...skills,
      ...registrySkills.map((s) => s.title || s.slug),
    ])
  );

  return (
    <div className="flex flex-col h-full bg-panel text-xs select-none">
      <div className="h-9 px-3 border-b border-border flex items-center justify-between shrink-0">
        <span className="font-semibold text-text-secondary uppercase tracking-wider text-[10px] flex items-center gap-1.5">
          <HugeiconsIcon icon={HammerIcon} size={12} />
          LAPI Skills & Tools
        </span>
        <button
          onClick={loadSkills}
          disabled={loading}
          className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-element transition cursor-pointer"
          title="Refresh Skills from LAPI Runtime"
        >
          <HugeiconsIcon
            icon={ReloadIcon}
            size={12}
            className={loading ? 'animate-spin text-[#EDEDED]' : ''}
          />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {displayedSkills.length === 0 ? (
          <div className="p-3 text-center text-text-secondary space-y-2">
            <p>No external skills detected from runtime.</p>
            <p className="text-[10px] text-text-secondary/70">
              Default system tools (bash, file_reader, git) are built into the Liate runtime.
            </p>
          </div>
        ) : (
          displayedSkills.map((skill) => {
            const isRuntime = skills.includes(skill);
            return (
              <div
                key={skill}
                className="p-2 rounded bg-[#232323] flex items-center justify-between"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <HugeiconsIcon icon={CheckmarkCircle01Icon} size={12} className="text-status-success shrink-0" />
                  <span className="font-mono text-text-primary text-[11px] truncate">{skill}</span>
                </div>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-element text-text-secondary shrink-0">
                  {isRuntime ? 'active' : 'registry'}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

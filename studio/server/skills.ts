// server/skills.ts
// Real skills.sh (1.26M+ SKILL.md registry) search, fetch, inline write & .liate/skills manager

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LIATE_ROOT } from './mcp';

export const WORKSPACE_SKILLS_DIR = path.join(LIATE_ROOT, '.liate', 'skills');

export interface SkillSearchResult {
  id: string;
  source: string;
  skillId: string;
  name: string;
  installs?: number;
}

export interface InstalledSkillInfo {
  skillId: string;
  path: string;
  bytes: number;
  preview?: string;
  content?: string;
}

export function sanitizeSkillId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\.md$/i, '')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'custom-skill';
}

function resolveSkillPath(skillId: string): string {
  const safeId = sanitizeSkillId(skillId);
  const full = path.resolve(WORKSPACE_SKILLS_DIR, `${safeId}.md`);
  const base = path.resolve(WORKSPACE_SKILLS_DIR);
  if (!full.startsWith(base + path.sep)) {
    throw new Error('Invalid skill path');
  }
  return full;
}

function extractPreview(content: string): string {
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line === '---' || line.startsWith('name:') || line.startsWith('#')) continue;
    if (line.toLowerCase().startsWith('description:')) {
      return line.slice(12).trim().slice(0, 120);
    }
    return line.slice(0, 120);
  }
  return '';
}

export function listInstalledSkills(): InstalledSkillInfo[] {
  if (!existsSync(WORKSPACE_SKILLS_DIR)) return [];
  const files = readdirSync(WORKSPACE_SKILLS_DIR)
    .filter((f) => f.toLowerCase().endsWith('.md'))
    .sort();
  return files.map((file) => {
    const full = path.join(WORKSPACE_SKILLS_DIR, file);
    const stat = statSync(full);
    let preview = '';
    let content = '';
    try {
      content = readFileSync(full, 'utf-8');
      preview = extractPreview(content.slice(0, 1200));
    } catch {
      preview = '';
      content = '';
    }
    return {
      skillId: file.replace(/\.md$/i, ''),
      path: `.liate/skills/${file}`,
      bytes: stat.size,
      preview,
      content,
    };
  });
}

export function readInstalledSkill(skillId: string): {
  ok: boolean;
  skillId: string;
  path: string;
  content?: string;
  bytes?: number;
  error?: string;
} {
  const safeId = sanitizeSkillId(skillId);
  const full = resolveSkillPath(safeId);
  if (!existsSync(full)) {
    return { ok: false, skillId: safeId, path: `.liate/skills/${safeId}.md`, error: 'Skill not found' };
  }
  const content = readFileSync(full, 'utf-8');
  return {
    ok: true,
    skillId: safeId,
    path: `.liate/skills/${safeId}.md`,
    content,
    bytes: Buffer.byteLength(content, 'utf-8'),
  };
}

export function saveSkillContent(skillId: string, content: string): {
  ok: boolean;
  skillId: string;
  path: string;
  bytes: number;
  error?: string;
} {
  const trimmed = content.trim();
  if (!trimmed) {
    return { ok: false, skillId: sanitizeSkillId(skillId), path: '', bytes: 0, error: 'SKILL.md content is required.' };
  }
  if (!existsSync(WORKSPACE_SKILLS_DIR)) {
    mkdirSync(WORKSPACE_SKILLS_DIR, { recursive: true });
  }
  const safeId = sanitizeSkillId(skillId);
  const destPath = resolveSkillPath(safeId);
  writeFileSync(destPath, trimmed, 'utf-8');
  return {
    ok: true,
    skillId: safeId,
    path: `.liate/skills/${safeId}.md`,
    bytes: Buffer.byteLength(trimmed, 'utf-8'),
  };
}

export function deleteInstalledSkill(skillId: string): InstalledSkillInfo[] {
  const safeId = sanitizeSkillId(skillId);
  const full = resolveSkillPath(safeId);
  if (existsSync(full)) {
    try {
      unlinkSync(full);
    } catch {
      // ignore
    }
  }
  return listInstalledSkills();
}

export async function searchSkillsSh(query: string, limit = 10): Promise<{
  ok: boolean;
  query: string;
  count: number;
  skills: SkillSearchResult[];
  error?: string;
}> {
  const q = query.trim() || 'agent';
  const safeLimit = Math.min(20, Math.max(1, Number(limit) || 10));
  try {
    const res = await fetch(
      `https://skills.sh/api/search?q=${encodeURIComponent(q)}&limit=${safeLimit}`
    );
    if (!res.ok) {
      return { ok: false, query: q, count: 0, skills: [], error: `skills.sh HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      skills?: SkillSearchResult[];
      count?: number;
    };
    const list = Array.isArray(data.skills) ? data.skills : [];
    return {
      ok: true,
      query: q,
      count: data.count ?? list.length,
      skills: list,
    };
  } catch (err) {
    return {
      ok: false,
      query: q,
      count: 0,
      skills: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function fetchSkillFromGithub(source: string, rawSkillId: string): Promise<{
  ok: boolean;
  skillId: string;
  source: string;
  url?: string;
  path?: string;
  bytes?: number;
  content?: string;
  error?: string;
}> {
  const cleanSource = source.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  const skillId = sanitizeSkillId(rawSkillId);
  if (!cleanSource || !/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(cleanSource)) {
    return {
      ok: false,
      skillId,
      source: cleanSource,
      error: 'Expected GitHub source in owner/repo format.',
    };
  }

  const rawId = rawSkillId.trim().replace(/[^a-zA-Z0-9._-]/g, '-');
  const candidates = [
    `https://raw.githubusercontent.com/${cleanSource}/main/skills/${rawId}/SKILL.md`,
    `https://raw.githubusercontent.com/${cleanSource}/main/${rawId}/SKILL.md`,
    `https://raw.githubusercontent.com/${cleanSource}/main/SKILL.md`,
    `https://raw.githubusercontent.com/${cleanSource}/master/skills/${rawId}/SKILL.md`,
    `https://raw.githubusercontent.com/${cleanSource}/master/${rawId}/SKILL.md`,
    `https://raw.githubusercontent.com/${cleanSource}/master/SKILL.md`,
  ];

  let content: string | null = null;
  let fetchedUrl = '';
  for (const url of candidates) {
    try {
      const r = await fetch(url);
      if (r.ok) {
        content = await r.text();
        fetchedUrl = url;
        break;
      }
    } catch {
      // try next candidate
    }
  }

  if (!content) {
    return {
      ok: false,
      skillId,
      source: cleanSource,
      error: `Could not locate SKILL.md in ${cleanSource}`,
    };
  }

  const saved = saveSkillContent(skillId, content);
  return {
    ok: saved.ok,
    skillId: saved.skillId,
    source: cleanSource,
    url: fetchedUrl,
    path: saved.path,
    bytes: saved.bytes,
    content,
    error: saved.error,
  };
}

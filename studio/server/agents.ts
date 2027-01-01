// server/agents.ts
// Real lossless read/write for hub/agents/<slug>/agent.json (or <slug>.json)

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LIATE_ROOT } from './mcp';

export const HUB_AGENTS_DIR = path.join(LIATE_ROOT, 'hub', 'agents');

function sanitizeSlug(raw: string): string {
  const clean = raw.trim();
  if (!clean || clean.includes('..') || clean.includes('/') || clean.includes('\\')) {
    throw new Error('Invalid agent slug');
  }
  return clean;
}

export function resolveAgentManifest(slug: string): {
  slug: string;
  file: string;
  absPath: string;
  relPath: string;
} | null {
  const safeSlug = sanitizeSlug(slug);
  const agentDir = path.resolve(HUB_AGENTS_DIR, safeSlug);
  const base = path.resolve(HUB_AGENTS_DIR);
  if (!agentDir.startsWith(base + path.sep)) {
    throw new Error('Invalid agent directory');
  }
  if (!existsSync(agentDir)) return null;

  for (const candidate of ['agent.json', `${safeSlug}.json`]) {
    const absPath = path.join(agentDir, candidate);
    if (existsSync(absPath)) {
      return {
        slug: safeSlug,
        file: candidate,
        absPath,
        relPath: `hub/agents/${safeSlug}/${candidate}`,
      };
    }
  }
  return null;
}

export function readAgentManifest(slug: string): {
  ok: boolean;
  slug: string;
  file?: string;
  path?: string;
  manifest?: Record<string, unknown>;
  error?: string;
} {
  try {
    const target = resolveAgentManifest(slug);
    if (!target) {
      return { ok: false, slug, error: `Manifest not found for '${slug}'` };
    }
    const raw = readFileSync(target.absPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, slug, error: `${target.relPath} is not a JSON object` };
    }
    return {
      ok: true,
      slug: target.slug,
      file: target.file,
      path: target.relPath,
      manifest: parsed as Record<string, unknown>,
    };
  } catch (err) {
    return {
      ok: false,
      slug,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function listHubAgents(): Array<{
  slug: string;
  name: string;
  path: string;
  manifest: Record<string, unknown>;
}> {
  if (!existsSync(HUB_AGENTS_DIR)) return [];
  const entries = readdirSync(HUB_AGENTS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b));

  const out: Array<{
    slug: string;
    name: string;
    path: string;
    manifest: Record<string, unknown>;
  }> = [];

  for (const slug of entries) {
    try {
      const target = resolveAgentManifest(slug);
      if (!target) continue;
      const raw = readFileSync(target.absPath, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
      const aBlock = (parsed.A ?? parsed.agent) as Record<string, unknown> | string | undefined;
      const name =
        typeof aBlock === 'string'
          ? aBlock
          : aBlock && typeof aBlock === 'object' && typeof aBlock.name === 'string'
          ? aBlock.name
          : slug;
      out.push({ slug, name, path: target.relPath, manifest: parsed });
    } catch {
      // Skip malformed agent manifests without failing the whole Hub listing
    }
  }
  return out;
}

export function writeAgentManifest(
  slug: string,
  manifest: Record<string, unknown>
): {
  ok: boolean;
  slug: string;
  file?: string;
  path?: string;
  error?: string;
} {
  try {
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      return { ok: false, slug, error: 'Manifest body must be a JSON object.' };
    }
    const target = resolveAgentManifest(slug);
    if (!target) {
      return { ok: false, slug, error: `Manifest not found for '${slug}'` };
    }
    const formatted = JSON.stringify(manifest, null, 2) + '\n';
    writeFileSync(target.absPath, formatted, 'utf-8');
    return {
      ok: true,
      slug: target.slug,
      file: target.file,
      path: target.relPath,
    };
  } catch (err) {
    return {
      ok: false,
      slug,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

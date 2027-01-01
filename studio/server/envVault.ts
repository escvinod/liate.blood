// server/envVault.ts
// Local workspace secret store backed by liate.cpp/.liate/.env
// Raw secret values are NEVER returned to the browser — only masked previews.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LIATE_ROOT } from './mcp';

export const LIATE_ENV_VAULT_PATH = path.join(LIATE_ROOT, '.liate', '.env');
export const LIATE_ENV_VAULT_REL = '.liate/.env';

const VALID_KEY_RE = /^[A-Z_][A-Z0-9_]*$/;

export interface VaultEnvEntry {
  key: string;
  masked: string;
  source: 'workspace';
}

export function normalizeEnvKey(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_')
    .replace(/^(\d)/, '_$1');
}

function unquoteEnvValue(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2) {
    if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      return trimmed
        .slice(1, -1)
        .replace(/\\n/g, '\n')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    }
    if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function formatEnvValue(value: string): string {
  if (/[\s#"'\\]/.test(value)) {
    const escaped = value
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\r?\n/g, '\\n');
    return `"${escaped}"`;
  }
  return value;
}

export function maskSecretValue(value: string): string {
  if (!value) return '';
  if (value.length <= 8) return '••••••••';
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

function readRawLines(): string[] {
  if (!existsSync(LIATE_ENV_VAULT_PATH)) return [];
  const text = readFileSync(LIATE_ENV_VAULT_PATH, 'utf8');
  return text.split(/\r?\n/);
}

function writeRawLines(lines: string[]) {
  const dir = path.dirname(LIATE_ENV_VAULT_PATH);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const normalized = lines.join('\n').replace(/\n*$/, '\n');
  writeFileSync(LIATE_ENV_VAULT_PATH, normalized, { encoding: 'utf8', mode: 0o600 });
}

/** Server-only helper: returns full unmasked map for server-side header injection. */
export function readVaultEnvMap(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of readRawLines()) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim().replace(/^export\s+/, '');
    if (!VALID_KEY_RE.test(key)) continue;
    const val = unquoteEnvValue(line.slice(eq + 1));
    if (val) map[key] = val;
  }
  return map;
}

/** Safe for browser responses: returns key names and masked previews only. */
export function listVaultEnvKeys(): {
  ok: true;
  path: string;
  entries: VaultEnvEntry[];
} {
  const map = readVaultEnvMap();
  const entries: VaultEnvEntry[] = Object.keys(map)
    .sort()
    .map((key) => ({
      key,
      masked: maskSecretValue(map[key]),
      source: 'workspace',
    }));
  return { ok: true, path: LIATE_ENV_VAULT_REL, entries };
}

export function setVaultEnvVar(
  rawKey: string,
  rawValue: string
):
  | { ok: true; key: string; masked: string; path: string }
  | { ok: false; error: string } {
  const key = normalizeEnvKey(rawKey);
  if (!key || !VALID_KEY_RE.test(key)) {
    return { ok: false, error: 'Invalid environment variable key.' };
  }
  const value = rawValue.trim();
  if (!value) {
    return deleteVaultEnvVar(key);
  }

  const lines = readRawLines();
  const formatted = `${key}=${formatEnvValue(value)}`;
  let replaced = false;
  const next = lines.map((line) => {
    const eq = line.indexOf('=');
    if (eq <= 0 || line.trim().startsWith('#')) return line;
    const existingKey = line.slice(0, eq).trim().replace(/^export\s+/, '');
    if (existingKey === key) {
      replaced = true;
      return formatted;
    }
    return line;
  });

  if (!replaced) {
    if (next.length > 0 && next[next.length - 1].trim() === '') {
      next[next.length - 1] = formatted;
    } else {
      next.push(formatted);
    }
  }

  writeRawLines(next);
  return {
    ok: true,
    key,
    masked: maskSecretValue(value),
    path: LIATE_ENV_VAULT_REL,
  };
}

export function deleteVaultEnvVar(keyRaw: string): {
  ok: true;
  key: string;
  masked: string;
  path: string;
} {
  const key = normalizeEnvKey(keyRaw);
  const lines = readRawLines();
  if (lines.length > 0) {
    const filtered = lines.filter((line) => {
      const eq = line.indexOf('=');
      if (eq <= 0 || line.trim().startsWith('#')) return true;
      const existingKey = line.slice(0, eq).trim().replace(/^export\s+/, '');
      return existingKey !== key;
    });
    if (filtered.length !== lines.length) {
      writeRawLines(filtered);
    }
  }
  return { ok: true, key, masked: '', path: LIATE_ENV_VAULT_REL };
}

/**
 * Resolves auth headers for /api/a2a/send:
 * prefers explicit headers sent by the caller, otherwise injects matching keys
 * from .liate/.env on the server without exposing raw values to the browser.
 */
export function resolveA2AAuthHeaders(
  envKeys?: string[],
  existingHeaders?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = { ...(existingHeaders || {}) };
  if (!envKeys || envKeys.length === 0) return headers;

  const vault = readVaultEnvMap();
  const hasAuth = Object.keys(headers).some((h) => h.toLowerCase() === 'authorization');
  const hasApiKey = Object.keys(headers).some((h) => h.toLowerCase() === 'x-api-key');

  for (const rawKey of envKeys) {
    const key = normalizeEnvKey(rawKey);
    const val = vault[key];
    if (!val) continue;
    if (/BEARER|TOKEN|AUTH/i.test(key) && !hasAuth) {
      headers.Authorization = val.startsWith('Bearer ') ? val : `Bearer ${val}`;
    } else if (/KEY/i.test(key) && !hasApiKey) {
      headers['x-api-key'] = val;
    }
  }

  return headers;
}

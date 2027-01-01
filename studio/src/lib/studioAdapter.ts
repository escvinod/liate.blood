export type StudioMode = 'local' | 'cloud';

export interface StudioAdapter {
  /** 'local' = liate.cpp/studio Vite+Hono | 'cloud' = liate.dev/platform */
  mode: StudioMode;
  /** Base prefix for Studio API routes (defaults to '/api'). */
  apiBaseUrl: string;
  /** Optional headers injected on every Studio API call (e.g. auth / workspace ID). */
  getHeaders?: () => Record<string, string>;
  /** Optional custom fetch override (for mocks, auth refresh, or host transports). */
  fetchImpl?: typeof fetch;
}

export const localStudioAdapter: StudioAdapter = {
  mode: 'local',
  apiBaseUrl: '/api',
};

let activeAdapter: StudioAdapter = { ...localStudioAdapter };

export function configureStudioAdapter(overrides: Partial<StudioAdapter>): StudioAdapter {
  activeAdapter = {
    ...activeAdapter,
    ...overrides,
  };
  return activeAdapter;
}

export function getStudioAdapter(): StudioAdapter {
  return activeAdapter;
}

/**
 * Resolves a Studio API path (e.g. '/api/models?refresh=1' or '/models')
 * against the active adapter's apiBaseUrl.
 */
export function studioApiUrl(apiPath: string): string {
  if (/^https?:\/\//i.test(apiPath)) return apiPath;
  const base = (activeAdapter.apiBaseUrl || '/api').replace(/\/+$/, '');
  const normalized = apiPath.startsWith('/api/')
    ? apiPath.slice(4)
    : apiPath === '/api'
    ? ''
    : apiPath.startsWith('/')
    ? apiPath
    : `/${apiPath}`;
  return `${base}${normalized}`;
}

/**
 * Host-aware fetch wrapper used across @openliate/studio UI components so
 * closed-source hosts (liate.dev/platform) can swap backend routes without forking UI.
 */
export function studioFetch(apiPath: string, init: RequestInit = {}): Promise<Response> {
  const url = studioApiUrl(apiPath);
  const customHeaders = activeAdapter.getHeaders ? activeAdapter.getHeaders() : {};
  const headers = new Headers(init.headers);
  for (const [k, v] of Object.entries(customHeaders)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  const fn = activeAdapter.fetchImpl || fetch;
  return fn(url, { ...init, headers });
}

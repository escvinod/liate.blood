// server/models.ts
// Live multi-provider LLM & capability discovery (zero hardcoded dummy models)

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { LIATE_ROOT } from './mcp';

export type ModelCapability =
  | 'text'
  | 'decision'
  | 'voice'
  | 'stt'
  | 'tts'
  | 'vision'
  | 'embeddings';

export interface StudioModelSpec {
  id: string;
  label: string;
  source: 'provider-api';
  provider: string;
  badge: string;
  summary: string;
  capabilities: ModelCapability[];
}

const LIATE_ENV_PATH = path.join(LIATE_ROOT, '.env');
let modelsCache: { ts: number; models: StudioModelSpec[] } | null = null;
const MODELS_CACHE_TTL_MS = 2 * 60_000;

function loadLiateDotEnv(): Record<string, string> {
  if (!existsSync(LIATE_ENV_PATH)) return {};
  const result: Record<string, string> = {};
  const lines = readFileSync(LIATE_ENV_PATH, 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && val) result[key] = val;
  }
  return result;
}

function classifyCloudflareTask(id: string, taskName: string): ModelCapability[] {
  const t = taskName.toLowerCase();
  const lowId = id.toLowerCase();
  if (t.includes('automatic speech recognition') || t.includes('speech-to-text')) return ['stt'];
  if (t.includes('text-to-speech')) return ['tts'];
  if (t.includes('voice activity detection')) return ['voice'];
  if (t.includes('embedding')) return ['embeddings'];
  if (
    t.includes('text-to-image') ||
    t.includes('image-to-text') ||
    t.includes('image classification') ||
    t.includes('object detection')
  ) {
    return ['vision'];
  }
  if (t.includes('text classification') || t.includes('translation')) return ['decision'];
  if (t.includes('text generation')) {
    if (/llama-guard|clef|guard/.test(lowId)) return ['decision'];
    if (/clairic/.test(lowId)) return [];
    if (/vision|moondream|llava|pixtral/.test(lowId)) return ['vision', 'text'];
    return ['text'];
  }
  return ['text'];
}

function classifyCapabilities(
  id: string,
  _metaText: string,
  inputMods: string[] = [],
  outputMods: string[] = []
): ModelCapability[] {
  const lowId = id.toLowerCase();
  const inM = inputMods.map((x) => String(x).toLowerCase());
  const outM = outputMods.map((x) => String(x).toLowerCase());

  if (/lyria|musicgen|suno|udio/.test(lowId)) return ['voice'];
  if (/whisper|transcribe|\bstt\b|\basr\b|deepgram\/nova|deepgram\/flux/.test(lowId)) return ['stt'];
  if (/\btts\b|aura-|melotts|bulbul|timbre|assemblyai\/.*tts|kokoro|playht|elevenlabs/.test(lowId)) {
    return ['tts'];
  }
  if (/embedding|embeddings|\bbge-|bge\/|rerank|voyage-/.test(lowId)) return ['embeddings'];
  if (/flux|stable-diffusion|sdxl|dall-e|imagen|lucid-origin|ideogram|recraft/.test(lowId)) {
    return ['vision'];
  }
  if (/toolcall|llama-guard|distilbert|clef|indictrans|prism|classifier|guardrail|reranker/.test(lowId)) {
    return ['decision'];
  }
  if (/clairic/.test(lowId)) return [];

  const caps: ModelCapability[] = ['text'];
  if (inM.includes('image') || /vision|-vl\b|llava|pixtral|moondream/.test(lowId)) {
    caps.push('vision');
  }
  if (outM.includes('audio') && !inM.includes('text')) {
    return ['voice'];
  }
  return caps;
}

async function fetchJsonWithTimeout(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 5_000
): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getRealModels(
  extraEnv: Record<string, string> = {},
  refresh = false
): Promise<StudioModelSpec[]> {
  const hasExtra = Object.keys(extraEnv).length > 0;
  if (!refresh && !hasExtra && modelsCache && Date.now() - modelsCache.ts < MODELS_CACHE_TTL_MS) {
    return modelsCache.models;
  }

  const env: Record<string, string> = {
    ...loadLiateDotEnv(),
    ...extraEnv,
  };

  const tasks: Promise<StudioModelSpec[]>[] = [];

  if (env.OPENAI_API_KEY) {
    tasks.push(
      fetchJsonWithTimeout('https://api.openai.com/v1/models', {
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      }).then((data) =>
        Array.isArray(data?.data)
          ? data.data.map((m: any) => ({
              id: `openai/${m.id}`,
              label: m.id,
              source: 'provider-api' as const,
              provider: 'openai',
              badge: 'openai',
              summary: m.owned_by ? `Owned by ${m.owned_by}` : 'Live from OpenAI API',
              capabilities: classifyCapabilities(m.id, m.owned_by || ''),
            }))
          : []
      )
    );
  }

  if (env.ANTHROPIC_API_KEY) {
    tasks.push(
      fetchJsonWithTimeout('https://api.anthropic.com/v1/models', {
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      }).then((data) =>
        Array.isArray(data?.data)
          ? data.data.map((m: any) => ({
              id: `anthropic/${m.id}`,
              label: m.display_name || m.id,
              source: 'provider-api' as const,
              provider: 'anthropic',
              badge: 'anthropic',
              summary: m.id,
              capabilities: classifyCapabilities(m.id, `${m.display_name || ''} vision text`),
            }))
          : []
      )
    );
  }

  if (env.GEMINI_API_KEY) {
    tasks.push(
      fetchJsonWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(env.GEMINI_API_KEY)}`
      ).then((data) =>
        Array.isArray(data?.models)
          ? data.models.map((m: any) => {
              const shortId = String(m.name || '').replace(/^models\//, '');
              const methods = Array.isArray(m.supportedGenerationMethods)
                ? m.supportedGenerationMethods.join(' ')
                : '';
              return {
                id: `google/${shortId}`,
                label: shortId,
                source: 'provider-api' as const,
                provider: 'google',
                badge: 'google',
                summary: m.displayName || m.description || 'Live from Gemini API',
                capabilities: classifyCapabilities(shortId, `${m.description || ''} ${methods}`),
              };
            })
          : []
      )
    );
  }

  if (env.OPENROUTER_API_KEY) {
    tasks.push(
      fetchJsonWithTimeout('https://openrouter.ai/api/v1/models', {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      }).then((data) => {
        if (!Array.isArray(data?.data)) return [];
        const freeModels = data.data.filter((m: any) => {
          const id = String(m.id || '');
          const promptZero = String(m.pricing?.prompt ?? '') === '0';
          const compZero = String(m.pricing?.completion ?? '') === '0';
          return id.endsWith(':free') || (promptZero && compZero);
        });
        return freeModels.map((m: any) => ({
          id: `openrouter/${m.id}`,
          label: m.id,
          source: 'provider-api' as const,
          provider: 'openrouter',
          badge: 'openrouter · free',
          summary: m.name || 'Free model from OpenRouter API',
          capabilities: classifyCapabilities(
            m.id,
            `${m.name || ''} ${m.description || ''}`,
            m.architecture?.input_modalities || [],
            m.architecture?.output_modalities || []
          ),
        }));
      })
    );
  }

  if (env.CLOUDFLARE_API_TOKEN && env.CLOUDFLARE_ACCOUNT_ID) {
    tasks.push(
      fetchJsonWithTimeout(
        `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/models/search?per_page=100`,
        {
          Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
        }
      ).then((data) =>
        Array.isArray(data?.result)
          ? data.result.map((m: any) => ({
              id: `cloudflare/${m.name}`,
              label: m.name,
              source: 'provider-api' as const,
              provider: 'cloudflare',
              badge: `cloudflare · ${m.task?.name || 'live'}`,
              summary: m.description || 'Live from Cloudflare Workers AI API',
              capabilities: classifyCloudflareTask(m.name, m.task?.name || ''),
            }))
          : []
      )
    );
  }

  if (env.NEON_AI_GATEWAY_TOKEN && env.NEON_AI_GATEWAY_BASE_URL) {
    const base = env.NEON_AI_GATEWAY_BASE_URL.replace(/\/+$/, '');
    tasks.push(
      fetchJsonWithTimeout(`${base}/models`, {
        Authorization: `Bearer ${env.NEON_AI_GATEWAY_TOKEN}`,
      }).then((data) =>
        Array.isArray(data?.data)
          ? data.data.map((m: any) => ({
              id: `neon/${m.id}`,
              label: m.id,
              source: 'provider-api' as const,
              provider: 'neon',
              badge: 'neon',
              summary: m.owned_by || 'Live from Neon AI Gateway',
              capabilities: classifyCapabilities(m.id, m.owned_by || ''),
            }))
          : []
      )
    );
  }

  if (env.MASTRA_GATEWAY_API_KEY) {
    const rawBase = (env.MASTRA_GATEWAY_URL || 'https://gateway-api.mastra.ai').replace(/\/+$/, '');
    const base = rawBase.endsWith('/v1') ? rawBase : `${rawBase}/v1`;
    tasks.push(
      fetchJsonWithTimeout(`${base}/models`, {
        Authorization: `Bearer ${env.MASTRA_GATEWAY_API_KEY}`,
      }).then((data) =>
        Array.isArray(data?.data)
          ? data.data.slice(0, 80).map((m: any) => ({
              id: `mastra/${m.id}`,
              label: m.id,
              source: 'provider-api' as const,
              provider: 'mastra',
              badge: 'mastra',
              summary: m.owned_by || 'Live from Mastra Gateway',
              capabilities: classifyCapabilities(
                m.id,
                `${m.owned_by || ''} ${(m.endpoints || []).join(' ')}`,
                m.input_modalities || [],
                m.output_modalities || []
              ),
            }))
          : []
      )
    );
  }

  if (env.SARVAM_API_KEY) {
    tasks.push(
      fetchJsonWithTimeout('https://api.sarvam.ai/v1/models', {
        'api-subscription-key': env.SARVAM_API_KEY,
        Authorization: `Bearer ${env.SARVAM_API_KEY}`,
      }).then((data) =>
        Array.isArray(data?.data)
          ? data.data.map((m: any) => ({
              id: `sarvam/${m.id}`,
              label: m.id,
              source: 'provider-api' as const,
              provider: 'sarvam',
              badge: 'sarvam',
              summary: m.owned_by ? `Owned by ${m.owned_by}` : 'Live from Sarvam AI API',
              capabilities: classifyCapabilities(m.id, `${m.owned_by || ''} text`),
            }))
          : []
      )
    );
  }

  if (env.AI_GATEWAY_API_KEY) {
    tasks.push(
      fetchJsonWithTimeout('https://ai-gateway.vercel.sh/v1/models', {
        Authorization: `Bearer ${env.AI_GATEWAY_API_KEY}`,
      }).then((data) =>
        Array.isArray(data?.data)
          ? data.data.slice(0, 80).map((m: any) => ({
              id: `vercel/${m.id}`,
              label: m.id,
              source: 'provider-api' as const,
              provider: 'vercel',
              badge: 'vercel',
              summary: m.owned_by || 'Live from Vercel AI Gateway',
              capabilities: classifyCapabilities(
                m.id,
                `${m.owned_by || ''} ${m.type || ''}`,
                m.input_modalities || [],
                m.output_modalities || []
              ),
            }))
          : []
      )
    );
  }

  if (env.DEEPGRAM_API_KEY) {
    const host = env.DEEPGRAM_REGION === 'in' ? 'api.in.deepgram.com' : 'api.deepgram.com';
    tasks.push(
      fetchJsonWithTimeout(`https://${host}/v1/models`, {
        Authorization: `Token ${env.DEEPGRAM_API_KEY}`,
      }).then((data) => {
        const sttModels: StudioModelSpec[] = (Array.isArray(data?.stt) ? data.stt : []).map(
          (m: any) => ({
            id: `deepgram/${m.canonical_name || m.name}`,
            label: m.canonical_name || m.name,
            source: 'provider-api' as const,
            provider: 'deepgram',
            badge: 'deepgram · stt',
            summary: m.architecture || 'Speech-to-Text (Deepgram API)',
            capabilities: ['stt', 'voice'],
          })
        );
        const ttsModels: StudioModelSpec[] = (Array.isArray(data?.tts) ? data.tts : []).map(
          (m: any) => ({
            id: `deepgram/${m.canonical_name || m.name}`,
            label: m.canonical_name || m.name,
            source: 'provider-api' as const,
            provider: 'deepgram',
            badge: 'deepgram · tts',
            summary: m.architecture || 'Text-to-Speech (Deepgram API)',
            capabilities: ['tts', 'voice'],
          })
        );
        return [...sttModels, ...ttsModels];
      })
    );
  }

  const ollamaBase = (env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  tasks.push(
    fetchJsonWithTimeout(`${ollamaBase}/api/tags`, {}, 2_000).then((data) =>
      Array.isArray(data?.models)
        ? data.models.map((m: any) => ({
            id: `ollama/${m.name}`,
            label: m.name,
            source: 'provider-api' as const,
            provider: 'ollama',
            badge: 'ollama · local',
            summary: m.details?.parameter_size
              ? `${m.details.parameter_size} local model`
              : 'Live from local Ollama',
            capabilities: classifyCapabilities(
              m.name,
              `${m.details?.family || ''} ${m.details?.parameter_size || ''}`
            ),
          }))
        : []
    )
  );

  const results = await Promise.all(tasks);
  const seen = new Set<string>();
  const merged: StudioModelSpec[] = [];
  for (const group of results) {
    for (const model of group) {
      if (!model.id || seen.has(model.id)) continue;
      seen.add(model.id);
      merged.push(model);
    }
  }

  if (!hasExtra) {
    modelsCache = { ts: Date.now(), models: merged };
  }
  return merged;
}

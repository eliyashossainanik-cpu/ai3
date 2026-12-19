/**
 * RESTART AI — Cloudflare Pages Edge API Proxy
 *
 * Web-standard Worker handler (zero Node-only imports) that serves:
 *  - GET  /api/health
 *  - POST /api/teach
 *  - POST /api/generate-lesson-video
 *  - POST /api/generate-live-sketch
 *  - POST /api/tts-speech
 *
 * Configure GEMINI_API_KEY (or comma-separated GEMINI_API_KEYS pool) in Cloudflare Pages:
 *   npx wrangler pages secret put GEMINI_API_KEY
 * Optionally bind a free Cloudflare KV namespace named RESTART_CACHE for persistent
 * global cross-PoP lesson caching (100,000 free reads/day).
 */

import {
  callOpenAiCompatJson,
  fetchLiveKnowledgeForPrompt,
} from '../../src/utils/knowledgeFetcher';
import {
  buildKnowledgeSketchLesson,
  buildKnowledgeTutorPayload,
} from '../../src/utils/smartVisualComposer';
import {
  buildLiveSketchSystemPrompt,
  buildTutorSystemPrompt,
  extractJsonObject,
  isValidLiveSketchPayload,
} from '../../src/utils/aiLessonPrompts';

const KILO_FREE_MODELS = [
  'upstage/solar-mini-4-5-free',
  'nvidia/nemotron-3.5-super-vl:free',
  'liquid/lfm-3-1.7b:free',
] as const;

async function tryZeroKeyFreeAi(
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 28000
): Promise<{ text: string; provider: string } | null> {
  for (const model of KILO_FREE_MODELS) {
    const out = await callOpenAiCompatJson({
      url: 'https://api.kilo.ai/api/gateway/chat/completions',
      model,
      systemPrompt,
      userPrompt,
      timeoutMs,
      extraHeaders: { 'X-Title': 'RESTART AI' },
    });
    if (out) return { text: out, provider: 'free_ai' };
  }
  return null;
}

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface WorkersAiLike {
  run(model: string, input: Record<string, unknown>): Promise<{ response?: string }>;
}

interface Env {
  GEMINI_API_KEY?: string;
  GEMINI_API_KEYS?: string;
  GROQ_API_KEY?: string;
  GROQ_API_KEYS?: string;
  OPENROUTER_API_KEY?: string;
  RESTART_CACHE?: KvNamespaceLike;
  AI?: WorkersAiLike;
}

interface PagesContext {
  request: Request;
  env: Env;
  params: { path?: string[] | string };
  waitUntil?: (promise: Promise<unknown>) => void;
}

const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const TEXT_MODEL_CASCADE = ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;
const SHARED_CACHE_TTL_SEC = 60 * 60 * 24 * 30; // 30 days

const VALID_MODELS = new Set([
  'solar_system',
  'dna_helix',
  'human_heart',
  'bohr_atom',
  'plant_cell',
  'earth_layers',
]);
const VALID_CAMERAS = new Set(['default', 'top', 'closeup', 'side']);
const VALID_VIEWS = new Set(['studio', 'whiteboard', 'split', 'notes']);

// Per-isolate LRU caches reduce Gemini API quota usage across repeated popular prompts
const sketchCache = new Map<string, Record<string, unknown>>();
const videoCache = new Map<string, Record<string, unknown>>();
const ttsCache = new Map<string, { audioBase64: string; mimeType: string; provider: 'gemini' | 'standard' }>();
const keyCooldownUntil = new Map<string, number>();
let keyRoundRobin = 0;
let ttsBlockedUntil = 0;

function getApiKeyPool(env: Env): string[] {
  const raw = [env.GEMINI_API_KEYS || '', env.GEMINI_API_KEY || '']
    .join(',')
    .split(/[\s,;]+/)
    .map((k) => k.trim())
    .filter((k) => k.length >= 16);
  return Array.from(new Set(raw));
}

function normalizeCacheKey(language: string, prompt: string): string {
  const cleaned = prompt
    .trim()
    .toLowerCase()
    .replace(/[?!।.,;:"'“”‘’()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${language}:${cleaned}`;
}

function buildEdgeCacheRequest(originUrl: string, kind: string, key: string): Request {
  const u = new URL(originUrl);
  u.pathname = `/__restart_cache/${encodeURIComponent(kind)}/${encodeURIComponent(key)}`;
  u.search = '';
  return new Request(u.toString(), { method: 'GET' });
}

async function readSharedCache(
  env: Env,
  originUrl: string,
  kind: 'sketch' | 'video' | 'tts',
  key: string,
  memoryMap: Map<string, Record<string, unknown>>
): Promise<Record<string, unknown> | null> {
  if (memoryMap.has(key)) return memoryMap.get(key)!;

  if (env.RESTART_CACHE) {
    try {
      const kvRaw = await env.RESTART_CACHE.get(`${kind}:${key}`);
      if (kvRaw) {
        const parsed = JSON.parse(kvRaw) as Record<string, unknown>;
        lruSet(memoryMap, key, parsed, kind === 'sketch' ? 80 : 40);
        return parsed;
      }
    } catch {
      // Fall through to Edge Cache API
    }
  }

  try {
    const edgeCache = (caches as unknown as { default?: Cache })?.default;
    if (edgeCache) {
      const hit = await edgeCache.match(buildEdgeCacheRequest(originUrl, kind, key));
      if (hit) {
        const parsed = (await hit.json()) as Record<string, unknown>;
        lruSet(memoryMap, key, parsed, kind === 'sketch' ? 80 : 40);
        return parsed;
      }
    }
  } catch {
    // Edge Cache unavailable in local dev
  }

  return null;
}

async function writeSharedCache(
  context: PagesContext,
  kind: 'sketch' | 'video' | 'tts',
  key: string,
  value: Record<string, unknown>,
  memoryMap: Map<string, Record<string, unknown>>,
  maxMem = 80
): Promise<void> {
  lruSet(memoryMap, key, value, maxMem);
  const serialized = JSON.stringify(value);

  const tasks: Promise<unknown>[] = [];
  if (context.env.RESTART_CACHE) {
    tasks.push(
      context.env.RESTART_CACHE.put(`${kind}:${key}`, serialized, {
        expirationTtl: SHARED_CACHE_TTL_SEC,
      }).catch(() => {})
    );
  }

  try {
    const edgeCache = (caches as unknown as { default?: Cache })?.default;
    if (edgeCache) {
      const req = buildEdgeCacheRequest(context.request.url, kind, key);
      const resp = new Response(serialized, {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': `public, max-age=${SHARED_CACHE_TTL_SEC}`,
        },
      });
      tasks.push(edgeCache.put(req, resp).catch(() => {}));
    }
  } catch {
    // Ignore when Cache API unavailable
  }

  if (tasks.length > 0) {
    const all = Promise.all(tasks);
    if (typeof context.waitUntil === 'function') {
      context.waitUntil(all);
    } else {
      await all;
    }
  }
}

async function callGeminiWithPoolAndCascade(
  apiKeys: string[],
  baseBody: Record<string, unknown>,
  timeoutMs = 28000
): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; error?: string; modelUsed?: string }> {
  const now = Date.now();
  const orderedKeys = [...apiKeys];
  if (orderedKeys.length > 1) {
    const start = keyRoundRobin % orderedKeys.length;
    keyRoundRobin = (keyRoundRobin + 1) % orderedKeys.length;
    orderedKeys.push(...orderedKeys.splice(0, start));
  }

  if (apiKeys.length === 0) {
    return {
      ok: false,
      status: 503,
      data: {},
      error: 'No Gemini API keys configured.',
    };
  }

  let lastResult: { ok: boolean; status: number; data: Record<string, unknown>; error?: string } = {
    ok: false,
    status: 503,
    data: {},
    error: 'No Gemini API keys configured.',
  };

  for (const model of TEXT_MODEL_CASCADE) {
    for (const key of orderedKeys) {
      const cooldown = keyCooldownUntil.get(key) || 0;
      if (cooldown > now) continue;

      const body = { ...baseBody, model };
      const res = await callGeminiInteraction(key, body, timeoutMs);
      if (res.ok) {
        return { ...res, modelUsed: model };
      }
      lastResult = res;

      if (res.status === 429) {
        const isDaily = /per day|daily/i.test(res.error || '');
        keyCooldownUntil.set(key, Date.now() + (isDaily ? 30 * 60_000 : 60_000));
        continue;
      }
      if (res.status >= 500 && res.status !== 504) {
        continue;
      }
      if (res.status === 404 || res.status === 400) {
        break;
      }
    }
  }

  return lastResult;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function lruSet<V>(map: Map<string, V>, key: string, value: V, maxSize: number): void {
  if (map.has(key)) map.delete(key);
  if (map.size >= maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

function sanitizeBase64Image(dataUrl?: unknown): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match || match[2].length > 6_000_000) return null;
  return { mimeType: match[1], data: match[2] };
}

function extractInteractionText(payload: Record<string, unknown>): string {
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text.trim();
  }
  const outputs = Array.isArray(payload.outputs) ? payload.outputs : [];
  for (const item of outputs) {
    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      if (rec.type === 'text' && typeof rec.text === 'string' && rec.text.trim()) {
        return rec.text.trim();
      }
    }
  }
  return '';
}

function extractInteractionAudio(payload: Record<string, unknown>): { data: string; mimeType: string } | null {
  const outAudio = payload.output_audio as Record<string, unknown> | undefined;
  if (outAudio && typeof outAudio.data === 'string' && outAudio.data) {
    return {
      data: outAudio.data,
      mimeType: typeof outAudio.mime_type === 'string' ? outAudio.mime_type : 'audio/wav',
    };
  }
  const outputs = Array.isArray(payload.outputs) ? payload.outputs : [];
  for (const item of outputs) {
    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      if (rec.type === 'audio' && typeof rec.data === 'string' && rec.data) {
        return {
          data: rec.data,
          mimeType: typeof rec.mime_type === 'string' ? rec.mime_type : 'audio/wav',
        };
      }
    }
  }
  return null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function splitSpeechChunks(input: string, maxLen = 170): string[] {
  const cleaned = input.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const parts = cleaned.split(/(?<=[।.!?,;:])\s+/);
  const chunks: string[] = [];
  let current = '';
  for (const part of parts) {
    if ((current + ' ' + part).trim().length <= maxLen) {
      current = (current + ' ' + part).trim();
    } else {
      if (current) chunks.push(current);
      if (part.length <= maxLen) {
        current = part;
      } else {
        const words = part.split(' ');
        let line = '';
        for (const w of words) {
          if ((line + ' ' + w).trim().length <= maxLen) {
            line = (line + ' ' + w).trim();
          } else {
            if (line) chunks.push(line);
            line = w.slice(0, maxLen);
          }
        }
        current = line;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.slice(0, 6);
}

async function fetchStandardTtsMp3(
  text: string,
  lang: 'bn' | 'en'
): Promise<{ audioBase64: string; mimeType: string; provider: 'standard' } | null> {
  try {
    const chunks = splitSpeechChunks(text, 170);
    if (chunks.length === 0) return null;
    const buffers: Uint8Array[] = [];
    let totalLen = 0;
    for (const chunk of chunks) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=${lang}&client=tw-ob`;
        const resp = await fetch(url, {
          signal: controller.signal,
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RestartAI/1.0)' },
        });
        if (!resp.ok) return null;
        const arr = await resp.arrayBuffer();
        if (arr.byteLength < 256) return null;
        const view = new Uint8Array(arr);
        buffers.push(view);
        totalLen += view.byteLength;
      } finally {
        clearTimeout(timer);
      }
    }
    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const b of buffers) {
      merged.set(b, offset);
      offset += b.byteLength;
    }
    return {
      audioBase64: arrayBufferToBase64(merged.buffer),
      mimeType: 'audio/mpeg',
      provider: 'standard',
    };
  } catch {
    return null;
  }
}

async function callGeminiInteraction(
  apiKey: string,
  body: Record<string, unknown>,
  timeoutMs = 28000
): Promise<{ ok: boolean; status: number; data: Record<string, unknown>; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(GEMINI_INTERACTIONS_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    });
    const text = await resp.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
    if (!resp.ok) {
      const errMsg =
        (parsed.error && typeof (parsed.error as Record<string, unknown>).message === 'string'
          ? ((parsed.error as Record<string, unknown>).message as string)
          : text.slice(0, 240)) || `Gemini API error (${resp.status})`;
      return { ok: false, status: resp.status, data: parsed, error: errMsg };
    }
    return { ok: true, status: resp.status, data: parsed };
  } catch (err) {
    return {
      ok: false,
      status: 504,
      data: {},
      error: err instanceof Error ? err.message : 'Upstream timeout',
    };
  } finally {
    clearTimeout(timer);
  }
}

const TUTOR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    reply: { type: 'string' },
    suggestedModel: { type: 'string' },
    explodeAmount: { type: 'number' },
    cameraPreset: { type: 'string' },
    switchView: { type: 'string' },
    boardCommands: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          id: { type: 'string' },
          text: { type: 'string' },
          subtext: { type: 'string' },
          color: { type: 'string' },
          fromId: { type: 'string' },
          toId: { type: 'string' },
        },
        required: ['type', 'id'],
      },
    },
    noteTitle: { type: 'string' },
    noteBullets: { type: 'array', items: { type: 'string' } },
    formulas: {
      type: 'array',
      items: {
        type: 'object',
        properties: { expression: { type: 'string' }, meaning: { type: 'string' } },
        required: ['expression', 'meaning'],
      },
    },
    flashcards: {
      type: 'array',
      items: {
        type: 'object',
        properties: { front: { type: 'string' }, back: { type: 'string' } },
        required: ['front', 'back'],
      },
    },
  },
  required: ['title', 'reply', 'boardCommands', 'noteBullets', 'formulas', 'flashcards'],
};

const SCENE_3D_OBJECT_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    label: { type: 'string' },
    shape: {
      type: 'string',
      description:
        'earth | sun | satellite | rocket | station | orbit_ring | leaf | atom | sphere | box | cylinder | cone | torus | capsule | octahedron | cloud | ring | wave',
    },
    color: { type: 'string' },
    position: { type: 'array', items: { type: 'number' } },
    scale: { type: 'array', items: { type: 'number' } },
    rotation: { type: 'array', items: { type: 'number' } },
    animation: { type: 'string' },
    animSpeed: { type: 'number' },
    emissive: { type: 'boolean' },
    opacity: { type: 'number' },
  },
  required: ['id', 'label', 'shape', 'color', 'position', 'scale', 'animation'],
};

const VIDEO_LESSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          narration: { type: 'string' },
          durationSec: { type: 'number' },
          backdropColor: { type: 'string' },
          cameraAngle: { type: 'string' },
          equation: { type: 'string' },
          keyPoints: { type: 'array', items: { type: 'string' } },
          objects: { type: 'array', items: SCENE_3D_OBJECT_SCHEMA },
          flows: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                fromId: { type: 'string' },
                toId: { type: 'string' },
                color: { type: 'string' },
                particleCount: { type: 'number' },
                speed: { type: 'number' },
                arcHeight: { type: 'number' },
              },
              required: ['id', 'fromId', 'toId', 'color'],
            },
          },
        },
        required: ['id', 'title', 'narration', 'durationSec', 'backdropColor', 'cameraAngle', 'keyPoints', 'objects', 'flows'],
      },
    },
    noteBullets: { type: 'array', items: { type: 'string' } },
    formulas: {
      type: 'array',
      items: {
        type: 'object',
        properties: { expression: { type: 'string' }, meaning: { type: 'string' } },
        required: ['expression', 'meaning'],
      },
    },
    flashcards: {
      type: 'array',
      items: {
        type: 'object',
        properties: { front: { type: 'string' }, back: { type: 'string' } },
        required: ['front', 'back'],
      },
    },
  },
  required: ['title', 'summary', 'scenes', 'noteBullets', 'formulas', 'flashcards'],
};

const LIVE_SKETCH_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    subjectTag: { type: 'string' },
    summary: { type: 'string' },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          stepTitle: { type: 'string' },
          captionBeats: { type: 'array', items: { type: 'string' } },
          noteText: { type: 'string' },
          keyConcept: { type: 'string' },
          detailText: { type: 'string' },
          exampleText: { type: 'string' },
          formula: { type: 'string' },
          teacherTip: { type: 'string' },
          clearPrevious: { type: 'boolean' },
          scene3d: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              narration: { type: 'string' },
              durationSec: { type: 'number' },
              backdropColor: { type: 'string' },
              cameraAngle: { type: 'string' },
              equation: { type: 'string' },
              keyPoints: { type: 'array', items: { type: 'string' } },
              objects: { type: 'array', items: SCENE_3D_OBJECT_SCHEMA },
              flows: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    fromId: { type: 'string' },
                    toId: { type: 'string' },
                    color: { type: 'string' },
                    arcHeight: { type: 'number' },
                  },
                  required: ['id', 'fromId', 'toId', 'color'],
                },
              },
            },
            required: ['id', 'title', 'backdropColor', 'cameraAngle', 'objects', 'flows'],
          },
          strokes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                kind: { type: 'string' },
                color: { type: 'string' },
                fill: { type: 'string' },
                dashed: { type: 'boolean' },
                flow: { type: 'boolean' },
                strokeWidth: { type: 'number' },
                x1: { type: 'number' },
                y1: { type: 'number' },
                x2: { type: 'number' },
                y2: { type: 'number' },
                cx: { type: 'number' },
                cy: { type: 'number' },
                x: { type: 'number' },
                y: { type: 'number' },
                width: { type: 'number' },
                height: { type: 'number' },
                rx: { type: 'number' },
                r: { type: 'number' },
                ry: { type: 'number' },
                points: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
                d: { type: 'string' },
                text: { type: 'string' },
                fontSize: { type: 'number' },
                align: { type: 'string' },
              },
              required: ['id', 'kind', 'color'],
            },
          },
        },
        required: ['id', 'stepTitle', 'captionBeats', 'strokes'],
      },
    },
    noteBullets: { type: 'array', items: { type: 'string' } },
    formulas: {
      type: 'array',
      items: {
        type: 'object',
        properties: { expression: { type: 'string' }, meaning: { type: 'string' } },
        required: ['expression', 'meaning'],
      },
    },
    flashcards: {
      type: 'array',
      items: {
        type: 'object',
        properties: { front: { type: 'string' }, back: { type: 'string' } },
        required: ['front', 'back'],
      },
    },
  },
  required: ['title', 'subjectTag', 'summary', 'steps', 'noteBullets', 'formulas', 'flashcards'],
};

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const subPath = url.pathname.replace(/^\/api\/?/, '');
  const apiKeys = getApiKeyPool(env);

  if (request.method === 'GET' && subPath === 'health') {
    return jsonResponse({
      ok: true,
      hasApiKey: apiKeys.length > 0,
      keyPoolSize: apiKeys.length,
      hasSharedKv: Boolean(env.RESTART_CACHE),
      hasWorkersAi: Boolean(env.AI),
      hasGroq: Boolean(env.GROQ_API_KEYS || env.GROQ_API_KEY),
      hasOpenRouter: Boolean(env.OPENROUTER_API_KEY),
      hasFreeAi: true,
      hasKnowledgeFallback: true,
      defaultVoice: 'Zephyr',
      ttsQuotaLimited: Date.now() < ttsBlockedUntil,
      runtime: 'cloudflare-pages',
    });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Not found' }, 404);
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  if (subPath === 'teach') {
    const cleanPrompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
    const language = body.language === 'bn' ? 'bn' : 'en';
    if (!cleanPrompt) return jsonResponse({ error: 'Please provide a question or topic.' }, 400);

    const langLabel = language === 'bn' ? 'Bengali (বাংলা)' : 'English';
    const contextSnippet =
      typeof body.studyContext === 'string' && body.studyContext.trim()
        ? `\n\nStudent Study Material Context:\n${body.studyContext.trim().slice(0, 4000)}`
        : '';
    const systemInstruction = [
      `You are RESTART AI, a warm, crystal-clear interactive 3D tutor and whiteboard teacher.`,
      `Respond strictly in ${langLabel} for all text fields. Keep formulas symbolic.`,
      `Available 3D models: solar_system, dna_helix, human_heart, bohr_atom, plant_cell, earth_layers. Active: ${String(body.activeModel || 'solar_system')}.`,
      `Include 1 heading, 3 connected nodes (n1, n2, n3) with arrows (n1->n2, n2->n3), note bullets, formulas, and flashcards.`,
    ].join(' ');

    const imagePayload = sanitizeBase64Image(body.boardImage);
    const inputContent = imagePayload
      ? [
          { type: 'image', mime_type: imagePayload.mimeType, data: imagePayload.data },
          { type: 'text', text: `${cleanPrompt}${contextSnippet}` },
        ]
      : `${cleanPrompt}${contextSnippet}`;

    const res = await callGeminiWithPoolAndCascade(apiKeys, {
      input: inputContent,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: TUTOR_RESPONSE_SCHEMA },
    });

    if (!res.ok) {
      // Optional Groq free-tier fallback
      const groqKeys = [env.GROQ_API_KEYS || '', env.GROQ_API_KEY || '']
        .join(',')
        .split(/[\s,;]+/)
        .map((k) => k.trim())
        .filter((k) => k.length >= 16);
      for (const gKey of groqKeys) {
        const out = await callOpenAiCompatJson({
          url: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: gKey,
          model: 'llama-3.3-70b-versatile',
          systemPrompt: buildTutorSystemPrompt(language, String(body.activeModel || 'solar_system')),
          userPrompt: `${cleanPrompt}${contextSnippet}`,
          timeoutMs: 22000,
        });
        if (out) {
          const p = extractJsonObject(out);
          if (p && typeof p.reply === 'string' && p.reply.trim()) {
            return jsonResponse({ ...p, provider: 'groq' });
          }
        }
      }

      // Built-in ZERO-KEY real AI gateway (100% free, no signup, no key required!)
      const freeAi = await tryZeroKeyFreeAi(
        buildTutorSystemPrompt(language, String(body.activeModel || 'solar_system')),
        `${cleanPrompt}${contextSnippet}`,
        24000
      );
      if (freeAi) {
        const p = extractJsonObject(freeAi.text);
        if (p && typeof p.reply === 'string' && p.reply.trim()) {
          return jsonResponse({ ...p, provider: freeAi.provider });
        }
      }

      // Optional Cloudflare Workers AI free-tier fallback (10,000 free neurons/day)
      if (env.AI && (res.status === 429 || apiKeys.length === 0)) {
        try {
          const cfRes = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
            messages: [
              {
                role: 'system',
                content:
                  language === 'bn'
                    ? 'You are RESTART AI, a warm, crystal-clear Bangladeshi science teacher. Reply strictly in concise, natural standard Bengali (2-4 sentences).'
                    : 'You are RESTART AI, a warm, crystal-clear science teacher. Reply concisely in 2-4 sentences.',
              },
              { role: 'user', content: `${cleanPrompt}${contextSnippet}` },
            ],
            max_tokens: 450,
          });
          if (cfRes?.response) {
            return jsonResponse({
              title: cleanPrompt.slice(0, 60),
              reply: cfRes.response.trim(),
              boardCommands: [],
              noteTitle: cleanPrompt.slice(0, 60),
              noteBullets: [],
              formulas: [],
              flashcards: [],
              provider: 'cloudflare-workers-ai',
            });
          }
        } catch {
          // Fall through to live Wikipedia knowledge fallback
        }
      }

      // Final safety net: live Wikipedia / DuckDuckGo verified knowledge
      const wiki = await fetchLiveKnowledgeForPrompt(cleanPrompt, language);
      if (wiki) {
        return jsonResponse(
          buildKnowledgeTutorPayload({
            question: cleanPrompt,
            language,
            title: wiki.title,
            summaryText: wiki.summaryText,
            extractText: wiki.extractText,
            sourceUrl: wiki.sourceUrl,
          })
        );
      }

      return jsonResponse({
        title: language === 'bn' ? 'প্রশ্নটি আরেকটু স্পষ্ট করো' : 'Try a Specific Topic',
        reply:
          language === 'bn'
            ? 'এই মুহূর্তে AI সার্ভিসটি একটু ব্যস্ত আছে। কয়েক সেকেন্ড পর আবার চেষ্টা করো বা নির্দিষ্ট কোনো টপিক লিখো!'
            : 'The AI service is temporarily busy right now. Please try again in a few seconds!',
        boardCommands: [],
        noteTitle: '',
        noteBullets: [],
        formulas: [],
        flashcards: [],
        provider: 'no_match',
      });
    }
    const rawText = extractInteractionText(res.data);
    if (!rawText) return jsonResponse({ error: 'Empty tutor response.' }, 502);

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    return jsonResponse({
      title: typeof parsed.title === 'string' ? parsed.title : cleanPrompt.slice(0, 60),
      reply: typeof parsed.reply === 'string' ? parsed.reply : '',
      suggestedModel: VALID_MODELS.has(String(parsed.suggestedModel)) ? parsed.suggestedModel : undefined,
      explodeAmount:
        typeof parsed.explodeAmount === 'number' ? Math.max(0, Math.min(1, parsed.explodeAmount)) : undefined,
      cameraPreset: VALID_CAMERAS.has(String(parsed.cameraPreset)) ? parsed.cameraPreset : undefined,
      switchView: VALID_VIEWS.has(String(parsed.switchView)) ? parsed.switchView : undefined,
      boardCommands: Array.isArray(parsed.boardCommands) ? parsed.boardCommands.slice(0, 14) : [],
      noteTitle: typeof parsed.noteTitle === 'string' ? parsed.noteTitle : parsed.title,
      noteBullets: Array.isArray(parsed.noteBullets)
        ? parsed.noteBullets.filter((b) => typeof b === 'string').slice(0, 8)
        : [],
      formulas: Array.isArray(parsed.formulas) ? parsed.formulas.slice(0, 5) : [],
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards.slice(0, 5) : [],
    });
  }

  if (subPath === 'generate-lesson-video') {
    const cleanPrompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1500) : '';
    const language = body.language === 'bn' ? 'bn' : 'en';
    if (!cleanPrompt) return jsonResponse({ error: 'Please enter a question.' }, 400);
    const hasContext = typeof body.studyContext === 'string' && body.studyContext.trim().length > 0;
    const cacheKey = normalizeCacheKey(language, cleanPrompt);
    if (!hasContext) {
      const hit = await readSharedCache(env, request.url, 'video', cacheKey, videoCache);
      if (hit) return jsonResponse({ ...hit, cached: true });
    }
    const langLabel = language === 'bn' ? 'Bengali (বাংলা)' : 'English';
    const systemInstruction = [
      `You are RESTART AI, an elite 3D educational video director.`,
      `Create a 4-scene animated 3D lesson in ${langLabel}.`,
      `Prefer realistic composite shapes (earth, sun, satellite, rocket, station, orbit_ring, leaf, atom) and sleek dark space backdrops (#090D16).`,
    ].join(' ');

    const res = await callGeminiWithPoolAndCascade(apiKeys, {
      input: `Create a 4-scene animated 3D video lesson answering: "${cleanPrompt}"`,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: VIDEO_LESSON_SCHEMA },
    });

    if (!res.ok) {
      // Zero-key real free AI fallback (no GEMINI_API_KEY needed on Cloudflare Pages!)
      const freeAi = await tryZeroKeyFreeAi(
        buildLiveSketchSystemPrompt(language),
        `Create a 4-step visual 3D video lesson blueprint in JSON answering this exact question:\n"${cleanPrompt}"`,
        42000
      );
      if (freeAi) {
        const parsed = extractJsonObject(freeAi.text);
        if (isValidLiveSketchPayload(parsed) && parsed) {
          const rawSteps = Array.isArray(parsed.steps) ? parsed.steps : [];
          const scenes = rawSteps
            .slice(0, 4)
            .map((s) => (s as Record<string, unknown>)?.scene3d)
            .filter(Boolean);
          if (scenes.length > 0) {
            const payload = {
              title: typeof parsed.title === 'string' ? parsed.title : cleanPrompt,
              summary: typeof parsed.summary === 'string' ? parsed.summary : '',
              scenes,
              noteBullets: Array.isArray(parsed.noteBullets) ? parsed.noteBullets : [],
              formulas: Array.isArray(parsed.formulas) ? parsed.formulas : [],
              flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
              provider: freeAi.provider,
            };
            if (!hasContext) await writeSharedCache(context, 'video', cacheKey, payload, videoCache, 40);
            return jsonResponse(payload);
          }
        }
      }

      // Final safety net: Wikipedia / DuckDuckGo
      const wiki = await fetchLiveKnowledgeForPrompt(cleanPrompt, language);
      if (wiki) {
        const kbLesson = buildKnowledgeSketchLesson({
          question: cleanPrompt,
          language,
          title: wiki.title,
          summaryText: wiki.summaryText,
          extractText: wiki.extractText,
          sourceUrl: wiki.sourceUrl,
        });
        const scenes = kbLesson.steps.slice(0, 4).map((step) => step.scene3d).filter(Boolean);
        if (scenes.length > 0) {
          return jsonResponse({
            title: kbLesson.title,
            summary: kbLesson.summary,
            scenes,
            noteBullets: kbLesson.noteBullets,
            formulas: kbLesson.formulas,
            flashcards: kbLesson.flashcards,
            sourceUrl: kbLesson.sourceUrl,
            provider: 'knowledge',
          });
        }
      }

      return jsonResponse({ error: res.error || 'AI service temporarily busy.' }, res.status === 429 ? 429 : 500);
    }
    const rawText = extractInteractionText(res.data);
    if (!rawText) return jsonResponse({ error: 'Empty video blueprint.' }, 502);
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!hasContext) await writeSharedCache(context, 'video', cacheKey, parsed, videoCache, 40);
    return jsonResponse(parsed);
  }

  if (subPath === 'generate-live-sketch') {
    const cleanPrompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 1500) : '';
    const language = body.language === 'bn' ? 'bn' : 'en';
    if (!cleanPrompt) return jsonResponse({ error: 'Please ask a question to sketch.' }, 400);
    const hasContext = typeof body.studyContext === 'string' && body.studyContext.trim().length > 0;
    const cacheKey = normalizeCacheKey(language, cleanPrompt);
    if (!hasContext) {
      const hit = await readSharedCache(env, request.url, 'sketch', cacheKey, sketchCache);
      if (hit) return jsonResponse({ ...hit, cached: true });
    }

    const langLabel = language === 'bn' ? 'Bengali (বাংলা)' : 'English';
    const contextText = hasContext ? `\n\nStudent notes/context:\n${String(body.studyContext).trim().slice(0, 3500)}` : '';
    const systemInstruction = [
      `You are RESTART AI — a beloved, crystal-clear Bangladeshi master classroom teacher.`,
      `Respond STRICTLY in ${langLabel} for all text. Keep math formulas symbolic.`,
      language === 'bn'
        ? `Write natural, warm, conversational standard Bengali (প্রমিত, প্রাঞ্জল বাংলা)—never stiff machine-translated prose! Use relatable Bangladesh analogies and write captionBeats specifically to sound melodic when read aloud (short sentences, natural commas/দাঁড়ি, spell units like 'কিলোমিটার', 'সেকেন্ড').`
        : `Write clear, warm, spoken-friendly English sentences with natural pauses.`,
      `3-column anti-clutter whiteboard layout (600x440): LEFT margin labels (x:24..160, align:'right'), CENTER diagram (x:200..400, y:74..342), RIGHT margin labels (x:440..576, align:'left'). Max 2 labels per step, spaced >=44px vertically. Horizontal orbits (r > ry).`,
      `Include 5 sequential teacher steps with captionBeats, keyConcept, detailText, exampleText, teacherTip, formula, strokes, and realistic scene3d using earth | sun | satellite | rocket | station | orbit_ring | leaf | atom with backdrop #090D16 for space/physics.`,
    ].join(' ');

    const res = await callGeminiWithPoolAndCascade(apiKeys, {
      input: `Teach and draw a clean step-by-step whiteboard & 3D lesson answering:\n"${cleanPrompt}"${contextText}`,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'high' },
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: LIVE_SKETCH_SCHEMA },
    });

    if (!res.ok) {
      const sketchSystemPrompt = buildLiveSketchSystemPrompt(language);
      const sketchUserPrompt = `Teach and draw a genuinely accurate, clean 5-step 2D whiteboard + 3D visual lesson answering this exact question:\n"${cleanPrompt}"${contextText}`;

      // Tier 2: Optional Groq free-tier (~14,400 free req/day on Llama 3.3 70B)
      const groqKeys = [env.GROQ_API_KEYS || '', env.GROQ_API_KEY || '']
        .join(',')
        .split(/[\s,;]+/)
        .map((k) => k.trim())
        .filter((k) => k.length >= 16);
      for (const gKey of groqKeys) {
        const out = await callOpenAiCompatJson({
          url: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: gKey,
          model: 'llama-3.3-70b-versatile',
          systemPrompt: sketchSystemPrompt,
          userPrompt: sketchUserPrompt,
          timeoutMs: 26000,
        });
        if (out) {
          const p = extractJsonObject(out);
          if (isValidLiveSketchPayload(p) && p) {
            if (!hasContext) await writeSharedCache(context, 'sketch', cacheKey, p, sketchCache, 80);
            return jsonResponse({ ...p, provider: 'groq' });
          }
        }
      }

      // Tier 2b: Optional OpenRouter free-tier models
      if (env.OPENROUTER_API_KEY && env.OPENROUTER_API_KEY.trim().length >= 16) {
        const orModels = [
          'meta-llama/llama-3.3-70b-instruct:free',
          'google/gemma-3-27b-it:free',
          'deepseek/deepseek-chat-v3-0324:free',
        ];
        for (const model of orModels) {
          const out = await callOpenAiCompatJson({
            url: 'https://openrouter.ai/api/v1/chat/completions',
            apiKey: env.OPENROUTER_API_KEY.trim(),
            model,
            systemPrompt: sketchSystemPrompt,
            userPrompt: sketchUserPrompt,
            timeoutMs: 26000,
            extraHeaders: { 'X-Title': 'RESTART AI' },
          });
          if (out) {
            const p = extractJsonObject(out);
            if (isValidLiveSketchPayload(p) && p) {
              if (!hasContext) await writeSharedCache(context, 'sketch', cacheKey, p, sketchCache, 80);
              return jsonResponse({ ...p, provider: 'openrouter' });
            }
          }
        }
      }

      // Tier 2c: Built-in ZERO-KEY real AI gateway (100% free, no signup, no key required!)
      const freeAi = await tryZeroKeyFreeAi(
        sketchSystemPrompt,
        `Teach and draw a genuinely accurate, clean 4-step 2D whiteboard + 3D visual lesson answering this exact question:\n"${cleanPrompt}"${contextText}`,
        44000
      );
      if (freeAi) {
        const p = extractJsonObject(freeAi.text);
        if (isValidLiveSketchPayload(p) && p) {
          if (!hasContext) await writeSharedCache(context, 'sketch', cacheKey, p, sketchCache, 80);
          return jsonResponse({ ...p, provider: freeAi.provider });
        }
      }

      // Tier 3: Built-in Cloudflare Workers AI (auto-bound via wrangler.jsonc, 10k free neurons/day)
      if (env.AI && (res.status === 429 || apiKeys.length === 0)) {
        try {
          const cfRes = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
            messages: [
              { role: 'system', content: sketchSystemPrompt },
              { role: 'user', content: sketchUserPrompt },
            ],
            max_tokens: 3200,
            temperature: 0.35,
          });
          if (cfRes?.response) {
            const p = extractJsonObject(cfRes.response);
            if (isValidLiveSketchPayload(p) && p) {
              if (!hasContext) await writeSharedCache(context, 'sketch', cacheKey, p, sketchCache, 80);
              return jsonResponse({ ...p, provider: 'cloudflare-workers-ai' });
            }
          }
        } catch {
          // Fall through to live Wikipedia/DuckDuckGo safety net
        }
      }

      // Tier 4: Final safety net — live Wikipedia/DuckDuckGo verified knowledge
      const wiki = await fetchLiveKnowledgeForPrompt(cleanPrompt, language);
      if (wiki) {
        const kbLesson = buildKnowledgeSketchLesson({
          question: cleanPrompt,
          language,
          title: wiki.title,
          summaryText: wiki.summaryText,
          extractText: wiki.extractText,
          sourceUrl: wiki.sourceUrl,
        });
        if (!hasContext) {
          await writeSharedCache(
            context,
            'sketch',
            cacheKey,
            kbLesson as unknown as Record<string, unknown>,
            sketchCache,
            80
          );
        }
        return jsonResponse(kbLesson);
      }

      return jsonResponse({
        provider: 'no_match',
        error:
          language === 'bn'
            ? 'এই মুহূর্তে AI সার্ভিসটি সাময়িকভাবে ব্যস্ত আছে। কয়েক সেকেন্ড পর আবার চেষ্টা করো!'
            : 'The AI service is temporarily busy right now. Please try again in a few seconds.',
      });
    }
    const rawText = extractInteractionText(res.data);
    if (!rawText) return jsonResponse({ error: 'Empty whiteboard sketch returned.' }, 502);
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!hasContext) await writeSharedCache(context, 'sketch', cacheKey, parsed, sketchCache, 80);
    return jsonResponse({ ...parsed, provider: 'gemini' });
  }

  if (subPath === 'tts-speech') {
    const cleanText = typeof body.text === 'string' ? body.text.trim().slice(0, 600) : '';
    if (!cleanText) return jsonResponse({ error: 'Text is required.' }, 400);
    const langKey: 'bn' | 'en' = body.language === 'bn' ? 'bn' : 'en';
    const langCode = langKey === 'bn' ? 'bn-BD' : 'en-US';
    const validVoices = new Set(['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir']);
    const voice = typeof body.voice === 'string' && validVoices.has(body.voice) ? body.voice : 'Zephyr';
    const quality: 'lite' | 'studio' = body.quality === 'lite' ? 'lite' : 'studio';
    const spokenText = cleanText
      .replace(/[`*_~#]+/g, '')
      .replace(/\s*[→⇒➜]+\s*/g, langKey === 'bn' ? ', তারপর ' : ', then ')
      .replace(/\s*[—–]\s*/g, ', ')
      .replace(/কিমি(?=\s|$|[।,])/g, 'কিলোমিটার')
      .replace(/(\d+)\s*°\s*C/gi, langKey === 'bn' ? '$1 ডিগ্রি সেলসিয়াস' : '$1 degrees Celsius')
      .replace(/\s+/g, ' ')
      .trim();
    const cacheKey = `${langCode}:${voice}:${quality}:${spokenText}`;

    const cached = ttsCache.get(cacheKey);
    if (cached) {
      return jsonResponse({
        ...cached,
        voice,
        geminiQuotaLimited: Date.now() < ttsBlockedUntil,
        cached: true,
      });
    }

    const styleMap: Record<string, { bn: string; en: string }> = {
      Zephyr: {
        bn: 'Warm, expressive, gentle Bangladeshi teacher speaking crisp standard Bengali with natural pauses and clear pronunciation',
        en: 'Warm, expressive, gentle educator speaking crisp, engaging English',
      },
      Puck: {
        bn: 'Friendly, enthusiastic young Bangladeshi mentor speaking natural conversational Bengali with lively rhythm',
        en: 'Friendly, enthusiastic young mentor speaking upbeat, natural English',
      },
      Charon: {
        bn: 'Calm, resonant, reassuring Bangladeshi professor speaking measured standard Bengali with thoughtful pauses',
        en: 'Calm, resonant professor speaking measured, clear English',
      },
      Kore: {
        bn: 'Serene, articulate Bangladeshi female teacher speaking refined standard Bengali clearly and calmly',
        en: 'Serene, articulate teacher speaking refined, clear English',
      },
      Fenrir: {
        bn: 'Confident, articulate Bangladeshi science communicator speaking energetic standard Bengali clearly',
        en: 'Confident, articulate science communicator speaking clear, energetic English',
      },
    };

    if (apiKeys.length > 0 && Date.now() >= ttsBlockedUntil) {
      const stylePrompt = langKey === 'bn' ? styleMap[voice].bn : styleMap[voice].en;
      const models = quality === 'studio' ? ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] : ['gemini-3.8-flash-lite-tts'];
      outer: for (const model of models) {
        for (const k of apiKeys) {
          const gemRes = await callGeminiInteraction(
            k,
            {
              model,
              input: [{ type: 'text', text: spokenText, annotations: [{ type: 'speech_metadata', style: stylePrompt }] }],
              response_format: { type: 'audio' },
              generation_config: { speech_config: [{ language: langCode, voice }] },
              store: false,
            },
            8500
          );
          if (gemRes.ok) {
            const audio = extractInteractionAudio(gemRes.data);
            if (audio) {
              ttsBlockedUntil = 0;
              const item = { audioBase64: audio.data, mimeType: audio.mimeType, provider: 'gemini' as const };
              lruSet(ttsCache, cacheKey, item, 160);
              return jsonResponse({ ...item, voice, geminiQuotaLimited: false });
            }
          } else if (/per day|daily|limit:\s*10/i.test(gemRes.error || '')) {
            ttsBlockedUntil = Date.now() + 45 * 60 * 1000;
            continue;
          } else if (gemRes.status === 429) {
            ttsBlockedUntil = Date.now() + 10 * 60 * 1000;
            continue;
          } else {
            break outer;
          }
        }
      }
    }

    const fallback = await fetchStandardTtsMp3(spokenText, langKey);
    if (fallback) {
      lruSet(ttsCache, cacheKey, fallback, 160);
      return jsonResponse({ ...fallback, voice, geminiQuotaLimited: Date.now() < ttsBlockedUntil });
    }

    return jsonResponse({
      audioBase64: null,
      mimeType: null,
      provider: 'none',
      voice,
      geminiQuotaLimited: Date.now() < ttsBlockedUntil,
    });
  }

  return jsonResponse({ error: 'Unknown API endpoint' }, 404);
}

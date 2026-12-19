import type { LiveSketchLesson } from '../types/liveSketch';
import type { Language } from '../types/studio';

export const LOCAL_LESSON_CACHE_KEY = 'restart-ai:lesson-cache-v4';
const MAX_LOCAL_CACHE_ITEMS = 60;

const STOP_WORDS = new Set([
  // Bengali & Banglish question fillers
  'কীভাবে', 'কিভাবে', 'কী', 'কি', 'কেন', 'কোন', 'কেমন', 'হয়', 'হয়', 'করে', 'চলে',
  'উড়ে', 'উড়ে', 'কাজ', 'তৈরি', 'সম্পর্কে', 'ব্যাখ্যা', 'বোঝাও', 'বলো', 'আমাকে', 'করো',
  'একটু', 'সহজে', 'সহজভাবে', 'এর', 'ও', 'এবং', 'বা', 'না', 'কথায়', 'কথায়', 'দাও',
  'amake', 'ami', 'bujhao', 'bujha', 'bojhao', 'bol', 'bolo', 'kivabe', 'ki', 'keno',
  'hoy', 'chole', 'kore', 'ektu', 'sohoje', 'somporke', 'shikhaw', 'shekhao', 'dao',
  // English question fillers
  'how', 'does', 'do', 'what', 'is', 'are', 'why', 'the', 'a', 'an', 'of', 'to',
  'in', 'on', 'for', 'work', 'works', 'make', 'made', 'form', 'forms', 'explain',
  'me', 'tell', 'about', 'simply',
]);

const BUILTIN_TOPIC_ALIASES: { re: RegExp; lessonId: string }[] = [
  { re: /trigonometr|trigenometr|trikonomit|ত্রিকোণমিতি/i, lessonId: 'trigonometry-bn' },
  { re: /biddut|electricity|electric/i, lessonId: 'electricity-bn' },
  { re: /newton|নিউটন/i, lessonId: 'newton-laws-bn' },
];

/**
 * Normalizes Bengali or English student prompts so minor differences in spacing,
 * casing, or trailing punctuation (? ! । .) share the exact same cache key.
 */
export function normalizeTopicKey(prompt: string, language: Language): string {
  const cleaned = prompt
    .trim()
    .toLowerCase()
    .replace(/[?!।.,;:"'“”‘’()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${language}:${cleaned}`;
}

/**
 * Generates an ASCII-safe Firestore document ID (matches ^[a-zA-Z0-9_\-]+$)
 * from any Bengali or English topic prompt using dual FNV-1a 32-bit hashes.
 */
export function toCacheSlug(prompt: string, language: Language): string {
  const key = normalizeTopicKey(prompt, language);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < key.length; i++) {
    const ch = key.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(36).padStart(7, '0');
  const part2 = (h2 >>> 0).toString(36).padStart(7, '0');
  return `${language}-${part1}-${part2}`;
}

function extractTopicTokens(text: string): string[] {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[?!।.,;:"'“”‘’()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ').filter((w) => w.length >= 2);
  const meaningful = words.filter((w) => !STOP_WORDS.has(w));
  return meaningful.length > 0 ? meaningful : words;
}

/**
 * Checks whether a student prompt matches any lesson already loaded locally
 * (exact normalized match first, then typo/Banglish alias, then high-confidence keyword overlap).
 */
export function findCachedLessonMatch(
  lessons: LiveSketchLesson[],
  prompt: string,
  language: Language
): LiveSketchLesson | null {
  const targetKey = normalizeTopicKey(prompt, language);
  if (!targetKey.split(':')[1]) return null;

  // 1. Exact normalized match
  for (const lesson of lessons) {
    if (normalizeTopicKey(lesson.question, lesson.language) === targetKey) {
      return lesson;
    }
    if (normalizeTopicKey(lesson.title, lesson.language) === targetKey) {
      return lesson;
    }
  }

  // 1b. Typo-tolerant Banglish/English alias match for handcrafted built-in lessons
  for (const alias of BUILTIN_TOPIC_ALIASES) {
    if (alias.re.test(prompt)) {
      const hit = lessons.find((l) => l.id === alias.lessonId);
      if (hit) return hit;
    }
  }

  // 2. Smart fuzzy keyword match (same language, strong containment score)
  const targetTokens = new Set(extractTopicTokens(prompt));
  if (targetTokens.size === 0) return null;

  let best: { lesson: LiveSketchLesson; score: number } | null = null;
  for (const lesson of lessons) {
    if (lesson.language !== language) continue;
    const candidateTokens = new Set([
      ...extractTopicTokens(lesson.question),
      ...extractTopicTokens(lesson.title),
    ]);
    if (candidateTokens.size === 0) continue;

    let overlap = 0;
    for (const token of targetTokens) {
      if (candidateTokens.has(token)) {
        overlap++;
        continue;
      }
      // Bengali suffix tolerance (e.g. "সালোকসংশ্লেষণ" vs "সালোকসংশ্লেষণের")
      if (token.length >= 4) {
        for (const c of candidateTokens) {
          if (c.length >= 4 && (c.startsWith(token) || token.startsWith(c))) {
            overlap += 0.9;
            break;
          }
        }
      }
    }

    const minSize = Math.min(targetTokens.size, candidateTokens.size);
    const containment = overlap / Math.max(1, minSize);
    const union = new Set([...targetTokens, ...candidateTokens]).size;
    const jaccard = overlap / Math.max(1, union);
    const score = containment * 0.72 + jaccard * 0.28;

    // Require high confidence so unrelated topics never collide
    if (overlap >= 1 && containment >= 0.75 && score >= 0.62) {
      if (!best || score > best.score) {
        best = { lesson, score };
      }
    }
  }

  return best?.lesson ?? null;
}

export function loadLocalLessonCache(): LiveSketchLesson[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_LESSON_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is LiveSketchLesson => Boolean(item && typeof item === 'object' && Array.isArray(item.steps)))
      .slice(0, MAX_LOCAL_CACHE_ITEMS);
  } catch {
    return [];
  }
}

export function saveLessonToLocalCache(
  existing: LiveSketchLesson[],
  lesson: LiveSketchLesson
): LiveSketchLesson[] {
  const key = normalizeTopicKey(lesson.question, lesson.language);
  const next = [
    lesson,
    ...existing.filter((item) => normalizeTopicKey(item.question, item.language) !== key),
  ].slice(0, MAX_LOCAL_CACHE_ITEMS);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_LESSON_CACHE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
  return next;
}

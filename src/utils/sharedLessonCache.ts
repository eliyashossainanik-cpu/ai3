import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { LiveSketchLesson } from '../types/liveSketch';
import type { Language } from '../types/studio';
import { sanitizeLiveSketchLesson } from './liveSketchLogic';
import { toCacheSlug } from './topicCache';

const MAX_SHARED_PAYLOAD_BYTES = 175_000;

export async function lookupSharedPublicLesson(
  prompt: string,
  language: Language
): Promise<LiveSketchLesson | null> {
  try {
    const slug = toCacheSlug(prompt, language);
    const snap = await getDoc(doc(db, 'public_lessons', slug));
    if (!snap.exists()) return null;
    const rawJson = snap.data().payloadJson;
    if (typeof rawJson !== 'string') return null;
    const parsed = JSON.parse(rawJson);
    return sanitizeLiveSketchLesson(parsed, prompt, language);
  } catch {
    return null;
  }
}

export async function fetchRecentPublicLessons(maxCount = 24): Promise<LiveSketchLesson[]> {
  try {
    const q = query(
      collection(db, 'public_lessons'),
      orderBy('createdAt', 'desc'),
      limit(Math.min(40, Math.max(1, maxCount)))
    );
    const snap = await getDocs(q);
    const out: LiveSketchLesson[] = [];
    for (const d of snap.docs) {
      try {
        const data = d.data();
        if (typeof data.payloadJson !== 'string') continue;
        const parsed = JSON.parse(data.payloadJson);
        const lang: Language = data.language === 'en' ? 'en' : 'bn';
        const question = typeof data.question === 'string' ? data.question : String(data.title || '');
        out.push(sanitizeLiveSketchLesson(parsed, question, lang));
      } catch {
        // Skip malformed rows silently
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function publishSharedPublicLesson(
  lesson: LiveSketchLesson,
  uid: string
): Promise<void> {
  try {
    const slug = toCacheSlug(lesson.question, lesson.language);
    const payloadJson = JSON.stringify(lesson);
    if (payloadJson.length < 20 || payloadJson.length > MAX_SHARED_PAYLOAD_BYTES) return;
    await setDoc(doc(db, 'public_lessons', slug), {
      slug,
      question: lesson.question.slice(0, 200),
      title: lesson.title.slice(0, 160),
      subjectTag: (lesson.subjectTag || 'General').slice(0, 80),
      language: lesson.language,
      summary: (lesson.summary || '').slice(0, 600),
      payloadJson,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Already exists (immutable) or offline — ignore silently
  }
}

import type { Language } from '../types/studio';

export type VoiceId = 'Zephyr' | 'Puck' | 'Charon' | 'Kore' | 'Fenrir';
export type VoiceQuality = 'lite' | 'studio';
export type VoiceGender = 'female' | 'male';

export interface VoiceAcousticProfile {
  /** Playback rate multiplier applied to standard fallback MP3 */
  fallbackRate: number;
  /** Pitch shift in semitones applied via Web Audio OLA shifter (0 = untouched) */
  pitchSemitones: number;
  /** Low-shelf warmth / chest resonance gain in dB (at 220 Hz) */
  lowShelfDb: number;
  /** Peaking vocal clarity / formant presence gain in dB */
  midPeakDb: number;
  midPeakHz: number;
  /** High-shelf air / brightness gain in dB (at 4800 Hz) */
  highShelfDb: number;
}

export interface VoicePersona {
  id: VoiceId;
  gender: VoiceGender;
  shortNameBn: string;
  nameBn: string;
  nameEn: string;
  toneBn: string;
  toneEn: string;
  styleBn: string;
  styleEn: string;
  pitchHint: number;
  rateHint: number;
  acoustic: VoiceAcousticProfile;
}

export const VOICE_STORAGE_KEY = 'restart-ai:voice-persona-v1';
export const VOICE_QUALITY_STORAGE_KEY = 'restart-ai:voice-quality-v1';
export const DEFAULT_VOICE_ID: VoiceId = 'Zephyr';
export const DEFAULT_VOICE_QUALITY: VoiceQuality = 'studio';

export const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: 'Zephyr',
    gender: 'female',
    shortNameBn: 'সুমনা',
    nameBn: 'সুমনা (মৃদু ও প্রাঞ্জল)',
    nameEn: 'Zephyr (Warm & Clear)',
    toneBn: 'সবচেয়ে স্বাভাবিক ও প্রাণবন্ত ক্লাসরুম কণ্ঠ',
    toneEn: 'Most natural, bright Bangladeshi classroom voice',
    styleBn:
      'Warm, expressive, gentle Bangladeshi teacher speaking crisp standard Bengali (প্রমিত বাংলা) with natural pauses, melodic storytelling tone, and clear pronunciation of science terms',
    styleEn:
      'Warm, expressive, gentle educator speaking crisp, engaging English with natural conversational pauses',
    pitchHint: 1.08,
    rateHint: 0.99,
    acoustic: {
      fallbackRate: 1.0,
      pitchSemitones: 1.0,
      lowShelfDb: -1.5,
      midPeakDb: 2.0,
      midPeakHz: 2100,
      highShelfDb: 4.0,
    },
  },
  {
    id: 'Puck',
    gender: 'male',
    shortNameBn: 'রাফি',
    nameBn: 'রাফি (বন্ধুসুলভ ও উৎসাহী)',
    nameEn: 'Puck (Friendly & Lively)',
    toneBn: 'বড় ভাইয়ের মতো সহজ ও আনন্দময় ব্যাখ্যা',
    toneEn: 'Upbeat, approachable tutor with lively curiosity',
    styleBn:
      'Friendly, enthusiastic young Bangladeshi mentor speaking natural conversational Bengali like an inspiring big brother, smiling warmly with lively rhythm and crisp articulation',
    styleEn:
      'Friendly, enthusiastic young mentor speaking natural, upbeat English with engaging storytelling cadence',
    pitchHint: 0.95,
    rateHint: 1.07,
    acoustic: {
      fallbackRate: 1.07,
      pitchSemitones: -2.4,
      lowShelfDb: 5.0,
      midPeakDb: 2.2,
      midPeakHz: 1500,
      highShelfDb: 1.5,
    },
  },
  {
    id: 'Charon',
    gender: 'male',
    shortNameBn: 'তানভীর',
    nameBn: 'তানভীর স্যার (গম্ভীর ও স্পষ্ট)',
    nameEn: 'Charon (Calm & Deep)',
    toneBn: 'শান্ত, ধীরস্থির ও বিশ্বাসযোগ্য শিক্ষকের কণ্ঠ',
    toneEn: 'Deep, calm, authoritative professor voice',
    styleBn:
      'Calm, resonant, reassuring Bangladeshi professor speaking measured standard Bengali with deliberate pauses before key concepts and crystal-clear pronunciation',
    styleEn:
      'Calm, resonant, reassuring professor speaking measured, clear English with thoughtful pauses',
    pitchHint: 0.78,
    rateHint: 0.92,
    acoustic: {
      fallbackRate: 0.93,
      pitchSemitones: -4.4,
      lowShelfDb: 9.0,
      midPeakDb: -1.0,
      midPeakHz: 1100,
      highShelfDb: -3.0,
    },
  },
  {
    id: 'Kore',
    gender: 'female',
    shortNameBn: 'নাফিসা',
    nameBn: 'নাফিসা আপু (পরিষ্কার ও স্নিগ্ধ)',
    nameEn: 'Kore (Crisp & Calm)',
    toneBn: 'গোছানো ও স্পষ্ট উচ্চারণের ব্যাখ্যা',
    toneEn: 'Structured, crisp, serene explanation voice',
    styleBn:
      'Serene, articulate Bangladeshi female teacher speaking refined standard Bengali clearly and calmly, pausing smoothly at commas and দাঁড়ি',
    styleEn:
      'Serene, articulate teacher speaking refined, clear English at a calm study pace',
    pitchHint: 0.97,
    rateHint: 0.94,
    acoustic: {
      fallbackRate: 0.94,
      pitchSemitones: -0.7,
      lowShelfDb: 1.5,
      midPeakDb: 3.5,
      midPeakHz: 2500,
      highShelfDb: 1.0,
    },
  },
  {
    id: 'Fenrir',
    gender: 'male',
    shortNameBn: 'আরমান',
    nameBn: 'আরমান (স্পষ্ট ও জোরালো)',
    nameEn: 'Fenrir (Bold & Clear)',
    toneBn: 'পদার্থবিজ্ঞান ও গণিতের জন্য আত্মবিশ্বাসী কণ্ঠ',
    toneEn: 'Confident, energetic explainer for STEM topics',
    styleBn:
      'Confident, articulate Bangladeshi science communicator speaking energetic standard Bengali with strong emphasis on key formulas and cause-and-effect steps',
    styleEn:
      'Confident, articulate science communicator speaking energetic English with clear emphasis',
    pitchHint: 0.85,
    rateHint: 1.01,
    acoustic: {
      fallbackRate: 1.01,
      pitchSemitones: -3.3,
      lowShelfDb: 7.0,
      midPeakDb: 3.0,
      midPeakHz: 1650,
      highShelfDb: 1.0,
    },
  },
];

const VALID_VOICE_IDS = new Set<string>(VOICE_PERSONAS.map((v) => v.id));

export function resolveVoiceId(value: unknown): VoiceId {
  if (typeof value === 'string' && VALID_VOICE_IDS.has(value)) {
    return value as VoiceId;
  }
  return DEFAULT_VOICE_ID;
}

export function resolveVoiceQuality(value: unknown): VoiceQuality {
  return value === 'lite' ? 'lite' : 'studio';
}

export function getVoicePersona(id: unknown): VoicePersona {
  const safeId = resolveVoiceId(id);
  return VOICE_PERSONAS.find((v) => v.id === safeId) ?? VOICE_PERSONAS[0];
}

export function getVoiceShortLabel(id: unknown, language: Language): string {
  const persona = getVoicePersona(id);
  return language === 'bn' ? persona.shortNameBn : persona.id;
}

export function loadSavedVoiceId(): VoiceId {
  if (typeof window === 'undefined') return DEFAULT_VOICE_ID;
  try {
    return resolveVoiceId(window.localStorage.getItem(VOICE_STORAGE_KEY));
  } catch {
    return DEFAULT_VOICE_ID;
  }
}

export function saveVoiceId(id: VoiceId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_STORAGE_KEY, id);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedVoiceQuality(): VoiceQuality {
  if (typeof window === 'undefined') return DEFAULT_VOICE_QUALITY;
  try {
    return resolveVoiceQuality(window.localStorage.getItem(VOICE_QUALITY_STORAGE_KEY));
  } catch {
    return DEFAULT_VOICE_QUALITY;
  }
}

export function saveVoiceQuality(quality: VoiceQuality): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_QUALITY_STORAGE_KEY, quality);
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Cleans and humanizes Bengali/English narration text so TTS voices pronounce
 * units, symbols, and pauses naturally instead of spelling out punctuation.
 */
export function formatTextForNaturalSpeech(raw: string, language: Language): string {
  if (!raw) return '';
  let text = raw
    .replace(/[`*_~#]+/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s*[→⇒➜]+\s*/g, language === 'bn' ? ', তারপর ' : ', then ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/[()[\]{}]/g, ' ');

  if (language === 'bn') {
    text = text
      .replace(/(\d+)\s*°\s*C/gi, '$1 ডিগ্রি সেলসিয়াস')
      .replace(/(\d+)\s*km\/h/gi, '$1 কিলোমিটার প্রতি ঘণ্টা')
      .replace(/(\d+)\s*m\/s/gi, '$1 মিটার প্রতি সেকেন্ড')
      .replace(/কি\.?\s*মি\.?(?=\s|$|[।,])/g, 'কিলোমিটার')
      .replace(/কিমি(?=\s|$|[।,])/g, 'কিলোমিটার')
      .replace(/মি\.\/সে\./g, 'মিটার প্রতি সেকেন্ড')
      .replace(/সে\.(?=\s|$|[।,])/g, 'সেকেন্ড')
      .replace(/উদা\.|যেমন:/g, 'যেমন, ')
      .replace(/([a-zA-Z])\s*=\s*/g, '$1 সমান ');
  } else {
    text = text
      .replace(/(\d+)\s*°\s*C/gi, '$1 degrees Celsius')
      .replace(/(\d+)\s*km\/h/gi, '$1 kilometers per hour')
      .replace(/(\d+)\s*m\/s/gi, '$1 meters per second');
  }

  return text
    .replace(/\s*:\s*/g, ', ')
    .replace(/,{2,}/g, ',')
    .replace(/\s+([।.!?,;])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

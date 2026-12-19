import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  LogIn,
  Play,
  Shield,
  Sparkles,
  Trash2,
  Volume2,
  Check,
  Loader2,
  Info,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { PWAInstallButton } from './PWAInstallButton';
import {
  formatTextForNaturalSpeech,
  getVoicePersona,
  loadSavedVoiceId,
  loadSavedVoiceQuality,
  saveVoiceId,
  saveVoiceQuality,
  VOICE_PERSONAS,
  type VoiceId,
  type VoiceQuality,
} from '../utils/voicePersonas';
import { playPersonaAudio, type ShapedPlaybackHandle } from '../utils/voiceAudioShaper';

interface CloudLessonRow {
  id: string;
  title: string;
  subjectTag: string;
  language: 'bn' | 'en';
  summary: string;
  stepCount: number;
  bookmarked: boolean;
}

interface StudentDashboardProps {
  language: 'bn' | 'en';
  onOpenTopic: (topic: string) => void;
  cachedCount: number;
}

export function StudentDashboard({ language, onOpenTopic, cachedCount }: StudentDashboardProps) {
  const {
    user,
    profile,
    isAdmin,
    signingIn,
    signInWithGoogle,
    effectiveDailyUsed,
    effectiveDailyLimit,
    remainingToday,
  } = useAuth();

  const [savedLessons, setSavedLessons] = useState<CloudLessonRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [voiceId, setVoiceId] = useState<VoiceId>(() => loadSavedVoiceId());
  const [voiceQuality, setVoiceQuality] = useState<VoiceQuality>(() => loadSavedVoiceQuality());
  const [testingVoice, setTestingVoice] = useState(false);
  const [voicePreviewNote, setVoicePreviewNote] = useState<string | null>(null);
  const [healthState, setHealthState] = useState<{
    hasApiKey: boolean;
    hasKnowledgeFallback: boolean;
    aiQuotaLimited: boolean;
    ttsQuotaLimited: boolean;
    dailyLimit: number;
  } | null>(null);
  const previewHandleRef = useRef<ShapedPlaybackHandle | null>(null);
  const cachedStdSampleRef = useRef<{ base64: string; mimeType: string; lang: 'bn' | 'en' } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setHealthState({
          hasApiKey: Boolean(data.hasApiKey),
          hasKnowledgeFallback: Boolean(data.hasKnowledgeFallback),
          aiQuotaLimited: Boolean(data.aiQuotaLimited),
          ttsQuotaLimited: Boolean(data.ttsQuotaLimited),
          dailyLimit: Number(data.dailyLimit) || 100,
        });
      })
      .catch(() => {
        // Ignore transient health lookup errors
      });
    return () => {
      active = false;
      previewHandleRef.current?.stop();
    };
  }, []);

  const stopPreview = () => {
    if (previewHandleRef.current) {
      previewHandleRef.current.stop();
      previewHandleRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const handleTestVoice = async (targetVoice: VoiceId = voiceId, targetQuality: VoiceQuality = voiceQuality) => {
    const persona = getVoicePersona(targetVoice);
    const sample =
      language === 'bn'
        ? 'হ্যালো! আজ আমরা খুব সহজভাবে দেখবো পৃথিবীর চারপাশে স্যাটেলাইট কীভাবে ঘোরে।'
        : 'Hello! Today we will see how satellites stay in smooth orbit around Earth.';
    stopPreview();
    setTestingVoice(true);
    setVoicePreviewNote(null);
    try {
      let audioBase64: string | null = null;
      let mimeType = 'audio/mpeg';
      let provider: 'gemini' | 'standard' = 'standard';
      let quotaLimited = Boolean(healthState?.ttsQuotaLimited);

      if (quotaLimited && cachedStdSampleRef.current?.lang === language) {
        audioBase64 = cachedStdSampleRef.current.base64;
        mimeType = cachedStdSampleRef.current.mimeType;
        provider = 'standard';
      } else {
        const res = await fetch('/api/tts-speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: formatTextForNaturalSpeech(sample, language),
            language,
            voice: targetVoice,
            quality: targetQuality,
          }),
        });
        const data = (await res.json()) as {
          audioBase64?: string | null;
          mimeType?: string | null;
          provider?: 'gemini' | 'standard' | 'none';
          geminiQuotaLimited?: boolean;
        };
        audioBase64 = data.audioBase64 || null;
        mimeType = data.mimeType || 'audio/mpeg';
        provider = data.provider === 'gemini' ? 'gemini' : 'standard';
        quotaLimited = Boolean(data.geminiQuotaLimited);
        if (audioBase64 && provider === 'standard') {
          cachedStdSampleRef.current = { base64: audioBase64, mimeType, lang: language };
        }
      }

      if (audioBase64) {
        const handle = await playPersonaAudio({
          base64: audioBase64,
          mimeType,
          voiceId: targetVoice,
          provider,
          playbackRate: 1,
          onEnded: () => {
            if (previewHandleRef.current === handle) previewHandleRef.current = null;
          },
        });
        previewHandleRef.current = handle;
        setVoicePreviewNote(
          provider === 'gemini'
            ? language === 'bn'
              ? `${persona.nameBn} — স্টুডিও AI কণ্ঠ বাজছে।`
              : `${persona.nameEn} — playing Studio AI voice.`
            : language === 'bn'
              ? `${persona.nameBn} — টিউন করা বাংলা কণ্ঠ বাজছে (স্টুডিও ফ্রি কোটা ব্যস্ত)।`
              : `${persona.nameEn} — playing persona-tuned voice (studio quota busy).`
        );
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(sample);
        u.lang = language === 'bn' ? 'bn-BD' : 'en-US';
        u.pitch = persona.pitchHint;
        u.rate = persona.rateHint;
        window.speechSynthesis.speak(u);
      }
      if (quotaLimited) {
        setHealthState((prev) => (prev ? { ...prev, ttsQuotaLimited: true } : prev));
      }
    } catch {
      setVoicePreviewNote(
        language === 'bn' ? 'এই মুহূর্তে অডিও চালানো যায়নি।' : 'Could not play preview right now.'
      );
    } finally {
      setTestingVoice(false);
    }
  };

  const handleChooseVoice = (next: VoiceId) => {
    setVoiceId(next);
    saveVoiceId(next);
    window.dispatchEvent(new Event('restart-ai:voice-change'));
    void handleTestVoice(next, voiceQuality);
  };

  const handleChooseQuality = (next: VoiceQuality) => {
    setVoiceQuality(next);
    saveVoiceQuality(next);
    window.dispatchEvent(new Event('restart-ai:voice-change'));
  };

  useEffect(() => {
    if (!user) {
      setSavedLessons([]);
      return;
    }
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const q = query(
          collection(db, 'saved_lessons'),
          where('ownerId', '==', user.uid),
          orderBy('updatedAt', 'desc'),
          limit(24)
        );
        const snap = await getDocs(q);
        if (!active) return;
        setSavedLessons(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              title: String(x.title || ''),
              subjectTag: String(x.subjectTag || 'General'),
              language: x.language === 'en' ? 'en' : 'bn',
              summary: String(x.summary || ''),
              stepCount: Number(x.stepCount || 5),
              bookmarked: Boolean(x.bookmarked),
            };
          })
        );
      } catch (err) {
        // Fallback without orderBy index if index isn't ready yet
        try {
          const fallbackQ = query(
            collection(db, 'saved_lessons'),
            where('ownerId', '==', user.uid),
            limit(24)
          );
          const snap = await getDocs(fallbackQ);
          if (!active) return;
          setSavedLessons(
            snap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                title: String(x.title || ''),
                subjectTag: String(x.subjectTag || 'General'),
                language: x.language === 'en' ? 'en' : 'bn',
                summary: String(x.summary || ''),
                stepCount: Number(x.stepCount || 5),
                bookmarked: Boolean(x.bookmarked),
              };
            })
          );
        } catch (fallbackErr) {
          handleFirestoreError(fallbackErr, OperationType.LIST, 'saved_lessons');
        }
        console.warn('Index fallback used for saved_lessons:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const toggleBookmark = async (row: CloudLessonRow) => {
    try {
      await updateDoc(doc(db, 'saved_lessons', row.id), {
        bookmarked: !row.bookmarked,
        updatedAt: serverTimestamp(),
      });
      setSavedLessons((prev) =>
        prev.map((item) => (item.id === row.id ? { ...item, bookmarked: !row.bookmarked } : item))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `saved_lessons/${row.id}`);
    }
  };

  const removeLesson = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'saved_lessons', id));
      setSavedLessons((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `saved_lessons/${id}`);
    }
  };

  const usagePercent = Math.min(100, Math.round((effectiveDailyUsed / Math.max(1, effectiveDailyLimit)) * 100));

  const recommended =
    language === 'bn'
      ? [
          { title: 'স্যাটেলাইট কীভাবে চলে?', tag: 'পদার্থবিজ্ঞান' },
          { title: 'রকেট কীভাবে উড়ে?', tag: 'গতিসূত্র' },
          { title: 'বৃষ্টি কীভাবে হয়?', tag: 'পানিচক্র' },
          { title: 'বিদ্যুৎ কীভাবে তৈরি হয়?', tag: 'তড়িৎ বিজ্ঞান' },
          { title: 'হৃৎপিণ্ড কীভাবে কাজ করে?', tag: 'জীববিজ্ঞান' },
          { title: 'ওহমের সূত্র ও সার্কিট', tag: 'পদার্থবিজ্ঞান' },
        ]
      : [
          { title: 'How do satellites stay in orbit?', tag: 'Physics' },
          { title: 'How does photosynthesis work?', tag: 'Biology' },
          { title: 'How does a rocket launch?', tag: 'Mechanics' },
          { title: 'How is electricity generated?', tag: 'Energy' },
        ];

  return (
    <div className="space-y-5">
      {/* Hero Profile Banner */}
      <section className="restart-brackets rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-sm">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={profile?.displayName || 'Student'}
                className="h-14 w-14 shrink-0 rounded-xl border border-[#D8CEBB] object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#231F1B] font-mono text-xl font-bold text-[#FBF8F1]">
                {(profile?.displayName || 'S').charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-bold text-[#231F1B]">
                  {user
                    ? language === 'bn'
                      ? `স্বাগতম, ${profile?.displayName || 'শিক্ষার্থী'}`
                      : `Welcome back, ${profile?.displayName || 'Student'}`
                    : language === 'bn'
                      ? 'স্টুডেন্ট ড্যাশবোর্ড'
                      : 'Student Dashboard'}
                </h1>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#A6382C]/35 bg-[#A6382C]/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#A6382C]">
                    <Shield className="h-3 w-3" />
                    Admin
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-[#63594B]">
                {user
                  ? language === 'bn'
                    ? 'তোমার প্রতিদিনের পড়াশোনা, সংরক্ষিত লেসন ও ১০০+ দৈনিক কোটা এখানে ট্র্যাক করো।'
                    : 'Track your daily learning quota, saved lessons, and study progress across devices.'
                  : language === 'bn'
                    ? 'ক্লাউডে লেসন সেভ ও দৈনিক ১০০+ AI ক্লাস আনলক করতে Google অ্যাকাউন্টে সাইন ইন করো।'
                    : 'Sign in with Google to sync saved lessons and track your 100/day learning quota.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <PWAInstallButton language={language} variant="card" />
            {!user && (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="inline-flex items-center gap-2 rounded-lg bg-[#231F1B] px-4 py-2 text-sm font-semibold text-[#FBF8F1] hover:bg-[#3A332C] disabled:opacity-60"
              >
                <LogIn className="h-4 w-4 text-[#F5C77E]" />
                {language === 'bn' ? 'Google সাইন ইন' : 'Sign in with Google'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Metrics Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'আজকের ব্যবহার' : 'USED TODAY'}</span>
            <Flame className="h-4 w-4 text-[#A6382C]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#231F1B] tabular-nums">
            {effectiveDailyUsed} <span className="text-sm font-medium text-[#8E8372]">/ {effectiveDailyLimit}</span>
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#ECE5D5]">
            <div
              className="h-full rounded-full bg-[#A6382C] transition-all"
              style={{ width: `${Math.max(4, usagePercent)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'বাকি আছে আজ' : 'REMAINING'}</span>
            <CheckCircle2 className="h-4 w-4 text-[#2D6E4E]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#2D6E4E] tabular-nums">{remainingToday}</p>
          <p className="mt-1 text-xs text-[#7A6F5E]">
            {language === 'bn' ? 'ক্যাশ করা লেসনে কোটা কাটে না' : 'Cached lessons use 0 quota'}
          </p>
        </div>

        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'মোট সম্পন্ন লেসন' : 'TOTAL LESSONS'}</span>
            <BookOpen className="h-4 w-4 text-[#231F1B]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#231F1B] tabular-nums">
            {profile?.totalLessons ?? 0}
          </p>
          <p className="mt-1 text-xs text-[#7A6F5E]">
            {language === 'bn' ? 'ক্লাউডে সংরক্ষিত হিসাব' : 'Synced with your account'}
          </p>
        </div>

        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
            <span>{language === 'bn' ? 'অফলাইন ক্যাশ' : 'OFFLINE CACHE'}</span>
            <Clock className="h-4 w-4 text-[#B88625]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#231F1B] tabular-nums">{cachedCount}</p>
          <p className="mt-1 text-xs text-[#7A6F5E]">
            {language === 'bn' ? 'ইন্টারনেট ছাড়াও চালু হবে' : 'Ready for instant replay'}
          </p>
        </div>
      </section>

      {/* Voice Persona & AI Service Status (Zero API Key UI) */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#231F1B]">
                <Volume2 className="h-4 w-4 text-[#A6382C]" />
                {language === 'bn' ? 'শিক্ষকের বাংলা কণ্ঠ পছন্দ করুন' : 'Teacher Voice Preference'}
              </h2>
              <p className="mt-0.5 text-xs text-[#6F6556]">
                {language === 'bn'
                  ? 'সব ক্লাসরুম লেসনে তোমার পছন্দের কণ্ঠে শোনা যাবে।'
                  : 'Applied automatically across all classroom narration.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg bg-[#ECE5D5] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => handleChooseQuality('studio')}
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    voiceQuality === 'studio' ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#5A5043]'
                  }`}
                >
                  {language === 'bn' ? 'স্টুডিও' : 'Studio'}
                </button>
                <button
                  type="button"
                  onClick={() => handleChooseQuality('lite')}
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    voiceQuality === 'lite' ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#5A5043]'
                  }`}
                >
                  {language === 'bn' ? 'দ্রুত' : 'Fast'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => void handleTestVoice(voiceId, voiceQuality)}
                disabled={testingVoice}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#231F1B] px-3 text-xs font-semibold text-[#FBF8F1] hover:bg-[#3A332C] disabled:opacity-60"
              >
                {testingVoice ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 text-[#F5C77E]" />}
                <span>{language === 'bn' ? 'শুনুন' : 'Test'}</span>
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {VOICE_PERSONAS.map((persona, idx) => {
              const active = persona.id === voiceId;
              const isLastOdd = VOICE_PERSONAS.length % 2 === 1 && idx === VOICE_PERSONAS.length - 1;
              return (
                <button
                  key={persona.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleChooseVoice(persona.id)}
                  className={`flex items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    isLastOdd ? 'sm:col-span-2' : ''
                  } ${
                    active
                      ? 'border-[#A6382C]/50 bg-[#A6382C]/8'
                      : 'border-[#D8CEBB] bg-[#F6F1E5] hover:border-[#C6B9A0]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#231F1B]">
                      {language === 'bn' ? persona.nameBn : persona.nameEn}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6F6556]">
                      {language === 'bn' ? persona.toneBn : persona.toneEn}
                    </p>
                  </div>
                  {active && <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#A6382C]" />}
                </button>
              );
            })}
          </div>
          {voicePreviewNote && (
            <p className="mt-2.5 text-xs font-medium text-[#5A5043]">{voicePreviewNote}</p>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm lg:col-span-5">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#231F1B]">
              <Info className="h-4 w-4 text-[#A6382C]" />
              {language === 'bn' ? 'AI সেবা ও ক্রেডিট তথ্য' : 'AI Service & Quota Info'}
            </h2>
            <div className="mt-3 space-y-2.5 text-xs text-[#4E453B]">
              <div className="flex items-center justify-between rounded-lg border border-[#E4DAC7] bg-[#F6F1E5] px-3 py-2">
                <span>{language === 'bn' ? 'সার্ভার AI অবস্থা' : 'Server AI Status'}</span>
                <span
                  className={`font-semibold ${
                    healthState?.aiQuotaLimited && !healthState?.hasKnowledgeFallback ? 'text-[#A6382C]' : 'text-[#2D6E4E]'
                  }`}
                >
                  {healthState === null
                    ? language === 'bn'
                      ? 'যাচাই হচ্ছে...'
                      : 'Checking...'
                    : healthState.aiQuotaLimited
                      ? language === 'bn'
                        ? 'লাইভ নলেজ সক্রিয়'
                        : 'Live knowledge ready'
                      : !healthState.hasApiKey
                        ? language === 'bn'
                          ? 'নলেজ মোড চালু'
                          : 'Knowledge mode'
                        : language === 'bn'
                          ? 'সক্রিয়'
                          : 'Ready'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[#E4DAC7] bg-[#F6F1E5] px-3 py-2">
                <span>{language === 'bn' ? 'স্টুডিও বাংলা কণ্ঠ' : 'Studio Bengali Voice'}</span>
                <span
                  className={`font-semibold ${
                    healthState?.ttsQuotaLimited ? 'text-[#9B6D16]' : 'text-[#2D6E4E]'
                  }`}
                >
                  {healthState?.ttsQuotaLimited
                    ? language === 'bn'
                      ? 'ফলব্যাক চালু'
                      : 'Fallback active'
                    : language === 'bn'
                      ? 'প্রস্তুত'
                      : 'Ready'}
                </span>
              </div>
              <p className="leading-relaxed text-[#63594B]">
                {language === 'bn'
                  ? 'ক্যাশ করা ও জনপ্রিয় সব লেসন কোনো ক্রেডিট বা কোটা ছাড়াই আনলিমিটেড চলে। নতুন AI লেসন ও স্টুডিও বাংলা কণ্ঠের কোটা অ্যাপের সার্ভার (Settings > Secrets বা Cloudflare Pages) থেকে নিরাপদে পরিচালিত হয়—ব্রাউজারে কোনো ব্যক্তিগত API key দিতে হয় না।'
                  : 'All cached and sample lessons replay with zero quota cost. Live AI generation and Studio voices are managed securely on the host server (Settings > Secrets or Cloudflare Pages)—no personal key entry is needed in the browser.'}
              </p>
            </div>
          </div>
          <p className="mt-4 border-t border-[#E4DAC7] pt-3 text-[11px] text-[#7A6F5E]">
            {language === 'bn'
              ? 'ক্রেডিট শেষ দেখালে অ্যাপ ওনার বিলিং-যুক্ত কোটা চালু করলেই সব নতুন লেসন ও স্টুডিও কণ্ঠ সাথে সাথে সক্রিয় হবে।'
              : 'If quota is busy, upgrading the host project billing unlocks full studio voice & live lesson capacity instantly.'}
          </p>
        </div>
      </section>

      {/* Recommended Quick Topics */}
      <section className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#231F1B]">
            <Sparkles className="h-4 w-4 text-[#A6382C]" />
            {language === 'bn' ? 'জনপ্রিয় বিষয় শুরু করো' : 'Recommended Topics'}
          </h2>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {recommended.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => onOpenTopic(item.title)}
              className="group flex items-center justify-between rounded-xl border border-[#D8CEBB] bg-[#F6F1E5] px-4 py-3 text-left transition-all hover:border-[#A6382C]/55 hover:bg-[#FCF9F2]"
            >
              <div>
                <p className="text-sm font-semibold text-[#231F1B] group-hover:text-[#A6382C]">
                  {item.title}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#7A6F5E]">{item.tag}</p>
              </div>
              <Play className="h-4 w-4 shrink-0 text-[#8E8372] group-hover:text-[#A6382C]" />
            </button>
          ))}
        </div>
      </section>

      {/* Saved Cloud Lessons */}
      <section className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-6 shadow-sm">
        <h2 className="font-display text-base font-bold text-[#231F1B]">
          {language === 'bn' ? 'তোমার সংরক্ষিত লেসন' : 'Your Saved Lessons'}
        </h2>
        {!user ? (
          <p className="mt-2 text-sm text-[#7A6F5E]">
            {language === 'bn'
              ? 'সাইন ইন করলে তোমার সব লেসন এখানে সংরক্ষিত থাকবে।'
              : 'Sign in above to save and access your study history from any device.'}
          </p>
        ) : loading ? (
          <p className="mt-3 text-sm text-[#7A6F5E]">
            {language === 'bn' ? 'লোড হচ্ছে...' : 'Loading saved lessons...'}
          </p>
        ) : savedLessons.length === 0 ? (
          <p className="mt-2 text-sm text-[#7A6F5E]">
            {language === 'bn'
              ? 'এখনো কোনো লেসন সংরক্ষিত নেই। স্টুডিও থেকে যেকোনো প্রশ্ন তৈরি করলেই এখানে যুক্ত হবে।'
              : 'No saved lessons yet. Generate any topic from the Studio to see it here.'}
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {savedLessons.map((row) => (
              <div
                key={row.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#D8CEBB] bg-[#F6F1E5] p-4 hover:border-[#C6B9A0]"
              >
                <button
                  type="button"
                  onClick={() => onOpenTopic(row.title)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-sm font-semibold text-[#231F1B] hover:text-[#A6382C]">
                    {row.title}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#7A6F5E]">
                    {row.subjectTag} · {row.stepCount} {language === 'bn' ? 'ধাপ' : 'steps'}
                  </p>
                  {row.summary && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-[#63594B]">{row.summary}</p>
                  )}
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void toggleBookmark(row)}
                    className={`rounded-lg p-1.5 transition-colors ${
                      row.bookmarked
                        ? 'bg-[#F5EACF] text-[#9B6D16]'
                        : 'text-[#8E8372] hover:bg-[#ECE5D5] hover:text-[#231F1B]'
                    }`}
                    aria-label="Toggle bookmark"
                  >
                    <Bookmark className="h-4 w-4" fill={row.bookmarked ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeLesson(row.id)}
                    className="rounded-lg p-1.5 text-[#8E8372] hover:bg-[#A6382C]/10 hover:text-[#A6382C]"
                    aria-label="Delete saved lesson"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  Check,
  ChevronRight,
  Flame,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Mic,
  PenTool,
  Play,
  Shield,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { getLessonById, LESSONS } from './data/lessons';
import type {
  BoardCommand,
  CameraPreset,
  ChatMessage,
  CustomSavedNote,
  Language,
  ModelId,
  TutorResponsePayload,
  WorkspaceTab,
} from './types/studio';
import { parseVoiceCommand } from './utils/lessonLogic';
import { ThreeDStage } from './components/ThreeDStage';
import { WhiteboardCanvas } from './components/WhiteboardCanvas';
import { NotesQuizPanel } from './components/NotesQuizPanel';
import { TutorDrawer } from './components/TutorDrawer';
import { LiveSketchWindow } from './components/LiveSketchWindow';
import { StudentDashboard } from './components/StudentDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { SiteFooter } from './components/SiteFooter';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SAMPLE_LIVE_SKETCHES } from './data/sampleSketches';
import { EXTRA_BUILTIN_SKETCHES } from './data/extraSketches';
import type { LiveSketchLesson } from './types/liveSketch';
import { sanitizeLiveSketchLesson } from './utils/liveSketchLogic';
import {
  findCachedLessonMatch,
  loadLocalLessonCache,
  saveLessonToLocalCache,
} from './utils/topicCache';
import {
  fetchRecentPublicLessons,
  lookupSharedPublicLesson,
  publishSharedPublicLesson,
} from './utils/sharedLessonCache';

const NOTES_STORAGE_KEY = 'restart_ai_saved_notes_v1';
const LOGO_PATH = '/assets/aistudio/photo_2026-07-19_01-35-00_8d4fdb9b.jpg';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal?: boolean;
}
interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
  onend: (() => void) | null;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function RestartAppShell() {
  const {
    user,
    profile,
    isAdmin,
    signingIn,
    settings,
    effectiveDailyUsed,
    effectiveDailyLimit,
    signInWithGoogle,
    logout,
    consumeQuotaAndLog,
    saveLessonMeta,
    getIdToken,
  } = useAuth();

  const [language, setLanguage] = useState<Language>('bn');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('video');
  const [sketchLesson, setSketchLesson] = useState<LiveSketchLesson | null>(null);
  const [savedLessons, setSavedLessons] = useState<LiveSketchLesson[]>(() => loadLocalLessonCache());
  const [isGeneratingSketch, setIsGeneratingSketch] = useState(false);
  const [modelId, setModelId] = useState<ModelId>('solar_system');
  const [stepIndex, setStepIndex] = useState(0);
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('default');
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

  const [customBoardCommands, setCustomBoardCommands] = useState<BoardCommand[] | null>(null);
  const [boardTriggerSeed, setBoardTriggerSeed] = useState(0);

  const [savedNotes, setSavedNotes] = useState<CustomSavedNote[]>(() => {
    try {
      const raw = localStorage.getItem(NOTES_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as CustomSavedNote[];
    } catch {
      // ignore
    }
    return [];
  });

  const [aiNoteBullets, setAiNoteBullets] = useState<string[]>([]);
  const [aiFormulas, setAiFormulas] = useState<{ expression: string; meaning: string }[]>([]);
  const [aiFlashcards, setAiFlashcards] = useState<{ front: string; back: string }[]>([]);

  const [tutorOpen, setTutorOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [tutorError, setTutorError] = useState<string | null>(null);
  const [studyContext, setStudyContext] = useState('');
  const [speechEnabled, setSpeechEnabled] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState('');
  const [quickInput, setQuickInput] = useState('');
  const [inlineFeedback, setInlineFeedback] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningActiveRef = useRef(false);
  const voiceFinalRef = useRef('');
  const voiceDraftRef = useRef('');
  const voiceSupported = useMemo(() => Boolean(getSpeechConstructor()), []);
  const lesson = useMemo(() => getLessonById(modelId), [modelId]);
  const currentStep = lesson.steps[Math.min(stepIndex, lesson.steps.length - 1)];

  const [communityLessons, setCommunityLessons] = useState<LiveSketchLesson[]>([]);

  useEffect(() => {
    let active = true;
    fetchRecentPublicLessons(24)
      .then((rows) => {
        if (active && rows.length > 0) setCommunityLessons(rows);
      })
      .catch(() => {
        // Offline or empty global cache — fall back silently to built-in pack
      });
    return () => {
      active = false;
    };
  }, []);

  const allLibraryLessons = useMemo(() => {
    const seen = new Set<string>();
    const combined: LiveSketchLesson[] = [];
    for (const item of [...savedLessons, ...communityLessons, ...SAMPLE_LIVE_SKETCHES, ...EXTRA_BUILTIN_SKETCHES]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }
    return combined;
  }, [savedLessons, communityLessons]);

  const activeBoardCommands = useMemo(() => {
    const base = customBoardCommands ?? lesson.boardCommands[language];
    return boardTriggerSeed >= 0 ? [...base] : base;
  }, [customBoardCommands, lesson, language, boardTriggerSeed]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(savedNotes));
    } catch {
      // ignore
    }
  }, [savedNotes]);

  const speakText = useCallback(
    (text: string) => {
      if (!speechEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = language === 'bn' ? 'bn-BD' : 'en-US';
        utterance.rate = 0.98;
        window.speechSynthesis.speak(utterance);
      } catch {
        // ignore
      }
    },
    [language, speechEnabled]
  );

  const selectLesson = useCallback((nextId: ModelId) => {
    const nextLesson = getLessonById(nextId);
    setModelId(nextId);
    setStepIndex(0);
    setExplodeAmount(nextLesson.steps[0]?.explodeTarget ?? 0);
    setCameraPreset(nextLesson.steps[0]?.cameraPreset ?? 'default');
    setSelectedPartId(nextLesson.steps[0]?.highlightPartId ?? null);
    setCustomBoardCommands(null);
    setAiNoteBullets([]);
    setAiFormulas([]);
    setAiFlashcards([]);
    setInlineFeedback(null);
  }, []);

  const goToStep = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(lesson.steps.length - 1, index));
      const target = lesson.steps[clamped];
      setStepIndex(clamped);
      setExplodeAmount(target.explodeTarget);
      setCameraPreset(target.cameraPreset);
      setSelectedPartId(target.highlightPartId ?? null);
    },
    [lesson]
  );

  const buildAuthHeaders = useCallback(async () => {
    const token = await getIdToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }, [getIdToken]);

  const callTutorApi = useCallback(
    async (promptText: string, boardImage?: string) => {
      const check = await consumeQuotaAndLog('tutor_chat', promptText, false);
      if (!check.allowed) {
        setInlineFeedback(check.reason || 'Daily limit reached.');
        return;
      }

      setIsThinking(true);
      setTutorError(null);
      setInlineFeedback(null);

      const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', text: promptText, timestamp: timeLabel },
      ]);

      try {
        const headers = await buildAuthHeaders();
        const res = await fetch('/api/teach', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            prompt: promptText,
            language,
            activeModel: modelId,
            studyContext,
            boardImage,
          }),
        });
        const data = (await res.json()) as TutorResponsePayload & {
          error?: string;
          provider?: string;
          quotaExceeded?: boolean;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Could not reach RESTART AI Tutor.');
        }

        if (data.provider === 'quota_exhausted' || data.provider === 'no_match') {
          const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: 'assistant',
              text: data.reply || data.error || 'AI quota temporarily full.',
              timestamp: replyTime,
            },
          ]);
          return;
        }

        if (data.suggestedModel && data.suggestedModel !== modelId) {
          setModelId(data.suggestedModel);
          setStepIndex(0);
        }
        if (typeof data.explodeAmount === 'number') setExplodeAmount(data.explodeAmount);
        if (data.cameraPreset) setCameraPreset(data.cameraPreset);
        if (data.switchView) setActiveTab(data.switchView);
        if (data.boardCommands?.length > 0) {
          setCustomBoardCommands(data.boardCommands);
          setBoardTriggerSeed((s) => s + 1);
        }
        if (data.noteBullets?.length > 0) setAiNoteBullets(data.noteBullets);
        if (data.formulas?.length > 0) setAiFormulas(data.formulas);
        if (data.flashcards?.length > 0) setAiFlashcards(data.flashcards);

        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.reply,
            modelId: data.suggestedModel,
            timestamp: replyTime,
          },
        ]);
        speakText(data.reply);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Something went wrong.';
        setTutorError(message);
        setInlineFeedback(message);
        setTutorOpen(true);
      } finally {
        setIsThinking(false);
      }
    },
    [language, modelId, studyContext, speakText, buildAuthHeaders, consumeQuotaAndLog]
  );

  const generateLiveSketch = useCallback(
    async (promptText: string) => {
      const clean = promptText.trim();
      if (!clean) return;

      // Normalized local cache hit = instant playback & ZERO API/quota cost!
      const cachedLocal = findCachedLessonMatch(allLibraryLessons, clean, language);
      if (cachedLocal) {
        const rescuedLocal = sanitizeLiveSketchLesson(cachedLocal, clean, language);
        setSketchLesson(rescuedLocal);
        setActiveTab('video');
        setInlineFeedback(null);
        void consumeQuotaAndLog('live_sketch', clean, true);
        return;
      }

      if (settings.maintenanceMode && !isAdmin) {
        setInlineFeedback(
          language === 'bn'
            ? 'প্ল্যাটফর্মে আপডেট চলছে—অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।'
            : 'Maintenance is currently in progress. Please try again shortly.'
        );
        return;
      }

      setIsGeneratingSketch(true);
      setTutorError(null);
      setInlineFeedback(null);
      setActiveTab('video');

      try {
        // Tier 2 free global cache: check Firestore shared library before spending any AI call!
        if (!studyContext.trim()) {
          const sharedHit = await lookupSharedPublicLesson(clean, language);
          if (sharedHit) {
            const rescuedShared = sanitizeLiveSketchLesson(sharedHit, clean, language);
            setSketchLesson(rescuedShared);
            setSavedLessons((prev) => saveLessonToLocalCache(prev, rescuedShared));
            setCommunityLessons((prev) =>
              prev.some((p) => p.id === rescuedShared.id) ? prev : [rescuedShared, ...prev]
            );
            setInlineFeedback(null);
            void consumeQuotaAndLog('live_sketch', clean, true);
            return;
          }
        }

        const headers = await buildAuthHeaders();
        const res = await fetch('/api/generate-live-sketch', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            prompt: clean,
            language,
            studyContext,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not generate lesson.');
        }

        if (data.provider === 'quota_exhausted' || data.provider === 'no_match') {
          setLastFailedPrompt(data.provider === 'quota_exhausted' ? clean : null);
          setInlineFeedback(
            data.error ||
              (language === 'bn'
                ? 'এই মুহূর্তে AI API কোটা পূর্ণ থাকায় নতুন লেসন তৈরি করা যায়নি। কোনো ভুয়া ডায়াগ্রাম আঁকা হয়নি এবং কোটা কাটা হয়নি।'
                : 'AI API quota is temporarily full. No fake diagram was generated and no quota was deducted.')
          );
          return;
        }

        setLastFailedPrompt(null);
        const isFreeInstant =
          Boolean(data.cached) ||
          data.provider === 'knowledge' ||
          data.provider === 'free_ai';
        const quotaRes = await consumeQuotaAndLog('live_sketch', clean, isFreeInstant);
        if (!quotaRes.allowed && !isFreeInstant) {
          setInlineFeedback(quotaRes.reason || 'Daily limit reached.');
        }

        const sanitized = sanitizeLiveSketchLesson(data, clean, language);
        setSketchLesson(sanitized);
        setSavedLessons((prev) => saveLessonToLocalCache(prev, sanitized));
        if (user && !studyContext.trim() && data.provider !== 'knowledge') {
          void publishSharedPublicLesson(sanitized, user.uid);
          setCommunityLessons((prev) =>
            prev.some((p) => p.id === sanitized.id) ? prev : [sanitized, ...prev]
          );
        }
        void saveLessonMeta({
          id: sanitized.id,
          title: sanitized.title || clean,
          subjectTag: sanitized.subjectTag || 'General',
          language,
          summary: sanitized.summary || '',
          stepCount: sanitized.steps.length,
        });
        if (sanitized.noteBullets.length > 0) setAiNoteBullets(sanitized.noteBullets);
        if (sanitized.formulas.length > 0) setAiFormulas(sanitized.formulas);
        if (sanitized.flashcards.length > 0) setAiFlashcards(sanitized.flashcards);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to generate lesson.';
        setTutorError(message);
        setInlineFeedback(message);
      } finally {
        setIsGeneratingSketch(false);
      }
    },
    [
      language,
      studyContext,
      allLibraryLessons,
      settings.maintenanceMode,
      isAdmin,
      user,
      buildAuthHeaders,
      consumeQuotaAndLog,
      saveLessonMeta,
    ]
  );

  const handleUserCommand = useCallback(
    (rawText: string) => {
      const clean = rawText.trim();
      if (!clean) return;
      const intent = parseVoiceCommand(clean);

      if (intent.kind === 'set_language' && intent.language) {
        setLanguage(intent.language);
        return;
      }
      if (intent.kind === 'step_next') {
        goToStep(stepIndex + 1);
        return;
      }
      if (intent.kind === 'step_prev') {
        goToStep(stepIndex - 1);
        return;
      }
      if (intent.kind === 'explode') {
        setExplodeAmount(1);
        return;
      }
      if (intent.kind === 'assemble') {
        setExplodeAmount(0);
        setCameraPreset('default');
        return;
      }
      if (intent.kind === 'set_view' && intent.view) {
        setActiveTab(intent.view);
        return;
      }
      if (intent.kind === 'switch_model' && intent.modelId) {
        selectLesson(intent.modelId);
        setActiveTab('studio');
        return;
      }

      void generateLiveSketch(clean);
    },
    [goToStep, stepIndex, selectLesson, generateLiveSketch]
  );

  const finishListeningAndSubmit = useCallback(() => {
    listeningActiveRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
    const fullText = voiceDraftRef.current.trim();
    voiceFinalRef.current = '';
    voiceDraftRef.current = '';
    setVoiceDraft('');
    if (fullText) {
      setQuickInput('');
      handleUserCommand(fullText);
    }
  }, [handleUserCommand]);

  const cancelListening = useCallback(() => {
    listeningActiveRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
    voiceFinalRef.current = '';
    voiceDraftRef.current = '';
    setVoiceDraft('');
  }, []);

  const startContinuousSession = useCallback(() => {
    const SpeechCtor = getSpeechConstructor();
    if (!SpeechCtor || !listeningActiveRef.current) return;

    try {
      const recognition = new SpeechCtor();
      recognition.lang = language === 'bn' ? 'bn-BD' : 'en-US';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        const startIdx = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
        let interimText = '';
        for (let i = startIdx; i < event.results.length; i += 1) {
          const result = event.results[i];
          const chunk = result?.[0]?.transcript?.trim() ?? '';
          if (!chunk) continue;
          if (result.isFinal) {
            voiceFinalRef.current = `${voiceFinalRef.current} ${chunk}`.trim();
          } else {
            interimText = `${interimText} ${chunk}`.trim();
          }
        }
        const combined = `${voiceFinalRef.current} ${interimText}`.trim();
        voiceDraftRef.current = combined;
        setVoiceDraft(combined);
      };

      recognition.onerror = (evt) => {
        const code = evt?.error ?? '';
        if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
          listeningActiveRef.current = false;
          setIsListening(false);
          setInlineFeedback(
            language === 'bn'
              ? 'মাইক্রোফোন অনুমতি পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে মাইক্রোফোন চালু করুন।'
              : 'Microphone permission denied. Please allow microphone access.'
          );
        }
      };

      recognition.onend = () => {
        if (listeningActiveRef.current) {
          window.setTimeout(() => {
            if (listeningActiveRef.current) startContinuousSession();
          }, 180);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      listeningActiveRef.current = false;
      setIsListening(false);
    }
  }, [language]);

  const toggleVoiceListen = () => {
    if (!voiceSupported) {
      setTutorOpen(true);
      return;
    }
    if (isListening) {
      finishListeningAndSubmit();
      return;
    }
    voiceFinalRef.current = '';
    voiceDraftRef.current = '';
    setVoiceDraft('');
    setInlineFeedback(null);
    listeningActiveRef.current = true;
    setIsListening(true);
    startContinuousSession();
  };

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim() || isGeneratingSketch) return;
    handleUserCommand(quickInput);
    setQuickInput('');
  };

  const handleAddCustomNote = (title: string, content: string) => {
    const next: CustomSavedNote = {
      id: `note-${Date.now()}`,
      title,
      content,
      topicId: modelId,
      createdAt: new Date().toLocaleDateString(language === 'bn' ? 'bn-BD' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }),
    };
    setSavedNotes((prev) => [next, ...prev]);
  };

  const handleDeleteCustomNote = (id: string) => {
    setSavedNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const navItems: {
    id: WorkspaceTab;
    en: string;
    bn: string;
    icon: typeof Sparkles;
    badge?: string;
  }[] = [
    { id: 'video', en: 'AI Studio', bn: 'ক্লাসরুম স্টুডিও', icon: Sparkles },
    { id: 'studio', en: '3D Science Lab', bn: '৩ডি সায়েন্স ল্যাব', icon: Box },
    { id: 'whiteboard', en: 'Whiteboard', bn: 'হোয়াইটবোর্ড', icon: PenTool },
    { id: 'notes', en: 'Notes & Quiz', bn: 'নোট ও কুইজ', icon: BookOpen },
    { id: 'dashboard', en: 'Dashboard', bn: 'ড্যাশবোর্ড', icon: LayoutDashboard },
    ...(isAdmin ? [{ id: 'admin' as WorkspaceTab, en: 'Admin Panel', bn: 'অ্যাডমিন প্যানেল', icon: Shield, badge: 'ADMIN' }] : []),
  ];

  const announcement = language === 'bn' ? settings.announcementBn : settings.announcementEn;
  const remainingQuota = Math.max(0, effectiveDailyLimit - effectiveDailyUsed);

  const quickTopics =
    language === 'bn'
      ? [
          'স্যাটেলাইট কীভাবে চলে?',
          'রকেট কীভাবে উড়ে?',
          'বৃষ্টি কীভাবে হয়?',
          'বিদ্যুৎ কীভাবে তৈরি হয়?',
          'হৃৎপিণ্ড কীভাবে কাজ করে?',
          'পরমাণুর গঠন কীভাবে কাজ করে?',
          'নিউটনের গতির সূত্র কী?',
        ]
      : ['How do satellites orbit?', 'How do rockets launch?', 'How does rain form?', 'How does photosynthesis work?'];

  const renderMobileMenu = (onClose: () => void) => (
    <div className="flex h-full flex-col justify-between bg-[#FBF8F1] p-4">
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-[#E4DAC7] pb-3">
          <span className="flex h-8 w-[110px] items-center justify-center overflow-hidden rounded-md bg-[#231F1B] px-1.5">
            <img
              src={LOGO_PATH}
              alt="RESTART AI"
              className="h-[96px] w-[96px] max-w-none scale-[1.16] object-contain mix-blend-screen"
            />
          </span>
          <span className="text-xs font-bold text-[#A6382C]">AI</span>
        </div>

        <nav className="space-y-1" aria-label="Mobile navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  onClose();
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#A6382C]/10 text-[#A6382C]'
                    : 'text-[#4E453B] hover:bg-[#ECE5D5] hover:text-[#231F1B]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{language === 'bn' ? item.bn : item.en}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setTutorOpen(true);
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-[#4E453B] hover:bg-[#ECE5D5]"
          >
            <MessageSquare className="h-4 w-4 shrink-0" />
            <span>{language === 'bn' ? 'টিউটর চ্যাট' : 'Tutor Chat'}</span>
          </button>
        </nav>

        <div className="border-t border-[#E4DAC7] pt-3 text-xs text-[#63594B]">
          <div className="flex items-center justify-between tabular-nums">
            <span>{language === 'bn' ? 'আজ বাকি' : 'Remaining today'}</span>
            <span className="font-semibold text-[#A6382C]">
              {remainingQuota} / {effectiveDailyLimit}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1 rounded-lg bg-[#ECE5D5] p-1">
            <button
              type="button"
              onClick={() => setLanguage('bn')}
              className={`flex-1 rounded-md py-1 text-xs font-semibold ${
                language === 'bn' ? 'bg-[#FBF8F1] text-[#231F1B] shadow-sm' : 'text-[#63594B]'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`flex-1 rounded-md py-1 text-xs font-semibold ${
                language === 'en' ? 'bg-[#FBF8F1] text-[#231F1B] shadow-sm' : 'text-[#63594B]'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2 border-t border-[#E4DAC7] pt-3">
        <PWAInstallButton language={language} variant="sidebar" />
        {user ? (
          <button
            type="button"
            onClick={() => {
              void logout();
              onClose();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[#A6382C] hover:bg-[#A6382C]/10"
          >
            <LogOut className="h-4 w-4" />
            <span>{language === 'bn' ? 'লগআউট' : 'Sign Out'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              void signInWithGoogle();
              onClose();
            }}
            disabled={signingIn}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#231F1B] px-3 py-2.5 text-sm font-semibold text-[#FBF8F1] disabled:opacity-60"
          >
            <LogIn className="h-4 w-4 text-[#F5C77E]" />
            <span>{language === 'bn' ? 'Google সাইন ইন' : 'Sign in'}</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#F3EDE0] text-[#231F1B]">
      {/* Mobile Slide-over Menu */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#231F1B]/45 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 h-full w-[268px] border-r border-[#D8CEBB] bg-[#FBF8F1] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-3 z-20 rounded-lg border border-[#D8CEBB] bg-[#F3EDE0] p-1.5 text-[#4E453B]"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="h-full overflow-y-auto">
              {renderMobileMenu(() => setMobileNavOpen(false))}
            </div>
          </aside>
        </div>
      )}

      {/* Optional Admin Announcement Bar */}
      {announcement && (
        <div className="border-b border-[#882C22] bg-[#A6382C] px-4 py-1.5 text-center text-xs font-medium text-[#FBF8F1]">
          <span className="inline-flex items-center gap-1.5">
            <Megaphone className="h-3.5 w-3.5" />
            {announcement}
          </span>
        </div>
      )}

      {/* Clean Single-Row Top Header (3 zones: Brand | Text Nav | Actions) */}
      <header className="sticky top-0 z-30 border-b border-[#DCD2BE] bg-[#F3EDE0]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Clean Brand Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D8CEBB] bg-[#FBF8F1] text-[#231F1B] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('video');
              }}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              aria-label="RESTART AI Home"
            >
              <span className="flex h-7 w-[104px] items-center justify-center overflow-hidden rounded-md bg-[#231F1B] px-1.5">
                <img
                  src={LOGO_PATH}
                  alt="RESTART AI"
                  className="h-[92px] w-[92px] max-w-none scale-[1.16] object-contain mix-blend-screen"
                />
              </span>
              <span className="text-xs font-bold tracking-wide text-[#A6382C]">AI</span>
            </a>
          </div>

          {/* Zone 2: Clean Single-Line Text Navigation */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="Primary workspace navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#A6382C]'
                      : 'text-[#5A5043] hover:text-[#231F1B]'
                  }`}
                >
                  {language === 'bn' ? (item.id === 'video' ? 'ক্লাসরুম' : item.id === 'studio' ? '৩ডি ল্যাব' : item.bn) : item.en}
                  {active && (
                    <span className="absolute -bottom-[17px] left-0 right-0 h-0.5 rounded-full bg-[#A6382C]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Minimal Utility Controls */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setTutorOpen(true)}
              aria-label={language === 'bn' ? 'টিউটর চ্যাট খুলুন' : 'Open Tutor Chat'}
              title={language === 'bn' ? 'টিউটর চ্যাট' : 'Tutor Chat'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8CEBB] bg-[#FBF8F1] text-[#4E453B] hover:border-[#A6382C]/50 hover:text-[#A6382C] transition-colors"
            >
              <MessageSquare className="h-4 w-4" />
            </button>

            <div className="hidden sm:flex items-center rounded-lg border border-[#D8CEBB] bg-[#FBF8F1] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setLanguage('bn')}
                className={`rounded-md px-2 py-1 transition-colors whitespace-nowrap ${
                  language === 'bn' ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#6F6556] hover:text-[#231F1B]'
                }`}
              >
                বাং
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`rounded-md px-2 py-1 transition-colors whitespace-nowrap ${
                  language === 'en' ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#6F6556] hover:text-[#231F1B]'
                }`}
              >
                EN
              </button>
            </div>

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-[#C6B9A0] bg-[#231F1B] text-xs font-bold text-[#F5C77E]"
                  aria-label="Account menu"
                >
                  {user.photoURL ? (
                    <img src={user.photoURL} alt={profile?.displayName || 'User'} className="h-full w-full object-cover" />
                  ) : (
                    (profile?.displayName || 'S').charAt(0).toUpperCase()
                  )}
                </button>
                {accountMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-2 shadow-xl">
                    <div className="border-b border-[#EAE2D1] px-3 py-2">
                      <p className="truncate text-sm font-bold text-[#231F1B]">{profile?.displayName}</p>
                      <p className="truncate text-[11px] text-[#7A6F5E]">{user.email}</p>
                      <p className="mt-1 text-[11px] font-medium text-[#A6382C] tabular-nums">
                        {language === 'bn'
                          ? `আজ বাকি: ${remainingQuota} / ${effectiveDailyLimit}`
                          : `Remaining: ${remainingQuota} / ${effectiveDailyLimit}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('dashboard');
                        setAccountMenuOpen(false);
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[#4E453B] hover:bg-[#ECE5D5]"
                    >
                      <LayoutDashboard className="h-3.5 w-3.5" />
                      {language === 'bn' ? 'স্টুডেন্ট ড্যাশবোর্ড' : 'Dashboard'}
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('admin');
                          setAccountMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[#A6382C] hover:bg-[#A6382C]/10"
                      >
                        <Shield className="h-3.5 w-3.5" />
                        {language === 'bn' ? 'অ্যাডমিন প্যানেল' : 'Admin Console'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void logout();
                        setAccountMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-[#A6382C] hover:bg-[#A6382C]/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {language === 'bn' ? 'লগআউট' : 'Sign Out'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#231F1B] px-3 text-xs font-semibold text-[#FBF8F1] hover:bg-[#3A332C] whitespace-nowrap disabled:opacity-60 transition-colors"
              >
                <LogIn className="h-3.5 w-3.5 text-[#F5C77E]" />
                <span>{language === 'bn' ? 'সাইন ইন' : 'Sign in'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area — Full Width for Maximum 2D/3D Visual Priority */}
      <main className="notebook-paper flex-1 px-4 pt-3.5 pb-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1400px] space-y-3.5">
          {/* Lightweight Single-Line Question Strip (keeps 2D & 3D Stage front and center) */}
          {(activeTab === 'video' || activeTab === 'studio' || activeTab === 'whiteboard') && (
            <section className="space-y-1.5">
              <form
                onSubmit={handleQuickSubmit}
                className="flex flex-col gap-2 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-1.5 shadow-[0_4px_18px_-12px_rgba(35,31,27,0.16)] sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-1.5">
                  <Sparkles className="h-4 w-4 shrink-0 text-[#A6382C]" />
                  <input
                    type="text"
                    value={isListening ? voiceDraft : quickInput}
                    onChange={(e) => setQuickInput(e.target.value)}
                    readOnly={isListening}
                    aria-label={language === 'bn' ? 'যেকোনো প্রশ্ন লিখুন' : 'Ask any topic'}
                    placeholder={
                      isListening
                        ? language === 'bn'
                          ? 'শুনছি... কথা শেষে সম্পন্ন চাপুন'
                          : 'Listening... click Done when finished'
                        : language === 'bn'
                          ? 'যেকোনো প্রশ্ন লিখুন বা বলুন — যেমন: স্যাটেলাইট কীভাবে চলে?'
                          : 'Ask any topic — e.g. How do satellites orbit?'
                    }
                    className="min-w-0 flex-1 bg-transparent text-sm text-[#231F1B] placeholder:text-[#8E8372] focus:outline-none"
                  />
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {isListening ? (
                    <>
                      <button
                        type="button"
                        onClick={cancelListening}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#F6F1E5] text-[#63594B] hover:text-[#231F1B]"
                        aria-label="Cancel voice input"
                      >
                        <X className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={finishListeningAndSubmit}
                        className="mic-pulse inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#A6382C] px-4 text-xs font-bold text-[#FBF8F1] whitespace-nowrap"
                      >
                        <Check className="h-4 w-4" />
                        {language === 'bn' ? 'সম্পন্ন' : 'Done'}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={toggleVoiceListen}
                        aria-label="Start voice listening"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-[#4E453B] hover:bg-[#ECE5D5] hover:text-[#231F1B] whitespace-nowrap transition-colors"
                      >
                        <Mic className="h-4 w-4 text-[#A6382C]" />
                        <span>{language === 'bn' ? 'বলুন' : 'Speak'}</span>
                      </button>
                      <button
                        type="submit"
                        disabled={!quickInput.trim() || isGeneratingSketch}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#231F1B] px-4 text-xs font-semibold text-[#FBF8F1] hover:bg-[#3A332C] disabled:bg-[#DFD7C6] disabled:text-[#6B5D4D] whitespace-nowrap transition-colors"
                      >
                        <Play className="h-3.5 w-3.5 fill-current text-[#F5C77E]" />
                        <span>{language === 'bn' ? 'এঁকে বোঝাও' : 'Visualize'}</span>
                      </button>
                    </>
                  )}
                </div>
              </form>

              {/* Quiet Unboxed Quick Topics + Quota */}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-xs text-[#6F6556]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium text-[#8A7E6C]">
                    {language === 'bn' ? 'জনপ্রিয়:' : 'Try:'}
                  </span>
                  {quickTopics.map((topic, idx) => (
                    <span key={topic} className="inline-flex items-center gap-2">
                      {idx > 0 && <span aria-hidden="true" className="text-[#C6B9A0]">·</span>}
                      <button
                        type="button"
                        onClick={() => void generateLiveSketch(topic)}
                        className="hover:text-[#A6382C] hover:underline underline-offset-2 transition-colors"
                      >
                        {topic}
                      </button>
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('dashboard')}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7A6F5E] hover:text-[#A6382C] tabular-nums whitespace-nowrap"
                >
                  <Flame className="h-3 w-3 text-[#A6382C]" />
                  <span>
                    {language === 'bn'
                      ? `বাকি ${remainingQuota}/${effectiveDailyLimit}`
                      : `${remainingQuota}/${effectiveDailyLimit} left`}
                  </span>
                </button>
              </div>
            </section>
          )}

            {inlineFeedback && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4B876] bg-[#F5EACF] px-4 py-2.5 text-sm text-[#4F3910]">
                <span className="min-w-0 flex-1">{inlineFeedback}</span>
                <div className="flex shrink-0 items-center gap-2">
                  {lastFailedPrompt && (
                    <button
                      type="button"
                      disabled={isGeneratingSketch}
                      onClick={() => void generateLiveSketch(lastFailedPrompt)}
                      className="rounded-lg bg-[#231F1B] px-3 py-1 text-xs font-semibold text-[#FBF8F1] hover:bg-[#3A332C] disabled:opacity-50"
                    >
                      {language === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setInlineFeedback(null);
                      setLastFailedPrompt(null);
                    }}
                    className="text-[#8C6112] hover:text-[#231F1B]"
                    aria-label="Dismiss"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            <ErrorBoundary>
              {/* PRIMARY: Warm Parchment 2D + 3D Classroom Studio */}
              {activeTab === 'video' && (
                <section className="space-y-4">
                  {sketchLesson ? (
                    <LiveSketchWindow
                      lesson={sketchLesson}
                      language={language}
                      isGenerating={isGeneratingSketch}
                      sampleLessons={allLibraryLessons}
                      onGenerateSample={(s) => {
                        setSketchLesson(s);
                        setInlineFeedback(null);
                        void consumeQuotaAndLog('live_sketch', s.question, true);
                      }}
                    />
                  ) : isGeneratingSketch ? (
                    <div className="flex min-h-[380px] flex-col items-center justify-center rounded-2xl border border-[#D8CEBB] bg-[#FBF8F1] px-6 py-16 text-center shadow-sm">
                      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E5DEC9] bg-[#F3EDE0] text-[#A6382C]">
                        <Loader2 className="h-7 w-7 animate-spin" />
                      </div>
                      <h2 className="font-serif text-xl font-bold text-[#231F1B] sm:text-2xl">
                        {language === 'bn'
                          ? 'তোমার প্রশ্নের লাইভ ২ডি ও ৩ডি লেসন তৈরি হচ্ছে...'
                          : 'Creating your live 2D & 3D lesson...'}
                      </h2>
                      <p className="mt-2 max-w-md text-sm text-[#6E6354]">
                        {language === 'bn'
                          ? 'AI এখন ডায়াগ্রাম, ৩ডি সিন এবং সহজ বাংলা ব্যাখ্যা সাজাচ্ছে।'
                          : 'AI is composing the diagram, 3D scene, and step-by-step explanation.'}
                      </p>
                    </div>
                  ) : (
                    <div className="relative overflow-hidden rounded-2xl border border-[#D8CEBB] bg-[#FBF8F1] shadow-sm">
                      <div className="grid min-h-[380px] md:grid-cols-2">
                        <div className="flex flex-col items-center justify-center border-b border-[#E5DEC9] bg-[linear-gradient(to_right,rgba(198,185,160,0.22)_1px,transparent_1px),linear-gradient(to_bottom,rgba(198,185,160,0.22)_1px,transparent_1px)] bg-[length:28px_28px] px-8 py-14 text-center md:border-b-0 md:border-r">
                          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] text-[#A6382C] shadow-xs">
                            <PenTool className="h-5 w-5" />
                          </div>
                          <h2 className="font-serif text-xl font-bold text-[#231F1B] sm:text-2xl">
                            {language === 'bn'
                              ? 'যেকোনো প্রশ্ন লিখুন বা বলুন'
                              : 'Ask or speak any question'}
                          </h2>
                          <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#6E6354]">
                            {language === 'bn'
                              ? 'আগে থেকে কোনো উত্তর লোড থাকবে না—উপরের বক্সে আপনার প্রশ্ন দিলেই AI সাথে সাথে ২ডি বোর্ডে এঁকে ও ৩ডি-তে বোঝাবে।'
                              : 'No pre-loaded answers—enter your question above and AI will sketch it live in 2D and 3D.'}
                          </p>
                          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs font-medium text-[#7A6F5E]">
                            <span className="inline-flex items-center gap-1.5">
                              <PenTool className="h-3.5 w-3.5 text-[#A6382C]" />
                              {language === 'bn' ? 'লাইভ ২ডি বোর্ড' : 'Live 2D Board'}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Box className="h-3.5 w-3.5 text-[#A6382C]" />
                              {language === 'bn' ? 'ইন্টারেক্টিভ ৩ডি' : 'Interactive 3D'}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Volume2 className="h-3.5 w-3.5 text-[#A6382C]" />
                              {language === 'bn' ? 'বাংলা ভয়েস' : 'Voice Narration'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-center justify-center bg-[#121620] px-8 py-14 text-center text-[#ECE5D5]">
                          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-[#E8C07D]">
                            <Box className="h-5 w-5" />
                          </div>
                          <p
                            className={`text-[11px] font-semibold text-[#9AA6BA] ${
                              language === 'en' ? 'font-mono uppercase tracking-[0.18em]' : 'tracking-normal'
                            }`}
                          >
                            {language === 'bn' ? '৩ডি স্টুডিও প্রস্তুত' : '3D STUDIO READY'}
                          </p>
                          <p className="mt-2 max-w-xs text-sm text-[#B8C2D4]">
                            {language === 'bn'
                              ? 'প্রশ্ন করার পর এখানেই ইন্টারঅ্যাক্টিভ ৩ডি মডেল চালু হবে—ঘুরিয়ে ও জুম করে দেখতে পারবেন।'
                              : 'Your interactive 3D scene will appear here once you ask a question.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* 3D LAB */}
              {activeTab === 'studio' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-3 shadow-sm">
                    <span className="px-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
                      {language === 'bn' ? 'মডেল:' : 'MODELS:'}
                    </span>
                    {LESSONS.map((item) => {
                      const active = item.id === modelId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectLesson(item.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#231F1B] text-[#FBF8F1]'
                              : 'bg-[#ECE5D5] text-[#4E453B] hover:bg-[#DFD5C0]'
                          }`}
                        >
                          {item.title[language]}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid gap-5 lg:grid-cols-12">
                    <section className="space-y-4 lg:col-span-8">
                      <div className="restart-brackets h-[440px] w-full overflow-hidden rounded-xl border border-[#C6B9A0] bg-[#0B1018] shadow-sm lg:h-[520px]">
                        <ThreeDStage
                          modelId={modelId}
                          lesson={lesson}
                          language={language}
                          explodeAmount={explodeAmount}
                          cameraPreset={cameraPreset}
                          selectedPartId={selectedPartId}
                          onExplodeChange={setExplodeAmount}
                          onCameraPresetChange={setCameraPreset}
                          onSelectPart={setSelectedPartId}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] px-5 py-4 shadow-sm">
                        <div className="min-w-0 flex-1">
                          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#A6382C]">
                            {language === 'bn'
                              ? `ধাপ ${stepIndex + 1} / ${lesson.steps.length}`
                              : `STEP ${stepIndex + 1} OF ${lesson.steps.length}`}
                          </span>
                          <h2 className="mt-0.5 font-display text-lg font-bold text-[#231F1B]">
                            {currentStep.title[language]}
                          </h2>
                          <p className="mt-1 text-sm leading-relaxed text-[#4E453B]">
                            {currentStep.explanation[language]}
                          </p>
                          {currentStep.formula && (
                            <p className="mt-2 inline-block rounded-lg border border-[#C6B9A0] bg-[#ECE5D5] px-3 py-1 font-mono text-xs font-bold text-[#231F1B]">
                              {currentStep.formula}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => goToStep(stepIndex - 1)}
                            disabled={stepIndex === 0}
                            aria-label="Previous step"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#C6B9A0] bg-[#F6F1E5] text-[#4E453B] hover:border-[#A6382C] disabled:opacity-40"
                          >
                            <ArrowLeft className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => goToStep(stepIndex + 1)}
                            disabled={stepIndex === lesson.steps.length - 1}
                            aria-label="Next step"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#231F1B] text-[#FBF8F1] hover:bg-[#3A332C] disabled:opacity-40"
                          >
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </section>

                    <aside className="space-y-4 lg:col-span-4">
                      <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
                        <h2 className="font-display text-lg font-bold text-[#231F1B]">
                          {lesson.title[language]}
                        </h2>
                        <p className="mt-1 text-sm text-[#63594B]">{lesson.subtitle[language]}</p>
                        <div className="mt-4 space-y-2 border-t border-[#EAE2D1] pt-3">
                          {lesson.steps.map((s, idx) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => goToStep(idx)}
                              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                                idx === stepIndex
                                  ? 'border-[#A6382C]/45 bg-[#A6382C]/8 text-[#882C22]'
                                  : 'border-[#D8CEBB] bg-[#F6F1E5] text-[#4E453B] hover:border-[#C6B9A0]'
                              }`}
                            >
                              <span className="truncate">
                                {idx + 1}. {s.title[language]}
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
                        <p className="mb-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A6F5E]">
                          {language === 'bn' ? 'অংশসমূহ' : 'PARTS'}
                        </p>
                        <div className="space-y-2">
                          {lesson.parts.map((part) => (
                            <button
                              key={part.id}
                              type="button"
                              onClick={() => setSelectedPartId(part.id)}
                              className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left ${
                                selectedPartId === part.id
                                  ? 'border-[#A6382C]/50 bg-[#A6382C]/8'
                                  : 'border-[#E4DAC7] bg-[#F6F1E5] hover:border-[#C6B9A0]'
                              }`}
                            >
                              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: part.color }} />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#231F1B]">{part.label[language]}</p>
                                <p className="text-[11px] text-[#63594B]">{part.role[language]}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    </aside>
                  </div>
                </div>
              )}

              {/* WHITEBOARD */}
              {activeTab === 'whiteboard' && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-bold text-[#231F1B]">
                      {language === 'bn' ? 'ইন্টারেক্টিভ হোয়াইটবোর্ড' : 'Interactive Whiteboard'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSpeechEnabled((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                        speechEnabled
                          ? 'border-[#2D6E4E]/40 bg-[#E6EFEA] text-[#2D6E4E]'
                          : 'border-[#D8CEBB] bg-[#FBF8F1] text-[#63594B]'
                      }`}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      {language === 'bn' ? 'টিউটর ভয়েস' : 'Voice'}
                    </button>
                  </div>
                  <div className="restart-brackets h-[580px] overflow-hidden rounded-xl border border-[#D8CEBB] bg-[#FDFBF6] shadow-sm">
                    <WhiteboardCanvas
                      language={language}
                      commands={activeBoardCommands}
                      onTriggerAutoDraw={() => {
                        void callTutorApi(
                          language === 'bn'
                            ? `${lesson.title.bn} ধাপে ধাপে বোর্ডে এঁকে বোঝাও।`
                            : `Draw and explain ${lesson.title.en} step by step on the board.`
                        );
                      }}
                      onAskAboutBoard={(dataUrl) => {
                        void callTutorApi(
                          language === 'bn'
                            ? 'আমার বোর্ডের ছবিটি দেখে সহজভাবে ব্যাখ্যা করো।'
                            : 'Look at my whiteboard sketch and explain it clearly.',
                          dataUrl
                        );
                      }}
                    />
                  </div>
                </section>
              )}

              {/* NOTES */}
              {activeTab === 'notes' && (
                <section className="restart-brackets rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-5 shadow-sm">
                  <NotesQuizPanel
                    lesson={lesson}
                    language={language}
                    customNotes={savedNotes}
                    aiNoteBullets={aiNoteBullets}
                    aiFormulas={aiFormulas}
                    aiFlashcards={aiFlashcards}
                    onAddNote={handleAddCustomNote}
                    onDeleteNote={handleDeleteCustomNote}
                  />
                </section>
              )}

              {/* STUDENT DASHBOARD */}
              {activeTab === 'dashboard' && (
                <StudentDashboard
                  language={language}
                  cachedCount={allLibraryLessons.length}
                  onOpenTopic={(topic) => void generateLiveSketch(topic)}
                />
              )}

              {/* ADMIN CONSOLE */}
              {activeTab === 'admin' && <AdminDashboard language={language} />}
            </ErrorBoundary>
          </div>
        </main>

        <SiteFooter
          language={language}
          isAdmin={isAdmin}
          onNavigate={(tab) => {
            setActiveTab(tab);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />

      <OfflineBanner language={language} />

      <TutorDrawer
        open={tutorOpen}
        language={language}
        messages={messages}
        isThinking={isThinking}
        errorText={tutorError}
        speechEnabled={speechEnabled}
        studyContext={studyContext}
        onStudyContextChange={setStudyContext}
        onClose={() => setTutorOpen(false)}
        onSubmitPrompt={(prompt) => void callTutorApi(prompt)}
        onToggleSpeech={() => setSpeechEnabled((v) => !v)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RestartAppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}

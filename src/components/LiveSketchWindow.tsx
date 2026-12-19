import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  FileText,
  Layers,
  Lightbulb,
  Loader2,
  Moon,
  Pause,
  Play,
  PenTool,
  RotateCcw,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
  ChevronDown,
  Check,
} from 'lucide-react';
import type { LiveSketchLesson } from '../types/liveSketch';
import type { Language } from '../types/studio';
import {
  computeStepTimeline,
  formatLessonMarkdown,
  getActiveCaptionBeat,
  getCumulativeStaticStrokes,
  resolveLessonLabelCollisions,
} from '../utils/liveSketchLogic';
import {
  drawGraphPaperBackground,
  drawPenNib,
  drawPrimitive,
  easeOutCubic,
  fitSketchTransform,
  type SketchBoardTheme,
} from '../utils/canvasSketchDraw';
import {
  formatTextForNaturalSpeech,
  getVoicePersona,
  getVoiceShortLabel,
  loadSavedVoiceId,
  loadSavedVoiceQuality,
  saveVoiceId,
  saveVoiceQuality,
  VOICE_PERSONAS,
  type VoiceId,
  type VoiceQuality,
} from '../utils/voicePersonas';
import { playPersonaAudio, type ShapedPlaybackHandle } from '../utils/voiceAudioShaper';
import { DynamicMini3D } from './DynamicMini3D';

type StageViewMode = '2d' | '3d' | 'split';
type InspectorTab = 'concept' | 'scenes' | 'notes';
const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

interface LiveSketchWindowProps {
  lesson: LiveSketchLesson;
  language: Language;
  isGenerating: boolean;
  onGenerateSample?: (sample: LiveSketchLesson) => void;
  sampleLessons: LiveSketchLesson[];
}

interface CachedAudioClip {
  base64: string;
  mimeType: string;
  provider: 'gemini' | 'standard';
  geminiQuotaLimited: boolean;
}

function formatTimecode(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function pickBrowserVoice(lang: Language, voiceId: VoiceId): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const targetGender = getVoicePersona(voiceId).gender;
  const score = (v: SpeechSynthesisVoice): number => {
    const l = v.lang.toLowerCase();
    const n = v.name.toLowerCase();
    let s = 0;
    if (lang === 'bn') {
      if (l === 'bn-bd') s += 60;
      else if (l === 'bn-in') s += 45;
      else if (l.startsWith('bn')) s += 40;
      else if (/bengali|bangla/.test(n)) s += 35;
      else if (l.startsWith('hi')) s += 5;
      if (/nabanita|pradeep|tanishaa|bashkar|google/.test(n)) s += 25;
      if (targetGender === 'male' && /pradeep|bashkar|male|man/.test(n)) s += 40;
      if (targetGender === 'female' && /nabanita|tanishaa|female|woman/.test(n)) s += 40;
    } else {
      if (l === 'en-us') s += 50;
      else if (l.startsWith('en')) s += 35;
      if (targetGender === 'male' && /guy|daniel|david|mark|alex|fred|male/.test(n)) s += 40;
      if (targetGender === 'female' && /aria|jenny|samantha|zira|victoria|female/.test(n)) s += 40;
    }
    if (/natural|neural|online/.test(n)) s += 15;
    return s;
  };
  const ranked = [...voices].map((v) => ({ v, s: score(v) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  return ranked[0]?.v ?? null;
}

export function LiveSketchWindow({
  lesson,
  language,
  isGenerating,
  onGenerateSample,
  sampleLessons,
}: LiveSketchWindowProps) {
  const safeLesson = useMemo<LiveSketchLesson>(
    () => ({ ...lesson, steps: resolveLessonLabelCollisions(lesson.steps) }),
    [lesson]
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [stepTotalMs, setStepTotalMs] = useState(7000);
  const [clockSec, setClockSec] = useState(0);
  const [stageMode, setStageMode] = useState<StageViewMode>('split');
  const [boardTheme, setBoardTheme] = useState<SketchBoardTheme>('light');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('concept');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceId, setVoiceId] = useState<VoiceId>(() => loadSavedVoiceId());
  const [voiceQuality, setVoiceQuality] = useState<VoiceQuality>(() => loadSavedVoiceQuality());
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'loading' | 'speaking' | 'blocked'>('idle');
  const [voiceProvider, setVoiceProvider] = useState<'gemini' | 'standard' | 'browser' | null>(null);
  const [geminiQuotaLimited, setGeminiQuotaLimited] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const voiceMenuRef = useRef<HTMLDivElement | null>(null);
  const playbackHandleRef = useRef<ShapedPlaybackHandle | null>(null);
  const audioCacheRef = useRef<Map<string, CachedAudioClip>>(new Map());
  const standardClipCacheRef = useRef<Map<string, CachedAudioClip>>(new Map());
  const activeAudioKeyRef = useRef<string>('');
  const playGenRef = useRef<number>(0);
  const previewAbortRef = useRef<AbortController | null>(null);
  const pendingFetchRef = useRef<Map<string, Promise<CachedAudioClip | null>>>(new Map());
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const playbackSpeedRef = useRef(playbackSpeed);
  playbackSpeedRef.current = playbackSpeed;

  const safeStepIndex = Math.max(0, Math.min(safeLesson.steps.length - 1, stepIndex));
  const currentStep = safeLesson.steps[safeStepIndex];
  const fullStepNarration = useMemo(() => currentStep.captionBeats.join(' '), [currentStep]);

  const stepDurationsMs = useMemo(
    () =>
      safeLesson.steps.map((s) => {
        const tl = computeStepTimeline(s);
        return s.durationSec ? Math.max(tl.totalDrawMs + 900, s.durationSec * 1000) : tl.totalDurationMs;
      }),
    [safeLesson.steps]
  );
  const totalLessonMs = useMemo(() => stepDurationsMs.reduce((acc, d) => acc + d, 0), [stepDurationsMs]);
  const lessonElapsedBeforeStepMs = useMemo(
    () => stepDurationsMs.slice(0, safeStepIndex).reduce((acc, d) => acc + d, 0),
    [stepDurationsMs, safeStepIndex]
  );

  const timeline = useMemo(() => computeStepTimeline(currentStep), [currentStep]);
  const staticStrokes = useMemo(
    () => getCumulativeStaticStrokes(safeLesson, safeStepIndex),
    [safeLesson, safeStepIndex]
  );

  const effectiveDurationMs = Math.max(
    timeline.totalDrawMs + 500,
    stepTotalMs || stepDurationsMs[safeStepIndex] || 7000
  );

  const globalPlayheadRatio = useMemo(() => {
    const curStepProgress = Math.max(0, Math.min(1, elapsedMs / Math.max(1, effectiveDurationMs)));
    const curMs = lessonElapsedBeforeStepMs + curStepProgress * (stepDurationsMs[safeStepIndex] ?? 7000);
    return Math.max(0, Math.min(1, curMs / Math.max(1, totalLessonMs)));
  }, [elapsedMs, effectiveDurationMs, lessonElapsedBeforeStepMs, stepDurationsMs, safeStepIndex, totalLessonMs]);

  const globalCurrentMs = Math.round(globalPlayheadRatio * totalLessonMs);

  const activeCaption = useMemo(() => {
    const ratio = Math.max(0, Math.min(1, elapsedMs / Math.max(1, effectiveDurationMs)));
    return getActiveCaptionBeat(timeline, ratio * timeline.totalDurationMs);
  }, [timeline, elapsedMs, effectiveDurationMs]);

  const markdownText = useMemo(() => formatLessonMarkdown(safeLesson), [safeLesson]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.getVoices();
    const onVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = onVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  useEffect(() => {
    if (playbackHandleRef.current) {
      playbackHandleRef.current.setPlaybackRate(playbackSpeed);
    }
  }, [playbackSpeed]);

  useEffect(() => {
    const syncVoice = () => {
      const nextId = loadSavedVoiceId();
      const nextQ = loadSavedVoiceQuality();
      setVoiceId((prev) => (prev === nextId ? prev : nextId));
      setVoiceQuality((prev) => (prev === nextQ ? prev : nextQ));
      activeAudioKeyRef.current = '';
    };
    window.addEventListener('restart-ai:voice-change', syncVoice);
    return () => window.removeEventListener('restart-ai:voice-change', syncVoice);
  }, []);

  useEffect(() => {
    if (!voiceMenuOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (voiceMenuRef.current && !voiceMenuRef.current.contains(e.target as Node)) {
        setVoiceMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVoiceMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [voiceMenuOpen]);

  const fetchTtsClip = useCallback(
    async (text: string, lang: Language, targetVoice: VoiceId = voiceId, targetQuality: VoiceQuality = voiceQuality): Promise<CachedAudioClip | null> => {
      const clean = formatTextForNaturalSpeech(text, lang) || text.trim();
      if (!clean) return null;
      const cacheKey = `${lang}:${targetVoice}:${targetQuality}:${clean}`;
      const cached = audioCacheRef.current.get(cacheKey);
      if (cached) return cached;

      // Instant 0ms reuse when standard fallback is already active for this sentence
      const stdKey = `${lang}:${clean}`;
      const stdCached = standardClipCacheRef.current.get(stdKey);
      if (geminiQuotaLimited && stdCached) return stdCached;

      const inflight = pendingFetchRef.current.get(cacheKey);
      if (inflight) return inflight;

      const promise = (async () => {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 12000);
        try {
          const res = await fetch('/api/tts-speech', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              text: clean,
              language: lang,
              voice: targetVoice,
              quality: targetQuality,
            }),
          });
          if (!res.ok) return null;
          const data = (await res.json()) as {
            audioBase64?: string | null;
            mimeType?: string | null;
            provider?: 'gemini' | 'standard' | 'none';
            geminiQuotaLimited?: boolean;
          };
          setGeminiQuotaLimited(Boolean(data.geminiQuotaLimited));
          if (!data.audioBase64) return null;
          const clip: CachedAudioClip = {
            base64: data.audioBase64,
            mimeType: data.mimeType || 'audio/mpeg',
            provider: data.provider === 'gemini' ? 'gemini' : 'standard',
            geminiQuotaLimited: Boolean(data.geminiQuotaLimited),
          };
          if (clip.provider === 'gemini') {
            audioCacheRef.current.set(cacheKey, clip);
          } else {
            standardClipCacheRef.current.set(stdKey, clip);
          }
          return clip;
        } catch {
          return null;
        } finally {
          window.clearTimeout(timeoutId);
          pendingFetchRef.current.delete(cacheKey);
        }
      })();

      pendingFetchRef.current.set(cacheKey, promise);
      return promise;
    },
    [voiceId, voiceQuality, geminiQuotaLimited]
  );

  const stopAudio = useCallback(() => {
    playGenRef.current += 1;
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    if (playbackHandleRef.current) {
      playbackHandleRef.current.stop();
      playbackHandleRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceStatus('idle');
  }, []);

  useEffect(() => {
    stopAudio();
    activeAudioKeyRef.current = '';
    setStepIndex(0);
    setElapsedMs(0);
    const firstStep = safeLesson.steps[0];
    const firstDur = firstStep?.durationSec
      ? Math.max(computeStepTimeline(firstStep).totalDrawMs + 900, firstStep.durationSec * 1000)
      : computeStepTimeline(firstStep).totalDurationMs;
    setStepTotalMs(firstDur);
    setIsPlaying(true);
    lastFrameRef.current = null;
  }, [safeLesson.id, safeLesson.steps, stopAudio]);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, [stopAudio]);

  // Synchronized non-blocking Bengali voiceover with per-persona acoustic shaping
  useEffect(() => {
    if (!voiceEnabled || !isPlaying || isGenerating) {
      playbackHandleRef.current?.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      if (!voiceEnabled) setVoiceStatus('idle');
      return;
    }

    const key = `${safeLesson.id}:${safeStepIndex}:${voiceId}:${voiceQuality}:${fullStepNarration}`;
    if (
      activeAudioKeyRef.current === key &&
      playbackHandleRef.current &&
      !playbackHandleRef.current.isEnded() &&
      playbackHandleRef.current.isPaused()
    ) {
      playbackHandleRef.current.setPlaybackRate(playbackSpeedRef.current);
      playbackHandleRef.current.resume();
      setVoiceStatus('speaking');
      return;
    }

    let cancelled = false;
    const myGen = ++playGenRef.current;
    playbackHandleRef.current?.stop();
    playbackHandleRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    activeAudioKeyRef.current = key;
    const baseDur = stepDurationsMs[safeStepIndex] ?? timeline.totalDurationMs;
    setStepTotalMs(baseDur);
    setVoiceStatus('loading');

    const debounceTimer = window.setTimeout(() => {
      void (async () => {
        const clip = await fetchTtsClip(fullStepNarration, safeLesson.language, voiceId, voiceQuality);
        if (cancelled || playGenRef.current !== myGen) return;

        if (clip) {
          setVoiceProvider(clip.provider);
          const abortCtrl = new AbortController();
          previewAbortRef.current = abortCtrl;
          try {
            const handle = await playPersonaAudio({
              base64: clip.base64,
              mimeType: clip.mimeType,
              voiceId,
              provider: clip.provider,
              playbackRate: playbackSpeedRef.current,
              signal: abortCtrl.signal,
              onMetadata: (durSec) => {
                if (!cancelled && playGenRef.current === myGen && Number.isFinite(durSec) && durSec > 0.8) {
                  setStepTotalMs(Math.max(timeline.totalDrawMs + 600, Math.round(durSec * 1000) + 450));
                }
              },
              onEnded: () => {
                if (!cancelled && playGenRef.current === myGen) setVoiceStatus('idle');
              },
            });
            if (cancelled || playGenRef.current !== myGen) {
              handle.stop();
              return;
            }
            playbackHandleRef.current = handle;
            setVoiceStatus('speaking');
          } catch {
            if (!cancelled && playGenRef.current === myGen) setVoiceStatus('blocked');
          }
          return;
        }

        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
            const persona = getVoicePersona(voiceId);
            const u = new SpeechSynthesisUtterance(
              formatTextForNaturalSpeech(fullStepNarration, safeLesson.language) || fullStepNarration
            );
            u.lang = safeLesson.language === 'bn' ? 'bn-BD' : 'en-US';
            const picked = pickBrowserVoice(safeLesson.language, voiceId);
            if (picked) u.voice = picked;
            u.pitch = persona.pitchHint;
            u.rate = Math.max(0.75, Math.min(1.45, playbackSpeedRef.current * persona.rateHint));
            u.onend = () => {
              if (!cancelled && playGenRef.current === myGen) setVoiceStatus('idle');
            };
            u.onerror = () => {
              if (!cancelled && playGenRef.current === myGen) setVoiceStatus('idle');
            };
            window.speechSynthesis.speak(u);
            setVoiceProvider('browser');
            setVoiceStatus('speaking');
          } catch {
            setVoiceStatus('idle');
          }
        } else {
          setVoiceStatus('idle');
        }
      })();
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(debounceTimer);
    };
  }, [
    voiceEnabled,
    isPlaying,
    isGenerating,
    safeLesson.id,
    safeLesson.language,
    safeStepIndex,
    voiceId,
    voiceQuality,
    fullStepNarration,
    stepDurationsMs,
    timeline.totalDrawMs,
    timeline.totalDurationMs,
    fetchTtsClip,
  ]);

  // Background prefetch next step narration for instant transitions
  useEffect(() => {
    if (!voiceEnabled || isGenerating) return;
    const nextStep = safeLesson.steps[safeStepIndex + 1];
    if (!nextStep) return;
    const timer = window.setTimeout(() => {
      void fetchTtsClip(nextStep.captionBeats.join(' '), safeLesson.language, voiceId, voiceQuality);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [voiceEnabled, isGenerating, safeLesson.steps, safeLesson.language, safeStepIndex, voiceId, voiceQuality, fetchTtsClip]);

  // ZERO-DEADLOCK auto-advance animation loop
  useEffect(() => {
    if (isGenerating) {
      lastFrameRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameRef.current === null) lastFrameRef.current = now;
      const rawDt = Math.min(80, now - lastFrameRef.current);
      lastFrameRef.current = now;
      const dt = rawDt * playbackSpeedRef.current;

      setClockSec((prev) => prev + rawDt / 1000);

      if (isPlaying) {
        const handle = playbackHandleRef.current;
        const expectedKey = `${safeLesson.id}:${safeStepIndex}:${voiceId}:${voiceQuality}:${fullStepNarration}`;
        const audioActive =
          voiceEnabled &&
          handle &&
          !handle.isPaused() &&
          !handle.isEnded() &&
          handle.getDuration() > 0.8 &&
          activeAudioKeyRef.current === expectedKey;

        setElapsedMs((prev) => {
          const next = audioActive && handle ? Math.round(handle.getCurrentTime() * 1000) : prev + dt;
          if (next >= effectiveDurationMs) {
            if (safeStepIndex < safeLesson.steps.length - 1) {
              activeAudioKeyRef.current = '';
              setStepIndex((s) => Math.min(safeLesson.steps.length - 1, s + 1));
              lastFrameRef.current = null;
              return 0;
            }
            setIsPlaying(false);
            if (recorderRef.current && recorderRef.current.state === 'recording') {
              recorderRef.current.stop();
            }
            return effectiveDurationMs;
          }
          return next;
        });
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
    };
  }, [
    isPlaying,
    isGenerating,
    voiceEnabled,
    voiceId,
    voiceQuality,
    effectiveDurationMs,
    safeStepIndex,
    safeLesson.id,
    safeLesson.steps.length,
    fullStepNarration,
  ]);

  const paintCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);

    drawGraphPaperBackground(ctx, rect.width, rect.height, boardTheme);

    const { scale, offsetX, offsetY } = fitSketchTransform(rect.width, rect.height);
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    for (const p of staticStrokes) {
      drawPrimitive(ctx, p, 1, clockSec, boardTheme);
    }

    const drawWindowMs = Math.max(timeline.totalDrawMs, effectiveDurationMs * 0.78);
    const drawRatio = drawWindowMs / Math.max(1, timeline.totalDrawMs);

    let activeNib: { p: (typeof timeline.entries)[number]['primitive']; prog: number } | null = null;
    for (const entry of timeline.entries) {
      const scaledStart = entry.startMs * drawRatio;
      const scaledEnd = entry.endMs * drawRatio;
      if (elapsedMs < scaledStart) continue;
      const raw = (elapsedMs - scaledStart) / Math.max(1, scaledEnd - scaledStart);
      const prog = raw >= 1 ? 1 : easeOutCubic(raw);
      drawPrimitive(ctx, entry.primitive, prog, clockSec, boardTheme);
      if (raw > 0 && raw < 1 && entry.primitive.kind !== 'label') {
        activeNib = { p: entry.primitive, prog };
      }
    }

    if (activeNib && isPlaying) {
      drawPenNib(ctx, activeNib.p, activeNib.prog);
    }

    ctx.restore();

    if (isExporting && activeCaption) {
      const boxH = 44;
      const pad = 12;
      ctx.fillStyle = boardTheme === 'dark' ? '#111827' : '#FDF5DC';
      ctx.strokeStyle = boardTheme === 'dark' ? '#38BDF8' : '#E8D9B0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(pad, rect.height - boxH - pad, rect.width - pad * 2, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = boardTheme === 'dark' ? '#F8FAFC' : '#1E293B';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '600 13px "Hind Siliguri", "Bricolage Grotesque", sans-serif';
      ctx.fillText(activeCaption, pad + 14, rect.height - boxH / 2 - pad, rect.width - pad * 2 - 28);
    }

    ctx.restore();
  }, [
    staticStrokes,
    timeline.entries,
    timeline.totalDrawMs,
    effectiveDurationMs,
    elapsedMs,
    isPlaying,
    isExporting,
    activeCaption,
    clockSec,
    boardTheme,
  ]);

  useEffect(() => {
    if (stageMode !== '3d') paintCanvas();
  }, [paintCanvas, stageMode]);

  useEffect(() => {
    const onResize = () => {
      if (stageMode !== '3d') paintCanvas();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [paintCanvas, stageMode]);

  const jumpToStep = useCallback(
    (nextIdx: number, startMs = 0) => {
      stopAudio();
      activeAudioKeyRef.current = '';
      const clamped = Math.max(0, Math.min(safeLesson.steps.length - 1, nextIdx));
      setStepIndex(clamped);
      setElapsedMs(startMs);
      setStepTotalMs(stepDurationsMs[clamped] ?? computeStepTimeline(safeLesson.steps[clamped]).totalDurationMs);
      setIsPlaying(true);
      lastFrameRef.current = null;
    },
    [stopAudio, safeLesson.steps, stepDurationsMs]
  );

  const handleScrubTimeline = (ratio: number) => {
    const targetMs = Math.max(0, Math.min(totalLessonMs, ratio * totalLessonMs));
    let acc = 0;
    for (let i = 0; i < stepDurationsMs.length; i++) {
      const seg = stepDurationsMs[i];
      if (targetMs <= acc + seg || i === stepDurationsMs.length - 1) {
        jumpToStep(i, Math.max(0, targetMs - acc));
        return;
      }
      acc += seg;
    }
  };

  const handleRestart = () => jumpToStep(0, 0);

  const handleTogglePlay = () => {
    if (!isPlaying && safeStepIndex === safeLesson.steps.length - 1 && elapsedMs >= effectiveDurationMs - 60) {
      handleRestart();
      return;
    }
    setIsPlaying((p) => {
      if (p) {
        playbackHandleRef.current?.pause();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      } else if (voiceEnabled && voiceStatus === 'blocked') {
        activeAudioKeyRef.current = '';
      }
      return !p;
    });
  };

  const handleUnblockAudio = () => {
    if (!voiceEnabled) setVoiceEnabled(true);
    if (playbackHandleRef.current && !playbackHandleRef.current.isEnded()) {
      playbackHandleRef.current.resume();
      setVoiceStatus('speaking');
    } else {
      activeAudioKeyRef.current = '';
      setIsPlaying(true);
      setVoiceStatus('loading');
    }
  };

  const handleExportVideo = () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined' || !('captureStream' in canvas)) return;
    if (isExporting && recorderRef.current) {
      recorderRef.current.stop();
      return;
    }
    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeLesson.id || 'restart-ai'}.webm`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setIsExporting(false);
      };
      recorderRef.current = recorder;
      setIsExporting(true);
      setStageMode('2d');
      handleRestart();
      recorder.start();
    } catch {
      setIsExporting(false);
    }
  };

  const activePersona = useMemo(() => getVoicePersona(voiceId), [voiceId]);

  const previewVoiceImmediately = useCallback(
    (targetVoice: VoiceId) => {
      const myGen = ++playGenRef.current;
      playbackHandleRef.current?.stop();
      playbackHandleRef.current = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      setVoiceStatus('loading');
      const textToSay =
        formatTextForNaturalSpeech(fullStepNarration, safeLesson.language) ||
        (safeLesson.language === 'bn'
          ? 'হ্যালো, আমি আপনার নতুন শিক্ষক। আজ আমরা সহজভাবে শিখবো।'
          : 'Hello, I am your teacher voice. Let us learn together.');
      void (async () => {
        const clip = await fetchTtsClip(textToSay, safeLesson.language, targetVoice, voiceQuality);
        if (playGenRef.current !== myGen) return;
        if (clip) {
          setVoiceProvider(clip.provider);
          try {
            const handle = await playPersonaAudio({
              base64: clip.base64,
              mimeType: clip.mimeType,
              voiceId: targetVoice,
              provider: clip.provider,
              playbackRate: playbackSpeedRef.current,
              onEnded: () => {
                if (playGenRef.current === myGen) setVoiceStatus('idle');
              },
            });
            if (playGenRef.current !== myGen) {
              handle.stop();
              return;
            }
            playbackHandleRef.current = handle;
            setVoiceStatus('speaking');
          } catch {
            if (playGenRef.current === myGen) setVoiceStatus('blocked');
          }
        } else {
          setVoiceStatus('idle');
        }
      })();
    },
    [fetchTtsClip, fullStepNarration, safeLesson.language, voiceQuality]
  );

  const handleSelectVoice = (nextId: VoiceId) => {
    setVoiceId(nextId);
    saveVoiceId(nextId);
    setVoiceEnabled(true);
    activeAudioKeyRef.current = '';
    stopAudio();
    window.dispatchEvent(new Event('restart-ai:voice-change'));
    if (!isPlaying) {
      previewVoiceImmediately(nextId);
    }
  };

  const handleSelectQuality = (nextQuality: VoiceQuality) => {
    setVoiceQuality(nextQuality);
    saveVoiceQuality(nextQuality);
    activeAudioKeyRef.current = '';
    stopAudio();
    window.dispatchEvent(new Event('restart-ai:voice-change'));
  };

  const voiceBadgeLabel = (() => {
    if (!voiceEnabled) return language === 'bn' ? 'কণ্ঠ বন্ধ' : 'Muted';
    if (voiceStatus === 'blocked') return language === 'bn' ? 'ট্যাপ করুন' : 'Tap audio';
    if (voiceStatus === 'loading') return language === 'bn' ? 'লোড হচ্ছে...' : 'Loading...';
    return getVoiceShortLabel(activePersona.id, language);
  })();

  const voiceTitle = geminiQuotaLimited
    ? language === 'bn'
      ? `${activePersona.nameBn} — ৫টি আলাদা কণ্ঠ টিউনিং সক্রিয় (স্টুডিও TTS ফ্রি কোটা ব্যস্ত)।`
      : `${activePersona.nameEn} — distinct persona tuning active (Studio TTS free quota busy).`
    : language === 'bn'
      ? `${activePersona.nameBn} — কণ্ঠ চালু/বন্ধ করুন`
      : `${activePersona.nameEn} — toggle narration voice`;

  return (
    <div className="relative flex flex-col gap-3">
      {/* Main Clean Visual-First Stage Frame */}
      <div className="overflow-hidden rounded-2xl border border-[#D8CEBB] bg-[#FBF8F1] shadow-[0_14px_40px_-24px_rgba(35,31,27,0.22)]">
        {/* Minimal Focused Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E4DAC7] bg-[#FBF8F1] px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {onGenerateSample && (
              <button
                type="button"
                onClick={() => {
                  setLibraryOpen((v) => !v);
                  setGuideOpen(false);
                }}
                aria-expanded={libraryOpen}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  libraryOpen
                    ? 'border-[#231F1B] bg-[#231F1B] text-[#FBF8F1]'
                    : 'border-[#D8CEBB] bg-[#F6F1E5] text-[#4E453B] hover:border-[#A6382C]/50 hover:text-[#231F1B]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{language === 'bn' ? 'লেসন' : 'Lessons'}</span>
              </button>
            )}
            <div className="min-w-0">
              <h1 className="truncate font-display text-sm sm:text-base font-bold text-[#231F1B]">
                {safeLesson.title}
              </h1>
              <p className="hidden sm:flex items-center gap-1.5 truncate text-[11px] text-[#7A6F5E]">
                <span className="truncate">{safeLesson.subjectTag} · {currentStep.stepTitle}</span>
                {safeLesson.sourceUrl && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a
                      href={safeLesson.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 font-medium text-[#2D6E4E] underline decoration-[#2D6E4E]/40 underline-offset-2 hover:text-[#1E4F37]"
                    >
                      {safeLesson.sourceUrl.includes('wikipedia.org')
                        ? language === 'bn'
                          ? 'তথ্যসূত্র: Wikipedia'
                          : 'Source: Wikipedia'
                        : language === 'bn'
                          ? 'তথ্যসূত্র'
                          : 'Source'}
                    </a>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Focal 2D / 3D / Split Switcher */}
          <div className="flex items-center rounded-lg border border-[#D8CEBB] bg-[#ECE5D5] p-0.5 text-xs font-semibold">
            {(
              [
                { id: 'split', icon: Columns2, bn: 'স্প্লিট', en: 'Split' },
                { id: '2d', icon: PenTool, bn: '২ডি বোর্ড', en: '2D' },
                { id: '3d', icon: Box, bn: '৩ডি সিন', en: '3D' },
              ] as const
            ).map(({ id, icon: Icon, bn, en }) => {
              const active = stageMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setStageMode(id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 transition-all whitespace-nowrap ${
                    active
                      ? 'bg-[#231F1B] text-[#FBF8F1] shadow-sm'
                      : 'text-[#5A5043] hover:text-[#231F1B]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{language === 'bn' ? bn : en}</span>
                </button>
              );
            })}
          </div>

          {/* Quiet Right Utility Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setBoardTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              title={boardTheme === 'light' ? 'Dark Blueprint Board' : 'Warm Paper Board'}
              aria-label="Toggle 2D board theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8CEBB] bg-[#FBF8F1] text-[#5A5043] hover:border-[#A6382C]/50 hover:text-[#A6382C] transition-colors"
            >
              {boardTheme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setShowCaptions((v) => !v)}
              aria-label="Toggle captions"
              className={`h-8 rounded-lg px-2 text-[11px] font-bold transition-colors ${
                showCaptions
                  ? 'border border-[#A6382C]/40 bg-[#A6382C]/10 text-[#A6382C]'
                  : 'border border-[#D8CEBB] bg-[#FBF8F1] text-[#8E8372]'
              }`}
            >
              CC
            </button>

            <div ref={voiceMenuRef} data-active-voice={voiceId} data-voice-provider={voiceProvider || 'none'} className="relative flex items-center">
              <button
                type="button"
                title={voiceTitle}
                onClick={() => {
                  if (voiceStatus === 'blocked') {
                    handleUnblockAudio();
                    return;
                  }
                  setVoiceEnabled((v) => {
                    const next = !v;
                    if (!next) stopAudio();
                    else activeAudioKeyRef.current = '';
                    return next;
                  });
                }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-l-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  !voiceEnabled
                    ? 'border border-[#D8CEBB] bg-[#FBF8F1] text-[#8E8372]'
                    : voiceStatus === 'blocked'
                      ? 'bg-[#A6382C] text-[#FBF8F1]'
                      : 'border border-[#2D6E4E]/35 bg-[#E6EFEA] text-[#2D6E4E]'
                }`}
              >
                {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                <span className="hidden md:inline">{voiceBadgeLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setVoiceMenuOpen((v) => !v)}
                aria-label={language === 'bn' ? 'কণ্ঠ নির্বাচন করুন' : 'Choose voice'}
                aria-expanded={voiceMenuOpen}
                className={`inline-flex h-8 w-7 items-center justify-center rounded-r-lg border-y border-r transition-colors ${
                  !voiceEnabled
                    ? 'border-[#D8CEBB] bg-[#FBF8F1] text-[#8E8372] hover:text-[#231F1B]'
                    : 'border-[#2D6E4E]/35 bg-[#E6EFEA] text-[#2D6E4E] hover:bg-[#D6E6DD]'
                }`}
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {voiceMenuOpen && (
                <div className="absolute right-0 top-10 z-40 w-[280px] rounded-xl border border-[#D8CEBB] bg-[#FBF8F1] p-3 shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#E4DAC7] pb-2">
                    <span className="text-xs font-bold text-[#231F1B]">
                      {language === 'bn' ? 'শিক্ষকের কণ্ঠ বাছাই করুন' : 'Choose Teacher Voice'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setVoiceMenuOpen(false)}
                      aria-label="Close voice menu"
                      className="rounded p-0.5 text-[#7A6F5E] hover:text-[#231F1B]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2 flex gap-1 rounded-lg bg-[#ECE5D5] p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => handleSelectQuality('studio')}
                      className={`flex-1 rounded-md py-1 transition-colors ${
                        voiceQuality === 'studio' ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#5A5043] hover:text-[#231F1B]'
                      }`}
                    >
                      {language === 'bn' ? 'স্টুডিও কণ্ঠ' : 'Studio'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectQuality('lite')}
                      className={`flex-1 rounded-md py-1 transition-colors ${
                        voiceQuality === 'lite' ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#5A5043] hover:text-[#231F1B]'
                      }`}
                    >
                      {language === 'bn' ? 'দ্রুত কণ্ঠ' : 'Fast'}
                    </button>
                  </div>

                  <div className="mt-2 space-y-1">
                    {VOICE_PERSONAS.map((persona) => {
                      const active = persona.id === voiceId;
                      return (
                        <button
                          key={persona.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            handleSelectVoice(persona.id);
                          }}
                          className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'border border-[#A6382C]/40 bg-[#A6382C]/10'
                              : 'border border-transparent hover:bg-[#F1EAE0]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#231F1B]">
                              {language === 'bn' ? persona.nameBn : persona.nameEn}
                            </p>
                            <p className="text-[11px] text-[#6F6556]">
                              {language === 'bn' ? persona.toneBn : persona.toneEn}
                            </p>
                          </div>
                          {active && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A6382C]" />}
                        </button>
                      );
                    })}
                  </div>

                  {geminiQuotaLimited && (
                    <p className="mt-2.5 rounded-lg border border-[#D4B876] bg-[#F5EACF] px-2.5 py-2 text-[11px] leading-relaxed text-[#5C4312]">
                      {language === 'bn'
                        ? 'প্রতিটি শিক্ষকের জন্য আলাদা পিচ ও টোন টিউনিং সক্রিয় আছে। স্টুডিও কণ্ঠের ফ্রি কোটা রিসেট হলে স্বয়ংক্রিয়ভাবে অরিজিনাল AI কণ্ঠ চালু হবে।'
                        : 'Distinct pitch & tone shaping is active for every teacher voice while Studio TTS free quota is busy.'}
                    </p>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setGuideOpen((v) => !v);
                setLibraryOpen(false);
              }}
              aria-expanded={guideOpen}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                guideOpen
                  ? 'border-[#A6382C] bg-[#A6382C] text-[#FBF8F1]'
                  : 'border-[#D8CEBB] bg-[#F6F1E5] text-[#4E453B] hover:border-[#A6382C]/50 hover:text-[#231F1B]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{language === 'bn' ? 'ব্যাখ্যা ও নোট' : 'Notes'}</span>
            </button>
          </div>
        </div>

        {/* MASSIVE Full-Width 2D + 3D Interactive Stage */}
        <div className="relative bg-[#F6F1E5]/70 p-3 sm:p-4">
          {stageMode === '2d' && (
            <div className="overflow-hidden rounded-xl border border-[#CFC5B0] bg-[#FDFBF6] shadow-sm">
              <canvas
                ref={canvasRef}
                onClick={voiceStatus === 'blocked' ? handleUnblockAudio : undefined}
                className="block h-[360px] sm:h-[460px] lg:h-[520px] w-full"
                aria-label={safeLesson.title}
              />
            </div>
          )}

          {stageMode === '3d' && (
            currentStep.scene3d ? (
              <DynamicMini3D
                scene={currentStep.scene3d}
                isPlaying={isPlaying}
                className="h-[360px] sm:h-[460px] lg:h-[520px] rounded-xl border border-[#231F1B]/25 shadow-sm"
              />
            ) : (
              <div className="flex h-[360px] sm:h-[460px] lg:h-[520px] items-center justify-center rounded-xl border border-[#D8CEBB] bg-[#ECE5D5] text-sm text-[#7A6F5E]">
                {language === 'bn' ? 'এই ধাপের ৩ডি সিন নেই।' : 'No 3D scene for this step.'}
              </div>
            )
          )}

          {stageMode === 'split' && (
            <div className="grid gap-3 lg:grid-cols-12">
              <div className="min-w-0 overflow-hidden rounded-xl border border-[#CFC5B0] bg-[#FDFBF6] shadow-sm lg:col-span-6">
                <canvas
                  ref={canvasRef}
                  onClick={voiceStatus === 'blocked' ? handleUnblockAudio : undefined}
                  className="block h-[320px] sm:h-[420px] lg:h-[490px] w-full"
                  aria-label={safeLesson.title}
                />
              </div>
              <div className="min-w-0 lg:col-span-6">
                {currentStep.scene3d ? (
                  <DynamicMini3D
                    scene={currentStep.scene3d}
                    isPlaying={isPlaying}
                    className="h-[320px] sm:h-[420px] lg:h-[490px] rounded-xl border border-[#231F1B]/25 shadow-sm"
                  />
                ) : (
                  <div className="flex h-[320px] sm:h-[420px] lg:h-[490px] items-center justify-center rounded-xl border border-[#D8CEBB] bg-[#ECE5D5] px-4 text-center text-sm text-[#7A6F5E]">
                    {language === 'bn' ? 'এই ধাপে ৩ডি ভিউ নেই।' : 'No 3D view attached.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {isGenerating && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#FBF8F1]/92 px-4 text-center backdrop-blur-[2px]">
              <Loader2 className="h-8 w-8 animate-spin text-[#A6382C]" />
              <p className="text-sm font-semibold text-[#231F1B]">
                {language === 'bn'
                  ? 'RESTART AI শিক্ষকের মতো ২ডি চিত্র ও ৩ডি লেসন তৈরি করছে...'
                  : 'RESTART AI is preparing your 2D sketch & 3D classroom lesson...'}
              </p>
            </div>
          )}

          {/* On-Demand Slide-Over Lesson Library Drawer (Left) */}
          {libraryOpen && onGenerateSample && (
            <aside
              aria-label={language === 'bn' ? 'লেসন তালিকা' : 'Lesson Library'}
              className="absolute inset-y-3 left-3 z-30 flex w-[280px] max-w-[85%] flex-col overflow-hidden rounded-xl border border-[#C6B9A0] bg-[#FBF8F1] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E4DAC7] px-3.5 py-2.5">
                <span className="text-xs font-bold text-[#231F1B]">
                  {language === 'bn' ? 'লেসন তালিকা' : 'Lesson Library'}
                </span>
                <button
                  type="button"
                  onClick={() => setLibraryOpen(false)}
                  aria-label="Close lesson library"
                  className="rounded-md p-1 text-[#63594B] hover:bg-[#ECE5D5]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
                {sampleLessons.map((s) => {
                  const active = s.id === safeLesson.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onGenerateSample(s);
                        setLibraryOpen(false);
                      }}
                      className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-[#A6382C]/50 bg-[#A6382C]/8 text-[#231F1B]'
                          : 'border-[#E4DAC7] bg-[#F6F1E5] text-[#4E453B] hover:border-[#C6B9A0]'
                      }`}
                    >
                      <p className="line-clamp-2 text-xs font-semibold leading-snug">{s.question}</p>
                      <p className="mt-0.5 truncate text-[11px] text-[#7A6F5E]">{s.subjectTag}</p>
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          {/* On-Demand Slide-Over Teacher Guide Drawer (Right) */}
          {guideOpen && (
            <aside
              aria-label={language === 'bn' ? 'ব্যাখ্যা ও নোট' : 'Details and Notes'}
              className="absolute inset-y-3 right-3 z-30 flex w-[320px] max-w-[90%] flex-col overflow-hidden rounded-xl border border-[#C6B9A0] bg-[#FBF8F1] shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#E4DAC7] px-3 py-2">
                <div className="flex flex-1 items-center gap-1 rounded-lg bg-[#ECE5D5] p-0.5 text-xs font-semibold">
                  {(
                    [
                      { id: 'concept', icon: BookOpen, bn: 'ব্যাখ্যা', en: 'Details' },
                      { id: 'scenes', icon: Layers, bn: 'ধাপ', en: 'Steps' },
                      { id: 'notes', icon: FileText, bn: 'নোট', en: 'Notes' },
                    ] as const
                  ).map(({ id, icon: Icon, bn, en }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setInspectorTab(id)}
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 whitespace-nowrap ${
                        inspectorTab === id
                          ? 'bg-[#FBF8F1] text-[#A6382C] shadow-sm'
                          : 'text-[#63594B] hover:text-[#231F1B]'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{language === 'bn' ? bn : en}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  aria-label="Close notes drawer"
                  className="rounded-md p-1 text-[#63594B] hover:bg-[#ECE5D5]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
                {inspectorTab === 'concept' && (
                  <>
                    {currentStep.keyConcept && (
                      <div className="rounded-xl border border-[#A6382C]/25 bg-[#A6382C]/6 p-3">
                        <p className="text-[11px] font-bold text-[#A6382C]">
                          {language === 'bn' ? 'মূল ধারণা' : 'Key concept'}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold leading-snug text-[#231F1B]">
                          {currentStep.keyConcept}
                        </p>
                      </div>
                    )}

                    <div className="rounded-xl border border-[#E4DAC7] bg-[#F6F1E5] p-3">
                      <p className="text-[11px] font-bold text-[#7A6F5E]">
                        {language === 'bn' ? 'শিক্ষকের ব্যাখ্যা' : 'Teacher explanation'}
                      </p>
                      <p className="mt-1 text-[13px] leading-relaxed text-[#383129]">
                        {currentStep.detailText || currentStep.noteText || fullStepNarration}
                      </p>
                    </div>

                    {currentStep.formula && (
                      <div className="rounded-xl border border-[#C6B9A0] bg-[#ECE5D5] px-3 py-2 text-center font-mono text-sm font-bold text-[#231F1B]">
                        {currentStep.formula}
                      </div>
                    )}

                    {currentStep.exampleText && (
                      <div className="rounded-xl border border-[#2D6E4E]/25 bg-[#E6EFEA]/70 p-3">
                        <p className="text-[11px] font-bold text-[#2D6E4E]">
                          {language === 'bn' ? 'বাস্তব উদাহরণ' : 'Real example'}
                        </p>
                        <p className="mt-0.5 text-[13px] leading-relaxed text-[#253B30]">
                          {currentStep.exampleText}
                        </p>
                      </div>
                    )}

                    {currentStep.teacherTip && (
                      <div className="flex items-start gap-2 rounded-xl border border-[#D4B876] bg-[#F5EACF] p-3">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#9B6D16]" />
                        <p className="text-[13px] leading-relaxed text-[#3D2E10]">
                          {currentStep.teacherTip}
                        </p>
                      </div>
                    )}
                  </>
                )}

                {inspectorTab === 'scenes' && (
                  <div className="space-y-1.5">
                    {safeLesson.steps.map((s, idx) => {
                      const active = idx === safeStepIndex;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => jumpToStep(idx, 0)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border p-2.5 text-left transition-colors ${
                            active
                              ? 'border-[#A6382C]/50 bg-[#A6382C]/8'
                              : 'border-[#E4DAC7] bg-[#F6F1E5] hover:border-[#C6B9A0]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                                active ? 'bg-[#231F1B] text-[#FBF8F1]' : 'bg-[#ECE5D5] text-[#63594B]'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#231F1B]">{s.stepTitle}</p>
                              <p className="truncate text-[11px] text-[#7A6F5E]">{s.captionBeats[0]}</p>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] text-[#7A6F5E] tabular-nums">
                            {formatTimecode(stepDurationsMs[idx] ?? 7000)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {inspectorTab === 'notes' && (
                  <div className="space-y-3 text-xs leading-relaxed text-[#383129]">
                    <pre className="whitespace-pre-wrap rounded-xl border border-[#E4DAC7] bg-[#F6F1E5] p-3 font-sans text-xs leading-relaxed text-[#383129]">
                      {markdownText}
                    </pre>
                    {safeLesson.flashcards.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-[#A6382C]">
                          {language === 'bn' ? 'দ্রুত ফ্ল্যাশকার্ড' : 'Flashcards'}
                        </p>
                        {safeLesson.flashcards.map((fc, i) => (
                          <div key={i} className="rounded-lg border border-[#E4DAC7] bg-[#F6F1E5] p-2.5">
                            <p className="font-semibold text-[#231F1B]">{fc.front}</p>
                            <p className="mt-0.5 text-[#63594B]">{fc.back}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>

        {/* Clean Single-Line Subtitle Bar + Integrated Progress Line */}
        {showCaptions && (
          <div className="border-t border-[#E4DAC7] bg-[#F5EACF]/85">
            <div className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-[#231F1B]">
              <p className="min-w-0 flex-1 leading-snug font-medium">{activeCaption}</p>
              <span className="shrink-0 text-xs font-semibold text-[#7A6F5E] tabular-nums">
                {language === 'bn'
                  ? `ধাপ ${safeStepIndex + 1}/${safeLesson.steps.length}`
                  : `Step ${safeStepIndex + 1}/${safeLesson.steps.length}`}
              </span>
            </div>
            <button
              type="button"
              aria-label="Scrub timeline"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width > 0) handleScrubTimeline((e.clientX - rect.left) / rect.width);
              }}
              className="block h-1.5 w-full bg-[#E5D5AE] text-left"
            >
              <span
                className="block h-full bg-[#A6382C] transition-[width] duration-75"
                style={{ width: `${Math.max(2, Math.round(globalPlayheadRatio * 100))}%` }}
              />
            </button>
          </div>
        )}

        {/* Calm, Compact Single-Row Playback Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E4DAC7] bg-[#FBF8F1] px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeStepIndex === 0}
              onClick={() => jumpToStep(safeStepIndex - 1)}
              aria-label="Previous step"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8CEBB] bg-[#F6F1E5] text-[#4E453B] hover:border-[#A6382C] disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#231F1B] px-3.5 text-xs font-semibold text-[#FBF8F1] hover:bg-[#3A332C] whitespace-nowrap"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5 text-[#F5C77E]" /> : <Play className="h-3.5 w-3.5 text-[#F5C77E]" />}
              <span>{isPlaying ? (language === 'bn' ? 'থামাই' : 'Pause') : language === 'bn' ? 'চালান' : 'Play'}</span>
            </button>

            <button
              type="button"
              disabled={safeStepIndex >= safeLesson.steps.length - 1}
              onClick={() => jumpToStep(safeStepIndex + 1)}
              aria-label="Next step"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8CEBB] bg-[#F6F1E5] text-[#4E453B] hover:border-[#A6382C] disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <span className="ml-1.5 font-mono text-xs font-semibold text-[#6F6556] tabular-nums">
              {formatTimecode(globalCurrentMs)} / {formatTimecode(totalLessonMs)}
            </span>
          </div>

          {/* Clean Numbered Step Jump Strip */}
          <div className="flex items-center gap-1">
            {safeLesson.steps.map((s, idx) => {
              const active = idx === safeStepIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => jumpToStep(idx, 0)}
                  title={`${idx + 1}. ${s.stepTitle}`}
                  aria-label={`${idx + 1}. ${s.stepTitle}`}
                  className={`h-7 min-w-[28px] rounded-md px-2 text-xs font-semibold transition-colors tabular-nums ${
                    active
                      ? 'bg-[#A6382C] text-[#FBF8F1]'
                      : 'bg-[#ECE5D5] text-[#5A5043] hover:bg-[#DFD5C0] hover:text-[#231F1B]'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="hidden sm:flex items-center rounded-lg border border-[#E4DAC7] bg-[#F6F1E5] p-0.5 text-[11px] font-semibold">
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`rounded-md px-2 py-0.5 transition-colors tabular-nums ${
                    playbackSpeed === spd ? 'bg-[#231F1B] text-[#FBF8F1]' : 'text-[#63594B] hover:text-[#231F1B]'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportVideo}
              title={language === 'bn' ? 'ভিডিও সেভ করুন' : 'Export video'}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                isExporting
                  ? 'border-[#A6382C] bg-[#A6382C] text-[#FBF8F1]'
                  : 'border-[#D8CEBB] bg-[#F6F1E5] text-[#4E453B] hover:border-[#A6382C] hover:text-[#A6382C]'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {isExporting ? (language === 'bn' ? 'সেভ হচ্ছে...' : 'Saving...') : language === 'bn' ? 'সেভ' : 'Save'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleRestart}
              title={language === 'bn' ? 'শুরু থেকে' : 'Restart'}
              aria-label={language === 'bn' ? 'শুরু থেকে' : 'Restart'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8CEBB] bg-[#F6F1E5] text-[#4E453B] hover:border-[#A6382C] hover:text-[#A6382C]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

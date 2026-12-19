import { getVoicePersona, type VoiceId } from './voicePersonas';

/**
 * Pure PCM granular overlap-add pitch shifter (preserves original speaking tempo
 * while shifting pitch cleanly down for male teacher voices or up for bright voices).
 * Zero external dependencies — works identically across desktop & mobile browsers.
 */
export function shiftChannelPitchOLA(input: Float32Array, pitchRatio: number): Float32Array {
  const len = input.length;
  if (len < 1024 || Math.abs(pitchRatio - 1) < 0.01) {
    return input;
  }

  const out = new Float32Array(len);
  const grainSize = 1536;
  const hopOut = grainSize >> 2; // 75% overlap for smooth natural voice
  const half = grainSize / 2;

  // Precompute Hann window
  const win = new Float32Array(grainSize);
  for (let i = 0; i < grainSize; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (grainSize - 1)));
  }

  const norm = new Float32Array(len);
  for (let outPos = 0; outPos < len - grainSize; outPos += hopOut) {
    // Center read position tracks original timeline so speaking speed stays natural
    const readCenter = outPos + half;
    const readStart = readCenter - half * pitchRatio;
    for (let i = 0; i < grainSize; i++) {
      const srcIdx = readStart + i * pitchRatio;
      if (srcIdx < 0 || srcIdx >= len - 1) continue;
      const i0 = Math.floor(srcIdx);
      const frac = srcIdx - i0;
      const sample = input[i0] * (1 - frac) + input[i0 + 1] * frac;
      const w = win[i];
      const dst = outPos + i;
      out[dst] += sample * w;
      norm[dst] += w;
    }
  }

  for (let i = 0; i < len; i++) {
    out[i] = norm[i] > 1e-4 ? out[i] / norm[i] : input[i];
  }
  return out;
}

export interface ShapedPlaybackHandle {
  stop: () => void;
  pause: () => void;
  resume: () => void;
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  isPaused: () => boolean;
  isEnded: () => boolean;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

/**
 * Decodes a base64 audio clip and plays it either untouched (for real Gemini 3.8 Studio voices)
 * or shaped through our tempo-preserving OLA pitch shifter + 3-band formant EQ (for standard
 * fallback MP3 so all 5 Bengali teacher personas sound genuinely distinct).
 */
export async function playPersonaAudio(opts: {
  base64: string;
  mimeType: string;
  voiceId: VoiceId;
  provider: 'gemini' | 'standard';
  playbackRate: number;
  onEnded?: () => void;
  onMetadata?: (durationSec: number) => void;
  signal?: AbortSignal;
}): Promise<ShapedPlaybackHandle> {
  const { base64, mimeType, voiceId, provider, playbackRate, onEnded, onMetadata, signal } = opts;
  const persona = getVoicePersona(voiceId);

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  // Use Web Audio DSP shaping for standard fallback so every teacher persona sounds unmistakable
  const ctx = provider === 'standard' ? getAudioContext() : null;
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const rawBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
      if (signal?.aborted) {
        throw new Error('aborted');
      }

      const pitchRatio = Math.pow(2, persona.acoustic.pitchSemitones / 12);
      const shapedBuffer = ctx.createBuffer(rawBuffer.numberOfChannels, rawBuffer.length, rawBuffer.sampleRate);
      for (let ch = 0; ch < rawBuffer.numberOfChannels; ch++) {
        const srcData = rawBuffer.getChannelData(ch);
        const pitched = shiftChannelPitchOLA(srcData, pitchRatio);
        shapedBuffer.getChannelData(ch).set(pitched);
      }

      const effectiveRate = Math.max(0.7, Math.min(1.8, playbackRate * persona.acoustic.fallbackRate));
      const realDurationSec = shapedBuffer.duration / effectiveRate;
      onMetadata?.(realDurationSec);

      const source = ctx.createBufferSource();
      source.buffer = shapedBuffer;
      source.playbackRate.value = effectiveRate;

      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = 230;
      lowShelf.gain.value = persona.acoustic.lowShelfDb;

      const midPeak = ctx.createBiquadFilter();
      midPeak.type = 'peaking';
      midPeak.frequency.value = persona.acoustic.midPeakHz;
      midPeak.Q.value = 1.0;
      midPeak.gain.value = persona.acoustic.midPeakDb;

      const highShelf = ctx.createBiquadFilter();
      highShelf.type = 'highshelf';
      highShelf.frequency.value = 4600;
      highShelf.gain.value = persona.acoustic.highShelfDb;

      const gain = ctx.createGain();
      gain.gain.value = 1.05;

      source.connect(lowShelf);
      lowShelf.connect(midPeak);
      midPeak.connect(highShelf);
      highShelf.connect(gain);
      gain.connect(ctx.destination);

      let startedAt = ctx.currentTime;
      let offsetSec = 0;
      let paused = false;
      let ended = false;
      let currentSource: AudioBufferSourceNode | null = source;

      const wireOnEnded = (node: AudioBufferSourceNode) => {
        node.onended = () => {
          if (currentSource === node && !paused && !ended) {
            ended = true;
            onEnded?.();
          }
        };
      };
      wireOnEnded(source);
      source.start(0, 0);

      const handle: ShapedPlaybackHandle = {
        stop: () => {
          ended = true;
          paused = false;
          try {
            currentSource?.stop();
            currentSource?.disconnect();
          } catch {
            // already stopped
          }
          currentSource = null;
        },
        pause: () => {
          if (paused || ended || !currentSource) return;
          paused = true;
          offsetSec = Math.min(shapedBuffer.duration, offsetSec + (ctx.currentTime - startedAt) * effectiveRate);
          try {
            currentSource.stop();
            currentSource.disconnect();
          } catch {
            // ignore
          }
          currentSource = null;
        },
        resume: () => {
          if (!paused || ended) return;
          void ctx.resume();
          const next = ctx.createBufferSource();
          next.buffer = shapedBuffer;
          next.playbackRate.value = effectiveRate;
          next.connect(lowShelf);
          currentSource = next;
          paused = false;
          startedAt = ctx.currentTime;
          wireOnEnded(next);
          next.start(0, Math.min(offsetSec, Math.max(0, shapedBuffer.duration - 0.05)));
        },
        setPlaybackRate: (rate: number) => {
          if (currentSource) {
            currentSource.playbackRate.value = Math.max(0.7, Math.min(1.8, rate * persona.acoustic.fallbackRate));
          }
        },
        getCurrentTime: () => {
          if (ended) return realDurationSec;
          if (paused) return offsetSec / effectiveRate;
          return Math.min(realDurationSec, (offsetSec + (ctx.currentTime - startedAt) * effectiveRate) / effectiveRate);
        },
        getDuration: () => realDurationSec,
        isPaused: () => paused,
        isEnded: () => ended,
      };
      return handle;
    } catch {
      // Fall back smoothly to HTMLAudioElement if decoding/autoplay blocked
    }
  }

  // Native HTMLAudioElement path (used for authentic Gemini 3.8 Studio voices & fallback safety)
  const blobUrl = URL.createObjectURL(new Blob([bytes], { type: mimeType || 'audio/mpeg' }));
  const el = new Audio(blobUrl);
  el.playbackRate = provider === 'gemini' ? playbackRate : Math.max(0.75, Math.min(1.4, playbackRate * persona.acoustic.fallbackRate));
  if (provider === 'standard') {
    const htmlWithPitch = el as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean };
    htmlWithPitch.preservesPitch = false;
    htmlWithPitch.webkitPreservesPitch = false;
  }

  let ended = false;
  el.onloadedmetadata = () => {
    if (Number.isFinite(el.duration) && el.duration > 0.3) {
      onMetadata?.(el.duration);
    }
  };
  el.onended = () => {
    ended = true;
    onEnded?.();
  };

  try {
    await el.play();
  } catch (err) {
    URL.revokeObjectURL(blobUrl);
    throw err;
  }

  return {
    stop: () => {
      ended = true;
      el.pause();
      el.src = '';
      URL.revokeObjectURL(blobUrl);
    },
    pause: () => el.pause(),
    resume: () => {
      void el.play().catch(() => {});
    },
    setPlaybackRate: (rate: number) => {
      el.playbackRate = provider === 'gemini' ? rate : Math.max(0.75, Math.min(1.4, rate * persona.acoustic.fallbackRate));
    },
    getCurrentTime: () => el.currentTime,
    getDuration: () => (Number.isFinite(el.duration) ? el.duration : 0),
    isPaused: () => el.paused,
    isEnded: () => ended || el.ended,
  };
}

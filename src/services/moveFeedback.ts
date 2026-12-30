export interface LiveMoveFeedbackOptions {
  isOpponent?: boolean;
  isCheck?: boolean;
  isGameOver?: boolean;
}

type WebkitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

let audioCtx: AudioContext | null = null;
let silentBufferUnlocked = false;
let listenersInstalled = false;

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ??
    (window as WebkitWindow).webkitAudioContext ??
    null
  );
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = getAudioContextClass();
  if (!AudioContextClass) return null;
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new AudioContextClass();
    silentBufferUnlocked = false;
  }
  return audioCtx;
}

function scheduleTone(
  ctx: AudioContext,
  frequencyHz: number,
  startTime: number,
  durationSec: number,
  peakGain: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequencyHz, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.01);
}

/**
 * Lazily creates/resumes the shared Web Audio context inside a user gesture
 * and plays a 1-frame silent buffer so later asynchronous AI or WebRTC move
 * events can beep reliably on mobile and desktop browsers.
 */
export function unlockMoveFeedback(): void {
  if (typeof window === 'undefined') return;
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    if (!silentBufferUnlocked) {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      silentBufferUnlocked = true;
    }
  } catch {
    // Never let audio unlock restrictions disrupt gameplay
  }
}

/**
 * Attaches passive gesture listeners to unlock Web Audio before incoming
 * AI sparring replies or live friend moves arrive.
 */
export function initMoveFeedbackUnlock(): () => void {
  if (typeof window === 'undefined' || listenersInstalled) {
    return () => {};
  }

  listenersInstalled = true;
  const handleGesture = () => {
    unlockMoveFeedback();
  };

  const options: AddEventListenerOptions = { passive: true };
  window.addEventListener('pointerdown', handleGesture, options);
  window.addEventListener('touchstart', handleGesture, options);
  window.addEventListener('click', handleGesture, options);
  window.addEventListener('keydown', handleGesture, options);

  return () => {
    listenersInstalled = false;
    window.removeEventListener('pointerdown', handleGesture);
    window.removeEventListener('touchstart', handleGesture);
    window.removeEventListener('click', handleGesture);
    window.removeEventListener('keydown', handleGesture);
  };
}

/**
 * Plays a crisp synthesized beep (computer & phone) and triggers haptic
 * vibration (phones supporting the Vibration API) after a move in either
 * solo AI sparring or live friend matches.
 */
export function playLiveMoveFeedback(
  options: LiveMoveFeedbackOptions = {},
): void {
  const { isOpponent = false, isCheck = false, isGameOver = false } = options;

  // 1. Haptic vibration on phones supporting navigator.vibrate
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      const hasActivation =
        !('userActivation' in navigator) ||
        navigator.userActivation.hasBeenActive;
      if (hasActivation) {
        navigator.vibrate(isCheck || isGameOver ? [60, 40, 90] : 65);
      }
    }
  } catch {
    // Safely degrade to beep-only when vibration is unsupported or blocked
  }

  // 2. Synthesized Web Audio beep on computer & phone
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    const fireTones = () => {
      try {
        const now = ctx.currentTime;
        if (isCheck || isGameOver) {
          scheduleTone(ctx, 784, now, 0.075, 0.26);
          scheduleTone(ctx, 988, now + 0.085, 0.115, 0.28);
        } else if (isOpponent) {
          scheduleTone(ctx, 784, now, 0.105, 0.26);
        } else {
          scheduleTone(ctx, 660, now, 0.09, 0.23);
        }
      } catch {
        // Ignore scheduling errors if audio context closed mid-resume
      }
    };

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          fireTones();
        })
        .catch(() => {});
    } else {
      fireTones();
    }
  } catch {
    // Never let audio playback errors disrupt move state updates
  }
}

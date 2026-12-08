/**
 * Web Audio API Repeating Alarm Chime & Device Vibration Engine
 * Honestly reports browser autoplay & vibration capabilities without faking playback.
 */

let sharedAudioCtx: AudioContext | null = null;
let ringIntervalId: ReturnType<typeof setInterval> | null = null;
let vibrateIntervalId: ReturnType<typeof setInterval> | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export function supportsVibration(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
  return isMobileDevice;
}

export function isAudioUnlocked(): boolean {
  return sharedAudioCtx != null && sharedAudioCtx.state === 'running';
}

/**
 * Unlocks browser audio playback inside any user click/tap/keypress gesture.
 */
export async function unlockAlarmAudio(): Promise<boolean> {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

/**
 * Registers one-time passive unlock listeners so regular interactions warm up Web Audio
 * before a scheduled alarm needs to chime.
 */
export function registerPassiveAudioUnlock(): () => void {
  if (typeof window === 'undefined') return () => {};
  const unlock = () => {
    unlockAlarmAudio().catch(() => {});
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
}

/**
 * Plays a crisp, recognizable 3-note chime (C5 -> E5 -> G5).
 * Returns true only if the AudioContext is actually running.
 */
function playSingleChimePattern(): boolean {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  if (ctx.state !== 'running') {
    return false;
  }

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99]; // C5, E5, G5

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.16);

    gain.gain.setValueAtTime(0.001, now + idx * 0.16);
    gain.gain.exponentialRampToValueAtTime(0.28, now + idx * 0.16 + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.44);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + idx * 0.16);
    osc.stop(now + idx * 0.16 + 0.46);
  });

  return true;
}

/**
 * Starts repeating alarm chime and device vibration until stopAlarmRing() is called.
 * Honestly flags `audioBlocked` when the browser blocks playback due to autoplay policy.
 */
export async function startAlarmRing(
  enableSound = true,
  enableVibration = true
): Promise<{
  audioStarted: boolean;
  audioBlocked: boolean;
  vibrationStarted: boolean;
  vibrationSupported: boolean;
}> {
  stopAlarmRing();

  let audioStarted = false;
  let audioBlocked = false;
  let vibrationStarted = false;
  const vibrationSupported = supportsVibration();

  if (enableSound) {
    try {
      const ctx = getOrCreateAudioContext();
      if (ctx && ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      audioStarted = playSingleChimePattern();
      audioBlocked = !audioStarted;

      ringIntervalId = setInterval(() => {
        playSingleChimePattern();
      }, 1750);
    } catch {
      audioStarted = false;
      audioBlocked = true;
    }
  }

  if (enableVibration && vibrationSupported) {
    try {
      const ok = navigator.vibrate([400, 180, 400, 500]);
      if (ok !== false) {
        vibrateIntervalId = setInterval(() => {
          navigator.vibrate([400, 180, 400, 500]);
        }, 1750);
        vibrationStarted = true;
      }
    } catch {
      vibrationStarted = false;
    }
  }

  return {
    audioStarted,
    audioBlocked,
    vibrationStarted,
    vibrationSupported,
  };
}

/**
 * Stops repeating alarm chime and device vibration immediately.
 */
export function stopAlarmRing(): void {
  if (ringIntervalId) {
    clearInterval(ringIntervalId);
    ringIntervalId = null;
  }
  if (vibrateIntervalId) {
    clearInterval(vibrateIntervalId);
    vibrateIntervalId = null;
  }
  if (supportsVibration()) {
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore cleanup errors
    }
  }
}

// Synthesized call ringtones & chimes using Web Audio API (no external audio assets required)

let audioCtx = null;
let ringInterval = null;
let activeNodes = [];

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
};

const playTone = (frequencies, durationMs, gainValue = 0.05, delayMs = 0) => {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const startAt = ctx.currentTime + delayMs / 1000;
    const stopAt = startAt + durationMs / 1000;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, startAt);
    masterGain.gain.exponentialRampToValueAtTime(gainValue, startAt + 0.02);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
    masterGain.connect(ctx.destination);

    const oscs = frequencies.map((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAt);
      osc.connect(masterGain);
      osc.start(startAt);
      osc.stop(stopAt + 0.02);
      return osc;
    });

    activeNodes.push(...oscs);
  } catch {
    // Ignore autoplay / environment audio errors
  }
};

export const stopAllTones = () => {
  if (ringInterval) {
    clearInterval(ringInterval);
    ringInterval = null;
  }
  for (const node of activeNodes) {
    try {
      node.stop();
      node.disconnect();
    } catch {
      // Already stopped
    }
  }
  activeNodes = [];
};

export const startIncomingRingtone = () => {
  stopAllTones();
  const playBurst = () => {
    playTone([523.25, 659.25], 220, 0.045, 0);
    playTone([659.25, 783.99], 280, 0.045, 240);
  };
  playBurst();
  ringInterval = setInterval(playBurst, 2600);
};

export const startOutgoingRingback = () => {
  stopAllTones();
  const playPulse = () => {
    playTone([440, 480], 650, 0.025, 0);
  };
  playPulse();
  ringInterval = setInterval(playPulse, 3000);
};

export const playConnectedTone = () => {
  stopAllTones();
  playTone([587.33], 110, 0.04, 0);
  playTone([880], 140, 0.04, 100);
};

export const playEndedTone = () => {
  stopAllTones();
  playTone([523.25], 110, 0.035, 0);
  playTone([392.0], 160, 0.035, 110);
};

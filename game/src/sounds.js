// Tiny procedural sounds: no audio files, just a WebAudio oscillator and a noise
// buffer, so the game stays static files only. Everything is best-effort: if the
// browser refuses audio, the game plays on silently.

export function createSounds() {
  let context = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      const length = context.sampleRate * 0.3;
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      context = null;
    }
    return context;
  }

  function tone(frequency, duration, type, volume, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type || 'sine';
      oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
      if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
      gain.gain.setValueAtTime(volume || 0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + duration);
    } catch {
      // Sound is garnish; never let it break the game.
    }
  }

  function noise(duration, volume, lowpass) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || !noiseBuffer) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass || 1200;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume || 0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      source.stop(ctx.currentTime + duration);
    } catch {
      // Sound is garnish; never let it break the game.
    }
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** Unlock audio on the first user gesture (browsers require one). */
    unlock() {
      ensure();
    },
    plant() {
      tone(520, 0.12, 'triangle', 0.07, 780);
    },
    water() {
      noise(0.35, 0.06, 900);
      tone(300, 0.2, 'sine', 0.04, 180);
    },
    harvest() {
      tone(660, 0.1, 'triangle', 0.08);
      setTimeout(() => tone(880, 0.14, 'triangle', 0.08), 70);
    },
    coin() {
      tone(988, 0.09, 'sine', 0.09);
      setTimeout(() => tone(1319, 0.16, 'sine', 0.09), 80);
    },
    golden() {
      tone(784, 0.1, 'triangle', 0.09);
      setTimeout(() => tone(1047, 0.12, 'triangle', 0.09), 80);
      setTimeout(() => tone(1319, 0.2, 'triangle', 0.09), 160);
    },
    pest() {
      tone(220, 0.15, 'square', 0.05, 140);
    },
    pop() {
      tone(440, 0.08, 'triangle', 0.06, 660);
    },
    day() {
      tone(523, 0.12, 'sine', 0.07);
      setTimeout(() => tone(659, 0.12, 'sine', 0.07), 110);
      setTimeout(() => tone(784, 0.2, 'sine', 0.07), 220);
    },
    error() {
      tone(180, 0.15, 'sawtooth', 0.04, 120);
    },
  };
}

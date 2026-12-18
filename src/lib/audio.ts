let audioCtx: AudioContext | null = null;
let successWavUrl: string | null = null;
let errorWavUrl: string | null = null;
let htmlAudioSuccess: HTMLAudioElement | null = null;
let htmlAudioError: HTMLAudioElement | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  return audioCtx;
}

function generateWavDataUrl(
  tones: Array<{ freq: number; start: number; duration: number; wave: 'sine' | 'saw' | 'square'; gain: number }>
): string {
  const sampleRate = 22050;
  const totalSec = Math.max(...tones.map((t) => t.start + t.duration)) + 0.05;
  const numSamples = Math.ceil(sampleRate * totalSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    for (const tone of tones) {
      const local = t - tone.start;
      if (local < 0 || local > tone.duration) continue;
      const attack = Math.min(1, local / 0.015);
      const release = Math.min(1, (tone.duration - local) / 0.045);
      const env = attack * release;
      const phase = 2 * Math.PI * tone.freq * local;
      let val = 0;
      if (tone.wave === 'sine') val = Math.sin(phase);
      else if (tone.wave === 'square') val = Math.sin(phase) >= 0 ? 0.75 : -0.75;
      else val = 2 * ((tone.freq * local) % 1) - 1;
      sample += val * env * tone.gain;
    }
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped * 0x7fff, true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function getFallbackAudio(kind: 'success' | 'error'): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (kind === 'success') {
    if (!successWavUrl) {
      successWavUrl = generateWavDataUrl([
        { freq: 880, start: 0, duration: 0.14, wave: 'sine', gain: 0.55 },
        { freq: 1174.66, start: 0.1, duration: 0.14, wave: 'sine', gain: 0.55 },
        { freq: 1567.98, start: 0.2, duration: 0.3, wave: 'sine', gain: 0.6 },
      ]);
    }
    if (!htmlAudioSuccess) {
      htmlAudioSuccess = new Audio(successWavUrl);
      htmlAudioSuccess.preload = 'auto';
      htmlAudioSuccess.volume = 1;
    }
    return htmlAudioSuccess;
  }
  if (!errorWavUrl) {
    errorWavUrl = generateWavDataUrl([
      { freq: 300, start: 0, duration: 0.18, wave: 'saw', gain: 0.45 },
      { freq: 195, start: 0.18, duration: 0.28, wave: 'saw', gain: 0.5 },
    ]);
  }
  if (!htmlAudioError) {
    htmlAudioError = new Audio(errorWavUrl);
    htmlAudioError.preload = 'auto';
    htmlAudioError.volume = 1;
  }
  return htmlAudioError;
}

export function primeAudio(): void {
  const ctx = getAudioContext();
  if (ctx) {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    try {
      // Classic iOS Safari silent unlock pulse
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // ignore unlock errors
    }
  }
  // Prepare fallback HTMLAudio elements during user gesture
  getFallbackAudio('success')?.load();
  getFallbackAudio('error')?.load();
}

async function playNotes(
  notes: Array<{ freq: number; start: number; duration: number; type?: OscillatorType; gain?: number }>
): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') return false;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.95, now);
    master.connect(ctx.destination);

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = n.type ?? 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      const peak = n.gain ?? 0.42;
      gainNode.gain.setValueAtTime(0.0001, now + n.start);
      gainNode.gain.linearRampToValueAtTime(peak, now + n.start + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.duration);

      osc.connect(gainNode);
      gainNode.connect(master);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.duration + 0.04);
    }
    return true;
  } catch {
    return false;
  }
}

function playFallbackElement(kind: 'success' | 'error'): void {
  const audio = getFallbackAudio(kind);
  if (!audio) return;
  try {
    audio.currentTime = 0;
    void audio.play().catch(() => {});
  } catch {
    // ignore autoplay restriction
  }
}

function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported vibration API
  }
}

export function playSuccessChime(): void {
  vibrate(80);
  void playNotes([
    { freq: 880, start: 0, duration: 0.14, type: 'triangle', gain: 0.45 },
    { freq: 1174.66, start: 0.1, duration: 0.14, type: 'triangle', gain: 0.48 },
    { freq: 1567.98, start: 0.2, duration: 0.3, type: 'sine', gain: 0.52 },
  ]).then((ok) => {
    if (!ok) playFallbackElement('success');
  });
}

export function playErrorTone(): void {
  vibrate([120, 60, 120]);
  void playNotes([
    { freq: 300, start: 0, duration: 0.17, type: 'sawtooth', gain: 0.3 },
    { freq: 200, start: 0.17, duration: 0.28, type: 'sawtooth', gain: 0.34 },
  ]).then((ok) => {
    if (!ok) playFallbackElement('error');
  });
}

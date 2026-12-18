let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  return audioCtx;
}

export function primeAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function playNotes(
  notes: Array<{ freq: number; start: number; duration: number; type?: OscillatorType; gain?: number }>
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  const now = ctx.currentTime;
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = n.type ?? 'sine';
    osc.frequency.setValueAtTime(n.freq, now + n.start);
    const peak = n.gain ?? 0.12;
    gainNode.gain.setValueAtTime(0.0001, now + n.start);
    gainNode.gain.exponentialRampToValueAtTime(peak, now + n.start + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.duration);
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(now + n.start);
    osc.stop(now + n.start + n.duration + 0.05);
  }
}

export function playSuccessChime(): void {
  playNotes([
    { freq: 880, start: 0, duration: 0.12 },
    { freq: 1174.66, start: 0.1, duration: 0.12 },
    { freq: 1567.98, start: 0.2, duration: 0.28 },
  ]);
}

export function playErrorTone(): void {
  playNotes([
    { freq: 220, start: 0, duration: 0.16, type: 'square', gain: 0.08 },
    { freq: 165, start: 0.15, duration: 0.24, type: 'square', gain: 0.07 },
  ]);
}

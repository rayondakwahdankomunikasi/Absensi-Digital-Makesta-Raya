import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Keyboard,
  SwitchCamera,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useMakesta, type CheckInResult } from '../context/MakestaContext';
import { playErrorTone, playSuccessChime, primeAudio } from '../lib/audio';
import { useToast } from '../components/Toast';

export function ScanPage() {
  const { settings, sessions, checkInByCode } = useMakesta();
  const toast = useToast();

  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<CheckInResult | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [switchingCamera, setSwitchingCamera] = useState(false);

  const scannerRef = useRef<{ stop: () => Promise<void>; clear?: () => void } | null>(null);
  const lockRef = useRef(false);
  const soundEnabledRef = useRef(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const activeSession =
    sessions.find((s) => s.id === settings.activeSessionId) ??
    sessions.find((s) => s.isActive);

  async function processCode(code: string) {
    if (lockRef.current || !code.trim()) return;
    lockRef.current = true;
    setSubmitting(true);
    try {
      const result = await checkInByCode(code);
      setLastResult(result);
      if (result.ok) {
        if (soundEnabledRef.current) playSuccessChime();
        toast.success(result.message);
      } else {
        if (soundEnabledRef.current) playErrorTone();
        toast.error(result.message);
      }
    } finally {
      setSubmitting(false);
      setTimeout(() => {
        lockRef.current = false;
      }, 1800);
    }
  }

  async function stopScanner() {
    const active = scannerRef.current;
    scannerRef.current = null;
    if (active) {
      try {
        await active.stop();
      } catch {
        // already stopped
      }
      try {
        active.clear?.();
      } catch {
        // ignore clear errors
      }
    }
    setScanning(false);
  }

  async function startScanner(targetMode: 'environment' | 'user' = facingMode) {
    primeAudio();
    setCameraError(null);
    setSwitchingCamera(true);
    try {
      await stopScanner();
      const { Html5Qrcode } = await import('html5-qrcode');
      const instance = new Html5Qrcode('makesta-qr-reader');
      scannerRef.current = instance;

      const config = { fps: 10, qrbox: { width: 220, height: 220 } };
      const onSuccess = (decodedText: string) => {
        void processCode(decodedText);
      };

      try {
        await instance.start({ facingMode: targetMode }, config, onSuccess, () => {});
      } catch {
        // Fallback: pick matching camera deviceId if facingMode constraint isn't supported
        const devices = await Html5Qrcode.getCameras();
        if (!devices.length) throw new Error('Tidak ada kamera yang terdeteksi.');
        const matchRegex =
          targetMode === 'user' ? /front|user|selfie|facetime|depan/i : /back|rear|environment|belakang/i;
        const chosen = devices.find((d) => matchRegex.test(d.label)) ?? devices[0];
        await instance.start(chosen.id, config, onSuccess, () => {});
      }

      setFacingMode(targetMode);
      setScanning(true);
    } catch (err) {
      console.error('Camera start failed:', err);
      await stopScanner();
      setCameraError(
        targetMode === 'user'
          ? 'Kamera depan tidak dapat diakses. Izinkan akses kamera di browser atau gunakan input kode manual di bawah.'
          : 'Kamera belakang tidak dapat diakses. Coba pilih Kamera Depan atau izinkan akses kamera di browser.'
      );
      toast.error('Kamera tidak dapat diakses.');
    } finally {
      setSwitchingCamera(false);
    }
  }

  async function handleSelectCamera(mode: 'environment' | 'user') {
    primeAudio();
    if (mode === facingMode && !scanning) return;
    setFacingMode(mode);
    if (scanning) {
      await startScanner(mode);
    }
  }

  useEffect(() => {
    const unlock = () => primeAudio();
    document.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      document.removeEventListener('pointerdown', unlock);
      scannerRef.current?.stop().catch(() => {});
    };
  }, []);

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!manualCode.trim()) return;
    primeAudio();
    const code = manualCode;
    setManualCode('');
    void processCode(code);
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      {/* Active Session Header */}
      <section className="rounded-xl bg-hero-makesta px-6 py-5 text-white">
        <p className="text-xs font-medium text-white/80">Sesi aktif peserta</p>
        <h1 className="mt-1 text-xl font-bold tracking-tight text-white">
          {activeSession?.name ?? 'Belum ada sesi aktif'}
        </h1>
        <p className="mt-1.5 text-xs text-white/85 tabular-nums">
          Panitia tercatat untuk Hari ke-{settings.activeDay}
          {activeSession?.schedule ? ` · ${activeSession.schedule}` : ''}
        </p>
      </section>

      {/* Camera Card */}
      <section className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="relative bg-canvas">
          <div
            id="makesta-qr-reader"
            className={`min-h-[280px] w-full overflow-hidden flex items-center justify-center ${
              facingMode === 'user' ? '[&_video]:-scale-x-100' : ''
            }`}
          />
          {!scanning && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <Camera className="h-10 w-10 text-ink-muted/50" />
              <p className="mt-3 text-sm font-medium text-ink">Kamera belum aktif</p>
              <p className="mt-1 max-w-xs text-xs text-ink-muted">
                Tekan tombol di bawah untuk mulai memindai QR code pada kartu peserta atau panitia.
              </p>
            </div>
          )}
        </div>

        <div className="border-t border-line p-4 space-y-3">
          {cameraError && (
            <p className="rounded-lg border border-danger/30 bg-red-50 px-3 py-2 text-xs text-danger">
              {cameraError}
            </p>
          )}
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-muted p-1">
            {(
              [
                { value: 'environment', label: 'Kamera Belakang' },
                { value: 'user', label: 'Kamera Depan' },
              ] as const
            ).map((cam) => {
              const active = facingMode === cam.value;
              return (
                <button
                  key={cam.value}
                  type="button"
                  disabled={switchingCamera}
                  onClick={() => void handleSelectCamera(cam.value)}
                  className={`rounded-md py-2 text-xs font-semibold transition-colors disabled:opacity-60 ${
                    active
                      ? 'bg-white text-brand shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {cam.label}
                </button>
              );
            })}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={switchingCamera}
              onClick={() => void (scanning ? stopScanner() : startScanner(facingMode))}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition-colors disabled:opacity-60 ${
                scanning
                  ? 'border border-line bg-surface text-ink hover:bg-surface-muted'
                  : 'bg-brand text-white hover:bg-brand-deep'
              }`}
            >
              {scanning ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
              {switchingCamera
                ? 'Menyiapkan Kamera...'
                : scanning
                  ? 'Hentikan Kamera'
                  : 'Mulai Scan QR'}
            </button>
            {scanning && (
              <button
                type="button"
                disabled={switchingCamera}
                onClick={() =>
                  void handleSelectCamera(facingMode === 'environment' ? 'user' : 'environment')
                }
                aria-label="Ganti kamera depan atau belakang"
                title="Ganti kamera"
                className="inline-flex items-center justify-center rounded-lg border border-line bg-surface px-3.5 py-3 text-ink hover:bg-surface-muted transition-colors disabled:opacity-60 shrink-0"
              >
                <SwitchCamera className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <button
              type="button"
              onClick={() => {
                primeAudio();
                setSoundEnabled((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-2.5 py-1.5 font-medium text-ink hover:bg-surface-muted transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-brand" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-ink-muted" />
              )}
              {soundEnabled ? 'Suara Aktif' : 'Suara Nonaktif'}
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  primeAudio();
                  playSuccessChime();
                }}
                className="rounded-md border border-line bg-surface px-2.5 py-1.5 font-medium text-brand hover:bg-brand-soft transition-colors"
              >
                Tes Berhasil
              </button>
              <button
                type="button"
                onClick={() => {
                  primeAudio();
                  playErrorTone();
                }}
                className="rounded-md border border-line bg-surface px-2.5 py-1.5 font-medium text-danger hover:bg-red-50 transition-colors"
              >
                Tes Gagal
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Last Scan Feedback */}
      {lastResult && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 ${
            lastResult.ok
              ? 'border-leaf/40 bg-brand-soft'
              : 'border-danger/30 bg-surface'
          }`}
        >
          {lastResult.ok ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-brand" />
          ) : (
            <XCircle className="h-5 w-5 shrink-0 mt-0.5 text-danger" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">{lastResult.message}</p>
            {lastResult.participant && (
              <p className="mt-0.5 text-xs text-ink-muted">
                <span className="font-mono">{lastResult.participant.code}</span>
                {' · '}
                <span className="capitalize">{lastResult.participant.kind}</span>
                {lastResult.participant.origin ? ` · ${lastResult.participant.origin}` : ''}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Manual Entry Fallback */}
      <section className="rounded-xl border border-line bg-surface p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Keyboard className="h-4 w-4 text-brand" />
          Input Kode Manual
        </div>
        <p className="mt-1 text-xs text-ink-muted">
          Gunakan jika kamera sedang terkendala atau kode tercetak kurang jelas.
        </p>
        <form onSubmit={handleManualSubmit} className="mt-3 flex gap-2">
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value.toUpperCase())}
            placeholder="Contoh: MKS-MJ01AA"
            aria-label="Kode peserta atau panitia"
            className="flex-1 rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm font-mono uppercase text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting || !manualCode.trim()}
            className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {submitting ? 'Memproses...' : 'Absen'}
          </button>
        </form>
      </section>
    </div>
  );
}

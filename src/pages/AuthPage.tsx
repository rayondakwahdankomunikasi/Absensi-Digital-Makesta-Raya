import { useState } from 'react';
import { Eye, EyeOff, LogOut, ShieldCheck } from 'lucide-react';
import { APP_ASSETS } from '../lib/assets';
import { useMakesta } from '../context/MakestaContext';
import { useToast } from '../components/Toast';

interface AuthPageProps {
  onNavigate: (path: string) => void;
}

function mapAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Login Username & Password belum diaktifkan. Buka Firebase Console → Authentication → Sign-in method → aktifkan "Email/Password".';
  }
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found')
  ) {
    return 'Username atau password salah.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Terlalu banyak percobaan gagal. Tunggu beberapa saat lalu coba lagi.';
  }
  return raw || 'Gagal masuk. Periksa username dan password Anda.';
}

export function AuthPage({ onNavigate }: AuthPageProps) {
  const { user, isCommittee, signIn, signInWithCredentials, signOut } = useMakesta();
  const toast = useToast();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleUsernameLogin(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await signInWithCredentials(username, password);
      toast.success('Selamat datang!');
      onNavigate('/input');
    } catch (err) {
      const msg = mapAuthError(err);
      setFormError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setFormError(null);
    setGoogleBusy(true);
    try {
      await signIn();
      toast.success('Berhasil masuk dengan akun Google.');
      onNavigate('/input');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleSignOut() {
    try {
      await signOut();
      setUsername('');
      setPassword('');
      toast.success('Anda telah keluar.');
    } catch {
      toast.error('Gagal keluar dari akun.');
    }
  }

  const displayIdentity =
    user?.email && user.email.endsWith('@makesta.local')
      ? user.email.replace('@makesta.local', '')
      : user?.email || user?.displayName || 'Pengguna';

  return (
    <div className="mx-auto mt-8 max-w-md rounded-xl border border-line bg-surface p-7">
      <div className="flex justify-center items-center gap-4">
        <img
          src={APP_ASSETS.logoIpnu}
          alt="IPNU"
          referrerPolicy="no-referrer"
          className="h-16 w-16 object-contain"
        />
        <img
          src={APP_ASSETS.logoIppnu}
          alt="IPPNU"
          referrerPolicy="no-referrer"
          className="h-16 w-16 object-contain"
        />
      </div>

      <h1 className="mt-5 text-center text-xl font-bold text-ink">
        Login Panitia
      </h1>
      <p className="mt-1.5 text-center text-sm text-ink-muted">
        Masuk menggunakan username dan password Anda.
      </p>

      {!user ? (
        <div className="mt-6 space-y-5">
          <form onSubmit={handleUsernameLogin} className="space-y-3">
            <div>
              <label htmlFor="login-username" className="block text-xs font-medium text-ink-muted mb-1">
                Username
              </label>
              <input
                id="login-username"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Contoh: panitia_acara"
                className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-ink-muted mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 pr-10 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {formError && (
              <p className="rounded-lg border border-danger/30 bg-red-50 px-3 py-2 text-xs text-danger leading-relaxed">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || googleBusy}
              className="w-full rounded-lg bg-brand px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60"
            >
              {busy ? 'Memproses...' : 'Masuk'}
            </button>
          </form>

          <div className="relative flex items-center gap-3">
            <div className="h-px flex-1 bg-line" />
            <span className="text-[11px] text-ink-muted">atau</span>
            <div className="h-px flex-1 bg-line" />
          </div>

          <button
            type="button"
            disabled={busy || googleBusy}
            onClick={() => void handleGoogleSignIn()}
            className="w-full rounded-lg border border-line bg-surface px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-60"
          >
            {googleBusy ? 'Memproses...' : 'Masuk dengan Google'}
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          <div className="rounded-lg border border-line bg-canvas p-4 text-sm">
            <p className="font-semibold text-ink">{user.displayName || displayIdentity}</p>
            <p className="text-xs text-ink-muted font-mono">{displayIdentity}</p>
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-brand">
              <ShieldCheck className="h-4 w-4" />
              {isCommittee ? 'Akses Panitia Aktif' : 'Belum memiliki akses panitia'}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            {isCommittee && (
              <button
                type="button"
                onClick={() => onNavigate('/input')}
                className="w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-deep transition-colors"
              >
                Buka Panel Input Data
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-surface-muted transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Keluar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { APP_ASSETS } from './lib/assets';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/Toast';
import { MakestaProvider, useMakesta } from './context/MakestaContext';
import { DashboardPage } from './pages/DashboardPage';
import { ScanPage } from './pages/ScanPage';
import { KartuPage } from './pages/KartuPage';
import { AuthPage } from './pages/AuthPage';
import { InputPage } from './pages/InputPage';
import { CetakQrPage } from './pages/CetakQrPage';
import { CetakKartuPage } from './pages/CetakKartuPage';

const ROUTES = ['/', '/scan', '/kartu', '/auth', '/input', '/cetak-qr', '/cetak-kartu'] as const;
type AppRoute = (typeof ROUTES)[number];

function resolveRoute(pathname: string): AppRoute {
  if ((ROUTES as readonly string[]).includes(pathname)) return pathname as AppRoute;
  return '/';
}

function AppShell() {
  const { user, isCommittee } = useMakesta();
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? resolveRoute(window.location.pathname) : '/'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onPop = () => setRoute(resolveRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(path: string) {
    const next = resolveRoute(path);
    if (window.location.pathname !== next) {
      window.history.pushState({}, '', next);
    }
    setRoute(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const publicLinks: Array<{ to: AppRoute; label: string }> = [
    { to: '/', label: 'Dashboard' },
    { to: '/scan', label: 'Scan QR' },
    { to: '/kartu', label: 'Kartu' },
  ];

  const adminLinks: Array<{ to: AppRoute; label: string }> = [
    { to: '/input', label: 'Input Data' },
    { to: '/cetak-qr', label: 'Cetak QR' },
    { to: '/cetak-kartu', label: 'Cetak Kartu' },
  ];

  const navLinks = isCommittee ? [...publicLinks, ...adminLinks] : publicLinks;

  function renderPage() {
    switch (route) {
      case '/scan':
        return <ScanPage />;
      case '/kartu':
        return <KartuPage />;
      case '/auth':
        return <AuthPage onNavigate={navigate} />;
      case '/input':
        return isCommittee ? <InputPage /> : <AuthPage onNavigate={navigate} />;
      case '/cetak-qr':
        return isCommittee ? <CetakQrPage /> : <AuthPage onNavigate={navigate} />;
      case '/cetak-kartu':
        return isCommittee ? <CetakKartuPage /> : <AuthPage onNavigate={navigate} />;
      default:
        return <DashboardPage onNavigate={navigate} />;
    }
  }

  return (
    <div className="print-reset-shell min-h-screen flex flex-col bg-canvas text-ink">
      {/* Clean 3-zone Top Navigation Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          {/* Zone 1: Brand mark with IPNU & IPPNU logos */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
          >
            <img
              src={APP_ASSETS.logoIpnu}
              alt="IPNU"
              referrerPolicy="no-referrer"
              className="h-8 w-8 object-contain shrink-0"
            />
            <img
              src={APP_ASSETS.logoIppnu}
              alt="IPPNU"
              referrerPolicy="no-referrer"
              className="h-8 w-8 object-contain shrink-0"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-brand">
              Makesta Raya
            </span>
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium" aria-label="Navigasi utama">
            {navLinks.map((link) => {
              const active = route === link.to;
              return (
                <button
                  key={link.to}
                  type="button"
                  onClick={() => navigate(link.to)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    active
                      ? 'border-brand text-brand font-semibold'
                      : 'border-transparent text-ink-muted hover:text-ink'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/auth')}
              className="hidden md:inline-flex items-center rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-deep whitespace-nowrap shrink-0"
            >
              {user ? 'Akun Panitia' : 'Masuk Panitia'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu navigasi"
              className="inline-flex md:hidden items-center justify-center rounded-lg border border-line p-2 text-ink hover:bg-surface-muted"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-line bg-surface px-4 py-3 space-y-1">
            {navLinks.map((link) => (
              <button
                key={link.to}
                type="button"
                onClick={() => navigate(link.to)}
                className={`block w-full rounded-lg px-3 py-2 text-left text-sm font-medium ${
                  route === link.to
                    ? 'bg-brand-soft text-brand font-semibold'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
                }`}
              >
                {link.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => navigate('/auth')}
              className="mt-2 block w-full rounded-lg bg-brand px-3 py-2.5 text-center text-sm font-semibold text-white"
            >
              {user ? 'Akun Panitia' : 'Masuk Panitia'}
            </button>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 md:py-8">
        {renderPage()}
      </main>

      <footer className="no-print border-t border-line bg-surface/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-ink-muted sm:px-6">
          <span>PC IPNU IPPNU Kabupaten Majalengka</span>
          <span>Makesta Raya · Sistem Absensi & Kartu Digital</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <MakestaProvider>
          <AppShell />
        </MakestaProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

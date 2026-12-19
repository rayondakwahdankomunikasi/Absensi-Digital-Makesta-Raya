import { useMemo } from 'react';
import { QrCode, IdCard as IdCardIcon } from 'lucide-react';
import { useMakesta } from '../context/MakestaContext';

interface DashboardPageProps {
  onNavigate: (path: string) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { settings, sessions, participants, sessionAtt, dayAtt, loading, error } = useMakesta();

  const stats = useMemo(() => {
    const pesertaTotal = participants.filter((p) => p.kind === 'peserta').length;
    const panitiaTotal = participants.filter((p) => p.kind === 'panitia').length;

    const sessionCounts: Record<number, number> = {};
    for (const att of sessionAtt) {
      sessionCounts[att.sessionId] = (sessionCounts[att.sessionId] ?? 0) + 1;
    }

    const dayCounts: Record<number, number> = {};
    for (const att of dayAtt) {
      dayCounts[att.day] = (dayCounts[att.day] ?? 0) + 1;
    }

    const activeSession =
      sessions.find((s) => s.id === settings.activeSessionId) ??
      sessions.find((s) => s.isActive) ??
      sessions[0];

    const activeSessionPresent = activeSession ? (sessionCounts[activeSession.id] ?? 0) : 0;
    const activeDayPresent = dayCounts[settings.activeDay] ?? 0;

    return {
      pesertaTotal,
      panitiaTotal,
      sessionCounts,
      dayCounts,
      activeSession,
      activeSessionPresent,
      activeDayPresent,
    };
  }, [participants, sessionAtt, dayAtt, sessions, settings.activeSessionId, settings.activeDay]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-xl bg-hero-makesta px-6 py-8 text-white md:px-10 md:py-10">
        <div className="pattern-dots-subtle pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wider text-white/80">
              PC IPNU IPPNU Kabupaten Majalengka
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white md:text-5xl [text-wrap:balance]">
              {settings.eventTitle || 'Makesta Raya'}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-white/85 md:text-base">
              Masa Kesetiaan Anggota — membentuk kader pelajar NU yang berakhlak, berilmu, dan setia
              pada organisasi.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-white/90">
              <span>
                Sesi aktif: <strong className="text-gold font-semibold">{stats.activeSession?.name ?? 'Belum dipilih'}</strong>
              </span>
              <span aria-hidden="true" className="text-white/40">·</span>
              <span className="tabular-nums">Panitia Hari ke-{settings.activeDay}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/scan')}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-brand-deep transition-colors hover:bg-brand-soft whitespace-nowrap shrink-0"
            >
              <QrCode className="h-4 w-4" />
              Scan QR Absensi
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/kartu')}
              className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0"
            >
              <IdCardIcon className="h-4 w-4" />
              Cari Kartu
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-danger/30 bg-white px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Ringkasan Kehadiran">
        <KpiCard label="Total Peserta" value={loading ? '—' : stats.pesertaTotal} />
        <KpiCard
          label="Hadir Sesi Aktif"
          value={loading ? '—' : stats.activeSessionPresent}
          sub={
            !loading && stats.pesertaTotal > 0
              ? `${Math.round((stats.activeSessionPresent / stats.pesertaTotal) * 100)}% dari peserta`
              : undefined
          }
          highlight
        />
        <KpiCard label="Total Panitia" value={loading ? '—' : stats.panitiaTotal} />
        <KpiCard
          label={`Panitia Hadir Hari ${settings.activeDay}`}
          value={loading ? '—' : stats.activeDayPresent}
          sub={
            !loading && stats.panitiaTotal > 0
              ? `${Math.round((stats.activeDayPresent / stats.panitiaTotal) * 100)}% dari panitia`
              : undefined
          }
        />
      </section>

      {/* Main Content Split */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Session Attendance Progress */}
        <section className="rounded-xl border border-line bg-surface p-6 lg:col-span-2">
          <div className="flex items-baseline justify-between gap-4 border-b border-line pb-3.5">
            <h2 className="text-lg font-bold text-ink">Jadwal & Kehadiran Sesi</h2>
            <span className="text-xs text-ink-muted tabular-nums">11 sesi materi</span>
          </div>

          <ul className="mt-4 divide-y divide-line/60">
            {sessions.map((session) => {
              const present = stats.sessionCounts[session.id] ?? 0;
              const pct =
                stats.pesertaTotal > 0 ? Math.round((present / stats.pesertaTotal) * 100) : 0;
              const active = session.id === stats.activeSession?.id;

              return (
                <li key={session.id} className="py-3.5 first:pt-1 last:pb-1">
                  <div className="flex items-baseline justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span
                          className={`text-xs font-mono tabular-nums ${
                            active ? 'font-bold text-brand' : 'text-ink-muted'
                          }`}
                        >
                          {String(session.id).padStart(2, '0')}.
                        </span>
                        <span
                          className={`text-sm ${
                            active ? 'font-semibold text-brand' : 'font-medium text-ink'
                          }`}
                        >
                          {session.name}
                        </span>
                        {active && (
                          <span className="text-xs font-medium text-gold">· Aktif</span>
                        )}
                      </div>
                      {session.schedule && (
                        <p className="mt-0.5 pl-6 text-xs text-ink-muted">{session.schedule}</p>
                      )}
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <span className="text-sm font-semibold text-ink">{present}</span>
                      <span className="text-xs text-ink-muted">/{stats.pesertaTotal}</span>
                    </div>
                  </div>

                  <div className="mt-2 ml-6 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${
                        active ? 'bg-brand' : 'bg-leaf'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Committee Attendance Sidebar */}
        <section className="rounded-xl border border-line bg-surface p-6 flex flex-col">
          <div className="flex items-baseline justify-between gap-4 border-b border-line pb-3.5">
            <h2 className="text-lg font-bold text-ink">Absensi Panitia</h2>
            <span className="text-xs text-ink-muted tabular-nums">2 hari</span>
          </div>

          <div className="mt-4 space-y-3">
            {[1, 2].map((day) => {
              const present = stats.dayCounts[day] ?? 0;
              const isCurrent = day === settings.activeDay;
              const pct =
                stats.panitiaTotal > 0 ? Math.round((present / stats.panitiaTotal) * 100) : 0;

              return (
                <div
                  key={day}
                  className={`rounded-lg border p-4 ${
                    isCurrent
                      ? 'border-brand/40 bg-brand-soft'
                      : 'border-line bg-canvas'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-ink">Hari ke-{day}</p>
                      {isCurrent && (
                        <p className="text-xs font-medium text-brand">Hari aktif</p>
                      )}
                    </div>
                    <p className="font-display text-2xl font-bold text-brand tabular-nums">
                      {present}
                      <span className="text-sm font-medium text-ink-muted">
                        /{stats.panitiaTotal}
                      </span>
                    </p>
                  </div>
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/80">
                    <div
                      className="h-full rounded-full bg-brand transition-[width] duration-300"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-auto pt-5 text-xs leading-relaxed text-ink-muted">
            Statistik diperbarui otomatis setiap kali peserta atau panitia memindai kode QR pada
            sesi maupun hari aktif.
          </p>
        </section>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  highlight = false,
}: {
  label: string;
  value: number | string;
  sub?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-5 ${
        highlight ? 'border-brand/35 bg-brand-soft' : 'border-line bg-surface'
      }`}
    >
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p
        className={`mt-2 font-display text-3xl font-bold tracking-tight tabular-nums ${
          highlight ? 'text-brand-deep' : 'text-ink'
        }`}
      >
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-ink-muted tabular-nums">{sub}</p>}
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useMakesta } from '../context/MakestaContext';
import { BulkImportModal } from '../components/BulkImportModal';
import { useToast } from '../components/Toast';
import type { Gender, ParticipantKind, SessionItem, UserRole } from '../lib/types';

export function InputPage() {
  const {
    user,
    isAdmin,
    isCommittee,
    settings,
    settingsInitialized,
    sessions,
    participants,
    sessionAtt,
    dayAtt,
    admins,
    initializeEventDefaults,
    registerParticipant,
    bulkImportParticipants,
    deleteParticipant,
    setActiveSession,
    setActiveDay,
    updateSessionDetails,
    deleteAttendance,
    createCommitteeAccount,
    removeRole,
  } = useMakesta();
  const toast = useToast();

  const [formKind, setFormKind] = useState<ParticipantKind>('peserta');
  const [name, setName] = useState('');
  const [gender, setGender] = useState<Gender>('L');
  const [origin, setOrigin] = useState('');
  const [position, setPosition] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [listKind, setListKind] = useState<ParticipantKind>('peserta');
  const [search, setSearch] = useState('');

  const [editingSession, setEditingSession] = useState<SessionItem | null>(null);
  const [editSessionName, setEditSessionName] = useState('');
  const [editSessionSchedule, setEditSessionSchedule] = useState('');

  const [acctUsername, setAcctUsername] = useState('');
  const [acctPassword, setAcctPassword] = useState('');
  const [acctName, setAcctName] = useState('');
  const [acctRole, setAcctRole] = useState<UserRole>('panitia');
  const [acctBusy, setAcctBusy] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'participant' | 'attendance';
    id: string;
    label: string;
    kind?: ParticipantKind;
  } | null>(null);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants
      .filter((p) => p.kind === listKind)
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.origin.toLowerCase().includes(q) ||
          p.position.toLowerCase().includes(q)
      );
  }, [participants, listKind, search]);

  if (!user || !isCommittee) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-line bg-surface p-6 text-center">
        <h1 className="text-lg font-bold text-ink">Akses Terbatas</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Halaman ini hanya dapat diakses oleh Admin atau Panitia yang sudah masuk dan terdaftar.
        </p>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const created = await registerParticipant({
        name,
        gender,
        origin,
        kind: formKind,
        position: formKind === 'panitia' ? position : '',
      });
      toast.success(`${created.name} terdaftar (${created.code})`);
      setName('');
      setOrigin('');
      setPosition('');
      setListKind(formKind);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan data.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleInitDefaults() {
    try {
      await initializeEventDefaults();
      toast.success('Sesi & hari aktif default berhasil disimpan.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal inisialisasi.');
    }
  }

  async function handleSessionSwitch(id: number) {
    try {
      await setActiveSession(id);
      toast.success(`Sesi aktif diubah ke Sesi ${id}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah sesi aktif.');
    }
  }

  async function handleDaySwitch(day: number) {
    try {
      await setActiveDay(day);
      toast.success(`Hari aktif panitia diubah ke Hari ke-${day}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah hari aktif.');
    }
  }

  async function handleSaveSessionEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSession) return;
    try {
      await updateSessionDetails(editingSession.id, editSessionName, editSessionSchedule);
      toast.success(`Sesi ${editingSession.id} diperbarui.`);
      setEditingSession(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui sesi.');
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    try {
      if (confirmDelete.type === 'participant') {
        await deleteParticipant(confirmDelete.id);
        toast.success(`Data ${confirmDelete.label} dihapus.`);
      } else if (confirmDelete.kind) {
        await deleteAttendance(confirmDelete.kind, confirmDelete.id);
        toast.success(`Absensi ${confirmDelete.label} dihapus.`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus data.');
    } finally {
      setConfirmDelete(null);
    }
  }

  async function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault();
    setAcctBusy(true);
    try {
      await createCommitteeAccount(acctUsername, acctPassword, acctName, acctRole);
      toast.success(`Akun "${acctUsername.trim().toLowerCase()}" (${acctRole}) berhasil dibuat.`);
      setAcctUsername('');
      setAcctPassword('');
      setAcctName('');
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/operation-not-allowed')) {
        toast.error(
          'Aktifkan provider "Email/Password" di Firebase Console → Authentication → Sign-in method terlebih dahulu.'
        );
      } else if (raw.includes('auth/email-already-in-use')) {
        toast.error('Username tersebut sudah terdaftar. Gunakan username lain.');
      } else if (raw.includes('auth/weak-password')) {
        toast.error('Password minimal 6 karakter.');
      } else {
        toast.error(raw || 'Gagal membuat akun panitia.');
      }
    } finally {
      setAcctBusy(false);
    }
  }

  function handleExportExcel() {
    const pesertaRows = participants
      .filter((p) => p.kind === 'peserta')
      .map((p) => {
        const row: Record<string, string | number> = {
          Kode: p.code,
          Nama: p.name,
          'L/P': p.gender,
          Asal: p.origin,
        };
        let total = 0;
        for (let s = 1; s <= 10; s++) {
          const present = sessionAtt.some(
            (a) => a.participantCode === p.code && a.sessionId === s
          );
          row[`Sesi ${s}`] = present ? 'Hadir' : '-';
          if (present) total++;
        }
        row['Total Hadir'] = total;
        return row;
      });

    const panitiaRows = participants
      .filter((p) => p.kind === 'panitia')
      .map((p) => {
        const row: Record<string, string | number> = {
          Kode: p.code,
          Nama: p.name,
          'L/P': p.gender,
          Asal: p.origin,
          Jabatan: p.position,
        };
        let total = 0;
        for (let d = 1; d <= 2; d++) {
          const present = dayAtt.some((a) => a.participantCode === p.code && a.day === d);
          row[`Hari ${d}`] = present ? 'Hadir' : '-';
          if (present) total++;
        }
        row['Total Hadir'] = total;
        return row;
      });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pesertaRows), 'Peserta');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(panitiaRows), 'Panitia');
    XLSX.writeFile(wb, 'rekap-kehadiran-makesta-raya.xlsx');
    toast.success('Rekap kehadiran berhasil diunduh (.xlsx).');
  }

  return (
    <div className="space-y-6">
      {!settingsInitialized && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/50 bg-amber-50/70 px-5 py-4">
          <div>
            <p className="text-sm font-semibold text-ink">Inisialisasi Pengaturan Acara</p>
            <p className="text-xs text-ink-muted">
              Simpan 10 sesi materi default dan pengaturan hari aktif ke database agar fitur Scan QR
              aktif.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleInitDefaults()}
            className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-deep transition-colors whitespace-nowrap shrink-0"
          >
            Aktifkan Sesi Default
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column: Registration Form + Session Controls */}
        <div className="space-y-6">
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-line bg-surface p-5 space-y-3.5"
          >
            <h2 className="text-base font-bold text-ink">Tambah Data</h2>

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-muted p-1">
              {(['peserta', 'panitia'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFormKind(k)}
                  className={`rounded-md py-1.5 text-xs font-semibold capitalize transition-colors ${
                    formKind === k
                      ? 'bg-white text-brand shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama lengkap"
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
              />
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value === 'P' ? 'P' : 'L')}
                aria-label="Jenis kelamin"
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
              >
                <option value="L">Laki-laki (IPNU)</option>
                <option value="P">Perempuan (IPPNU)</option>
              </select>
              <input
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="Asal PAC / Ranting / Komisariat"
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
              />
              {formKind === 'panitia' && (
                <input
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="Jabatan / Divisi"
                  className="w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {submitting ? 'Menyimpan...' : 'Simpan Data'}
            </button>
          </form>

          {/* Active Session & Day Controls */}
          <section className="rounded-xl border border-line bg-surface p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-bold text-ink">Sesi Aktif Peserta</h2>
              <button
                type="button"
                onClick={() => void handleInitDefaults()}
                className="text-[11px] font-medium text-brand hover:underline whitespace-nowrap shrink-0"
              >
                Terapkan Default
              </button>
            </div>
            <p className="mt-0.5 text-xs text-ink-muted">
              Pilih sesi yang sedang menerima absensi QR.
            </p>
            <div className="mt-3 space-y-1.5">
              {sessions.map((s) => {
                const active = s.id === settings.activeSessionId;
                return (
                  <div key={s.id} className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleSessionSwitch(s.id)}
                      className={`flex-1 truncate rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                        active
                          ? 'bg-brand text-white'
                          : 'bg-surface-muted text-ink hover:bg-brand-soft'
                      }`}
                    >
                      <span className="font-mono mr-1.5">{s.id}.</span>
                      {s.name}
                    </button>
                    <button
                      type="button"
                      title={`Edit sesi ${s.id}`}
                      aria-label={`Edit sesi ${s.id}`}
                      onClick={() => {
                        setEditingSession(s);
                        setEditSessionName(s.name);
                        setEditSessionSchedule(s.schedule);
                      }}
                      className="rounded-lg border border-line p-2 text-ink-muted hover:bg-surface-muted hover:text-ink"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <h3 className="mt-5 text-base font-bold text-ink">Hari Aktif Panitia</h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {[1, 2].map((d) => {
                const active = settings.activeDay === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => void handleDaySwitch(d)}
                    className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-brand text-white'
                        : 'bg-surface-muted text-ink hover:bg-brand-soft'
                    }`}
                  >
                    Hari {d}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Participant & Committee Directory */}
        <section className="rounded-xl border border-line bg-surface p-5 lg:col-span-2 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <BulkImportModal
              defaultKind={listKind}
              onImport={bulkImportParticipants}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={participants.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5 text-brand" />
                Ekspor Rekap
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-ink">
                Daftar <span className="tabular-nums">({filteredList.length})</span>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama/kode..."
                  className="w-44 rounded-lg border border-line bg-canvas py-1.5 pl-8 pr-2.5 text-xs text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div className="flex gap-1 rounded-lg bg-surface-muted p-1">
                {(['peserta', 'panitia'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setListKind(k)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold capitalize transition-colors ${
                      listKind === k
                        ? 'bg-white text-brand shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line text-ink-muted">
                  <th className="py-2.5 pr-3 font-medium">Kode</th>
                  <th className="py-2.5 pr-3 font-medium">Nama & Asal</th>
                  <th className="py-2.5 pr-3 font-medium">L/P</th>
                  <th className="py-2.5 pr-3 font-medium">
                    {listKind === 'peserta' ? 'Sesi (1–10)' : 'Hari (1–2)'}
                  </th>
                  <th className="py-2.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {filteredList.map((p) => {
                  const totalSlots = p.kind === 'peserta' ? 10 : 2;
                  return (
                    <tr key={p.code} className="hover:bg-canvas/70">
                      <td className="py-2.5 pr-3 font-mono font-medium text-brand whitespace-nowrap tabular-nums">
                        {p.code}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-ink">{p.name}</p>
                        <p className="text-[11px] text-ink-muted">
                          {p.kind === 'panitia' ? p.position || p.origin || '—' : p.origin || '—'}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-ink">{p.gender}</td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-1">
                          {Array.from({ length: totalSlots }, (_, idx) => {
                            const slot = idx + 1;
                            const label = p.kind === 'peserta' ? `Sesi ${slot}` : `Hari ${slot}`;
                            const record =
                              p.kind === 'peserta'
                                ? sessionAtt.find(
                                    (a) => a.participantCode === p.code && a.sessionId === slot
                                  )
                                : dayAtt.find(
                                    (a) => a.participantCode === p.code && a.day === slot
                                  );

                            if (isAdmin && record) {
                              return (
                                <button
                                  key={slot}
                                  type="button"
                                  title={`Hapus absensi ${label} untuk ${p.name}`}
                                  onClick={() =>
                                    setConfirmDelete({
                                      type: 'attendance',
                                      id: record.id,
                                      kind: p.kind,
                                      label: `${p.name} (${label})`,
                                    })
                                  }
                                  className="h-5 w-5 rounded-[3px] bg-leaf text-[10px] font-bold text-white hover:bg-danger transition-colors"
                                >
                                  {slot}
                                </button>
                              );
                            }

                            return (
                              <span
                                key={slot}
                                title={`${label}: ${record ? 'Hadir' : 'Belum'}`}
                                className={`grid h-5 w-5 place-items-center rounded-[3px] text-[10px] font-semibold tabular-nums ${
                                  record
                                    ? 'bg-leaf text-white'
                                    : 'bg-surface-muted text-ink-muted/70'
                                }`}
                              >
                                {slot}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-2.5 text-right">
                        {isAdmin && (
                          <button
                            type="button"
                            title={`Hapus ${p.name}`}
                            aria-label={`Hapus ${p.name}`}
                            onClick={() =>
                              setConfirmDelete({
                                type: 'participant',
                                id: p.code,
                                label: p.name,
                              })
                            }
                            className="rounded-md p-1.5 text-ink-muted hover:bg-red-50 hover:text-danger transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filteredList.length === 0 && (
              <div className="py-10 text-center">
                <p className="text-sm font-medium text-ink">Belum ada data {listKind}</p>
                <p className="mt-1 text-xs text-ink-muted">
                  Tambahkan satu per satu lewat formulir atau impor file Excel/CSV.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Admin Role & Account Management */}
      {isAdmin && (
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-brand" />
            <h2 className="text-base font-bold text-ink">Buat Akun Panitia & Admin</h2>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            Buat akun menggunakan username dan password agar panitia dapat langsung masuk tanpa
            email.
          </p>

          <form
            onSubmit={handleCreateAccount}
            className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5"
          >
            <input
              required
              value={acctName}
              onChange={(e) => setAcctName(e.target.value)}
              placeholder="Nama Panitia"
              className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs focus:border-brand focus:outline-none"
            />
            <input
              required
              value={acctUsername}
              onChange={(e) => setAcctUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
              placeholder="Username (tanpa spasi)"
              className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs font-mono focus:border-brand focus:outline-none"
            />
            <input
              required
              type="password"
              minLength={6}
              value={acctPassword}
              onChange={(e) => setAcctPassword(e.target.value)}
              placeholder="Password (min. 6 karakter)"
              className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs focus:border-brand focus:outline-none"
            />
            <select
              value={acctRole}
              onChange={(e) => setAcctRole(e.target.value === 'admin' ? 'admin' : 'panitia')}
              className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs focus:border-brand focus:outline-none"
            >
              <option value="panitia">Panitia</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="submit"
              disabled={acctBusy}
              className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-deep transition-colors disabled:opacity-50"
            >
              {acctBusy ? 'Membuat...' : 'Buat Akun'}
            </button>
          </form>

          {admins.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line text-ink-muted">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Nama</th>
                    <th className="py-2 pr-3 font-medium">Username</th>
                    <th className="py-2 pr-3 font-medium">Peran</th>
                    <th className="py-2 text-right font-medium">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {admins.map((a) => (
                    <tr key={a.uid}>
                      <td className="py-2 pr-3 font-medium text-ink">{a.displayName}</td>
                      <td className="py-2 pr-3 font-mono text-ink-muted">
                        {a.username || a.email.replace('@makesta.local', '')}
                      </td>
                      <td className="py-2 pr-3 capitalize text-brand font-medium">{a.role}</td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => void removeRole(a.uid)}
                          className="rounded p-1 text-ink-muted hover:text-danger"
                          aria-label={`Hapus akses ${a.username || a.email}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Session Edit Modal */}
      {editingSession && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <form
            onSubmit={handleSaveSessionEdit}
            className="w-full max-w-md rounded-xl border border-line bg-surface p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-ink">Edit Sesi {editingSession.id}</h3>
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="rounded p-1 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-ink-muted">Nama Materi / Sesi</label>
                <input
                  required
                  value={editSessionName}
                  onChange={(e) => setEditSessionName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-ink-muted">Jadwal (opsional)</label>
                <input
                  value={editSessionSchedule}
                  onChange={(e) => setEditSessionSchedule(e.target.value)}
                  placeholder="Contoh: Hari 1 · 10:30"
                  className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="rounded-lg border border-line px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-deep"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-5 space-y-4">
            <h3 className="text-base font-bold text-ink">Konfirmasi Hapus</h3>
            <p className="text-sm text-ink-muted">
              Hapus {confirmDelete.type === 'participant' ? 'data' : 'absensi'}{' '}
              <strong className="text-ink">{confirmDelete.label}</strong>? Tindakan ini tidak bisa
              dibatalkan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg border border-line px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="rounded-lg bg-danger px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
  provisionCommitteeAuthUser,
  signInWithGoogle,
  signInWithUsername,
  signOutUser,
  testConnection,
} from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_EVENT_TITLE,
  DEFAULT_SESSIONS,
  generateParticipantCode,
  isValidParticipantCode,
  isValidUsername,
  normalizeCode,
  normalizeUsername,
  sanitizeText,
  type AdminRoleDoc,
  type DayAttendance,
  type EventSettings,
  type Gender,
  type Participant,
  type ParticipantKind,
  type SessionAttendance,
  type SessionItem,
  type UserRole,
} from '../lib/types';

export interface CheckInResult {
  ok: boolean;
  message: string;
  participant?: Participant;
  alreadyCheckedIn?: boolean;
  targetLabel?: string;
}

export interface NewParticipantInput {
  name: string;
  gender: Gender;
  origin: string;
  kind: ParticipantKind;
  position: string;
  customCode?: string;
}

interface MakestaContextValue {
  authReady: boolean;
  user: User | null;
  role: UserRole | null;
  isAdmin: boolean;
  isCommittee: boolean;
  settings: EventSettings;
  settingsInitialized: boolean;
  sessions: SessionItem[];
  participants: Participant[];
  sessionAtt: SessionAttendance[];
  dayAtt: DayAttendance[];
  admins: AdminRoleDoc[];
  loading: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  signInWithCredentials: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  initializeEventDefaults: () => Promise<void>;
  registerParticipant: (input: NewParticipantInput) => Promise<Participant>;
  bulkImportParticipants: (rows: NewParticipantInput[]) => Promise<number>;
  deleteParticipant: (code: string) => Promise<void>;
  setActiveSession: (sessionId: number) => Promise<void>;
  setActiveDay: (day: number) => Promise<void>;
  updateSessionDetails: (sessionId: number, name: string, schedule: string) => Promise<void>;
  checkInByCode: (rawCode: string) => Promise<CheckInResult>;
  deleteAttendance: (kind: ParticipantKind, attId: string) => Promise<void>;
  createCommitteeAccount: (
    username: string,
    password: string,
    displayName: string,
    role: UserRole
  ) => Promise<void>;
  upsertRole: (uid: string, email: string, displayName: string, role: UserRole) => Promise<void>;
  removeRole: (uid: string) => Promise<void>;
}

const DEFAULT_SETTINGS: EventSettings = {
  activeSessionId: 1,
  activeDay: 1,
  eventTitle: DEFAULT_EVENT_TITLE,
};

const MakestaContext = createContext<MakestaContextValue | null>(null);

export function MakestaProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);

  const [settings, setSettings] = useState<EventSettings>(DEFAULT_SETTINGS);
  const [settingsInitialized, setSettingsInitialized] = useState(false);
  const [sessions, setSessions] = useState<SessionItem[]>(DEFAULT_SESSIONS);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [sessionAtt, setSessionAtt] = useState<SessionAttendance[]>([]);
  const [dayAtt, setDayAtt] = useState<DayAttendance[]>([]);
  const [admins, setAdmins] = useState<AdminRoleDoc[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Startup connection check
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener & role resolution
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setRole(null);
        setAdmins([]);
        setAuthReady(true);
        return;
      }

      const isBootstrapped =
        currentUser.emailVerified === true &&
        currentUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      if (isBootstrapped) {
        setRole('admin');
        setAuthReady(true);
        return;
      }

      try {
        const roleSnap = await getDoc(doc(db, 'admins', currentUser.uid));
        if (roleSnap.exists()) {
          const data = roleSnap.data();
          setRole(data.role === 'admin' ? 'admin' : 'panitia');
        } else {
          setRole(null);
        }
      } catch {
        setRole(null);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Public real-time listeners for event dashboard & kiosk (all bounded with limit)
  useEffect(() => {
    let loadedSettings = false;
    let loadedSessions = false;
    let loadedParticipants = false;

    const markLoaded = () => {
      if (loadedSettings && loadedSessions && loadedParticipants) {
        setLoading(false);
      }
    };

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'event'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setSettings({
            activeSessionId: typeof d.activeSessionId === 'number' ? d.activeSessionId : 1,
            activeDay:
              typeof d.activeDay === 'number' ? Math.min(Math.max(d.activeDay, 1), 2) : 1,
            eventTitle: typeof d.eventTitle === 'string' ? d.eventTitle : DEFAULT_EVENT_TITLE,
            updatedAt: d.updatedAt,
          });
          setSettingsInitialized(true);
        } else {
          setSettings(DEFAULT_SETTINGS);
          setSettingsInitialized(false);
        }
        loadedSettings = true;
        markLoaded();
      },
      (err) => {
        console.error('Settings listener error:', err);
        setError('Gagal memuat pengaturan acara.');
        loadedSettings = true;
        markLoaded();
      }
    );

    const unsubSessions = onSnapshot(
      query(collection(db, 'sessions'), limit(20)),
      (snap) => {
        if (!snap.empty) {
          const list: SessionItem[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: Number(data.id ?? d.id),
                name: String(data.name ?? ''),
                schedule: String(data.schedule ?? ''),
                isActive: Boolean(data.isActive),
                updatedAt: data.updatedAt,
              };
            })
            .sort((a, b) => a.id - b.id);
          setSessions(list);
        } else {
          setSessions(DEFAULT_SESSIONS);
        }
        loadedSessions = true;
        markLoaded();
      },
      (err) => {
        console.error('Sessions listener error:', err);
        loadedSessions = true;
        markLoaded();
      }
    );

    const unsubParticipants = onSnapshot(
      query(collection(db, 'participants'), limit(500)),
      (snap) => {
        const list: Participant[] = snap.docs
          .map((d): Participant => {
            const data = d.data();
            return {
              code: String(data.code ?? d.id),
              name: String(data.name ?? ''),
              gender: (data.gender === 'P' ? 'P' : 'L') as Gender,
              origin: String(data.origin ?? ''),
              kind: (data.kind === 'panitia' ? 'panitia' : 'peserta') as ParticipantKind,
              position: String(data.position ?? ''),
              createdAt: data.createdAt,
              createdBy: String(data.createdBy ?? ''),
            };
          })
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() ?? 0;
            const tb = b.createdAt?.toMillis?.() ?? 0;
            return tb - ta || a.name.localeCompare(b.name);
          });
        setParticipants(list);
        loadedParticipants = true;
        markLoaded();
      },
      (err) => {
        console.error('Participants listener error:', err);
        setError('Gagal memuat data peserta.');
        loadedParticipants = true;
        markLoaded();
      }
    );

    const unsubSessionAtt = onSnapshot(
      query(collection(db, 'sessionAttendance'), limit(2000)),
      (snap) => {
        const list: SessionAttendance[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            participantCode: String(data.participantCode ?? ''),
            participantName: String(data.participantName ?? ''),
            kind: 'peserta',
            sessionId: Number(data.sessionId ?? 1),
            checkedInAt: data.checkedInAt,
            recordedBy: String(data.recordedBy ?? ''),
          };
        });
        setSessionAtt(list);
      },
      (err) => {
        console.error('Session attendance listener error:', err);
      }
    );

    const unsubDayAtt = onSnapshot(
      query(collection(db, 'dayAttendance'), limit(500)),
      (snap) => {
        const list: DayAttendance[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            participantCode: String(data.participantCode ?? ''),
            participantName: String(data.participantName ?? ''),
            kind: 'panitia',
            day: Number(data.day ?? 1),
            checkedInAt: data.checkedInAt,
            recordedBy: String(data.recordedBy ?? ''),
          };
        });
        setDayAtt(list);
      },
      (err) => {
        console.error('Day attendance listener error:', err);
      }
    );

    return () => {
      unsubSettings();
      unsubSessions();
      unsubParticipants();
      unsubSessionAtt();
      unsubDayAtt();
    };
  }, []);

  // Admin list listener (only when authenticated as admin)
  useEffect(() => {
    if (!authReady || role !== 'admin') {
      setAdmins([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'admins'), limit(100)),
      (snap) => {
        setAdmins(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              uid: d.id,
              email: String(data.email ?? ''),
              username: typeof data.username === 'string' ? data.username : undefined,
              displayName: String(data.displayName ?? ''),
              role: (data.role === 'admin' ? 'admin' : 'panitia') as UserRole,
              createdAt: data.createdAt,
            };
          })
        );
      },
      (err) => {
        console.error('Admins listener error:', err);
      }
    );
    return unsub;
  }, [authReady, role]);

  const isAdmin = role === 'admin';
  const isCommittee = role === 'admin' || role === 'panitia';

  const signIn = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const signInWithCredentials = useCallback(async (username: string, password: string) => {
    const clean = normalizeUsername(username);
    if (!isValidUsername(clean)) {
      throw new Error('Username minimal 3 karakter (huruf kecil, angka, titik, garis bawah, atau hubung).');
    }
    if (password.length < 6) {
      throw new Error('Password minimal 6 karakter.');
    }
    await signInWithUsername(clean, password);
  }, []);

  const signOut = useCallback(async () => {
    await signOutUser();
  }, []);

  const initializeEventDefaults = useCallback(async () => {
    if (!user) throw new Error('Silakan masuk terlebih dahulu.');
    const targetSessionId = settingsInitialized ? settings.activeSessionId : 1;
    const targetDay = settingsInitialized ? Math.min(Math.max(settings.activeDay, 1), 2) : 1;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'settings', 'event'), {
        activeSessionId: targetSessionId,
        activeDay: targetDay,
        eventTitle: settings.eventTitle || DEFAULT_EVENT_TITLE,
        updatedAt: serverTimestamp(),
      });
      for (const s of DEFAULT_SESSIONS) {
        batch.set(doc(db, 'sessions', String(s.id)), {
          id: s.id,
          name: s.name,
          schedule: s.schedule,
          isActive: s.id === targetSessionId,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/event');
    }
  }, [user, settingsInitialized, settings.activeSessionId, settings.activeDay, settings.eventTitle]);

  const registerParticipant = useCallback(
    async (input: NewParticipantInput): Promise<Participant> => {
      if (!user) throw new Error('Silakan masuk sebagai admin/panitia.');
      const cleanName = sanitizeText(input.name, BLUEPRINT_LIMITS.nameMax);
      if (!cleanName) throw new Error('Nama lengkap wajib diisi.');
      const cleanOrigin = sanitizeText(input.origin, BLUEPRINT_LIMITS.originMax);
      const cleanPosition =
        input.kind === 'panitia'
          ? sanitizeText(input.position, BLUEPRINT_LIMITS.positionMax)
          : '';
      const candidateCode = input.customCode
        ? normalizeCode(input.customCode)
        : generateParticipantCode(input.kind);
      if (!isValidParticipantCode(candidateCode)) {
        throw new Error('Kode tidak valid. Gunakan huruf kapital, angka, dan tanda hubung.');
      }

      const ref = doc(db, 'participants', candidateCode);
      try {
        const payload = {
          code: candidateCode,
          name: cleanName,
          gender: input.gender === 'P' ? 'P' : 'L',
          origin: cleanOrigin,
          kind: input.kind === 'panitia' ? 'panitia' : 'peserta',
          position: cleanPosition,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        };
        await setDoc(ref, payload);
        return {
          code: candidateCode,
          name: cleanName,
          gender: payload.gender as Gender,
          origin: cleanOrigin,
          kind: payload.kind as ParticipantKind,
          position: cleanPosition,
          createdBy: user.uid,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `participants/${candidateCode}`);
      }
    },
    [user]
  );

  const bulkImportParticipants = useCallback(
    async (rows: NewParticipantInput[]): Promise<number> => {
      if (!user) throw new Error('Silakan masuk sebagai admin/panitia.');
      if (!rows.length) return 0;

      const chunkSize = 400;
      let count = 0;
      const usedCodes = new Set(participants.map((p) => p.code));

      try {
        for (let i = 0; i < rows.length; i += chunkSize) {
          const batch = writeBatch(db);
          const slice = rows.slice(i, i + chunkSize);
          for (const row of slice) {
            const cleanName = sanitizeText(row.name, BLUEPRINT_LIMITS.nameMax);
            if (!cleanName) continue;
            let code = row.customCode ? normalizeCode(row.customCode) : '';
            if (!isValidParticipantCode(code) || usedCodes.has(code)) {
              do {
                code = generateParticipantCode(row.kind);
              } while (usedCodes.has(code));
            }
            usedCodes.add(code);
            batch.set(doc(db, 'participants', code), {
              code,
              name: cleanName,
              gender: row.gender === 'P' ? 'P' : 'L',
              origin: sanitizeText(row.origin, BLUEPRINT_LIMITS.originMax),
              kind: row.kind === 'panitia' ? 'panitia' : 'peserta',
              position:
                row.kind === 'panitia'
                  ? sanitizeText(row.position, BLUEPRINT_LIMITS.positionMax)
                  : '',
              createdAt: serverTimestamp(),
              createdBy: user.uid,
            });
            count++;
          }
          await batch.commit();
        }
        return count;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'participants');
      }
    },
    [user, participants]
  );

  const deleteParticipant = useCallback(
    async (code: string) => {
      if (!isAdmin) throw new Error('Hanya admin yang dapat menghapus data.');
      try {
        await deleteDoc(doc(db, 'participants', code));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `participants/${code}`);
      }
    },
    [isAdmin]
  );

  const setActiveSession = useCallback(
    async (sessionId: number) => {
      if (!user) throw new Error('Silakan masuk sebagai admin/panitia.');
      if (sessionId < 1 || sessionId > 11) return;
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'settings', 'event'), {
          activeSessionId: sessionId,
          activeDay: settings.activeDay,
          eventTitle: settings.eventTitle || DEFAULT_EVENT_TITLE,
          updatedAt: serverTimestamp(),
        });
        for (const s of sessions) {
          batch.set(doc(db, 'sessions', String(s.id)), {
            id: s.id,
            name: s.name,
            schedule: s.schedule || '',
            isActive: s.id === sessionId,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'settings/event');
      }
    },
    [user, settings.activeDay, settings.eventTitle, sessions]
  );

  const setActiveDay = useCallback(
    async (day: number) => {
      if (!user) throw new Error('Silakan masuk sebagai admin/panitia.');
      if (day < 1 || day > 2) return;
      try {
        await setDoc(doc(db, 'settings', 'event'), {
          activeSessionId: settings.activeSessionId,
          activeDay: day,
          eventTitle: settings.eventTitle || DEFAULT_EVENT_TITLE,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'settings/event');
      }
    },
    [user, settings.activeSessionId, settings.eventTitle]
  );

  const updateSessionDetails = useCallback(
    async (sessionId: number, name: string, schedule: string) => {
      if (!user) throw new Error('Silakan masuk sebagai admin/panitia.');
      const cleanName = sanitizeText(name, BLUEPRINT_LIMITS.sessionNameMax);
      const cleanSchedule = sanitizeText(schedule, BLUEPRINT_LIMITS.scheduleMax);
      if (!cleanName) throw new Error('Nama sesi wajib diisi.');
      try {
        const existing = sessions.find((s) => s.id === sessionId);
        await updateDoc(doc(db, 'sessions', String(sessionId)), {
          name: cleanName,
          schedule: cleanSchedule,
          isActive: existing?.isActive ?? sessionId === settings.activeSessionId,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `sessions/${sessionId}`);
      }
    },
    [user, sessions, settings.activeSessionId]
  );

  const checkInByCode = useCallback(
    async (rawCode: string): Promise<CheckInResult> => {
      const code = normalizeCode(rawCode);
      if (!isValidParticipantCode(code)) {
        return { ok: false, message: 'Format kode tidak valid. Contoh: MKS-AB12CD.' };
      }

      try {
        const pSnap = await getDoc(doc(db, 'participants', code));
        if (!pSnap.exists()) {
          return { ok: false, message: `Kode ${code} tidak terdaftar.` };
        }
        const pd = pSnap.data();
        const participant: Participant = {
          code: String(pd.code ?? code),
          name: String(pd.name ?? ''),
          gender: pd.gender === 'P' ? 'P' : 'L',
          origin: String(pd.origin ?? ''),
          kind: pd.kind === 'panitia' ? 'panitia' : 'peserta',
          position: String(pd.position ?? ''),
          createdBy: String(pd.createdBy ?? ''),
        };

        // Always read fresh active settings to avoid stale state rejections
        const setSnap = await getDoc(doc(db, 'settings', 'event'));
        if (!setSnap.exists()) {
          return {
            ok: false,
            message: 'Sesi acara belum diinisialisasi oleh admin.',
            participant,
          };
        }
        const currentSettings = setSnap.data();
        const activeSessionId = Number(currentSettings.activeSessionId ?? 1);
        const activeDay = Number(currentSettings.activeDay ?? 1);

        if (participant.kind === 'peserta') {
          const attId = `${participant.code}_${activeSessionId}`;
          const attRef = doc(db, 'sessionAttendance', attId);
          const existingSnap = await getDoc(attRef);
          const activeSessionName =
            sessions.find((s) => s.id === activeSessionId)?.name ?? `Sesi ${activeSessionId}`;

          if (existingSnap.exists()) {
            return {
              ok: false,
              alreadyCheckedIn: true,
              participant,
              targetLabel: activeSessionName,
              message: `${participant.name} sudah tercatat hadir di ${activeSessionName}.`,
            };
          }

          await setDoc(attRef, {
            participantCode: participant.code,
            participantName: participant.name,
            kind: 'peserta',
            sessionId: activeSessionId,
            checkedInAt: serverTimestamp(),
            recordedBy: user?.uid ?? 'self-scan',
          });

          return {
            ok: true,
            participant,
            targetLabel: activeSessionName,
            message: `Hadir tercatat: ${participant.name} · ${activeSessionName}`,
          };
        } else {
          const attId = `${participant.code}_H${activeDay}`;
          const attRef = doc(db, 'dayAttendance', attId);
          const existingSnap = await getDoc(attRef);
          const dayLabel = `Hari ke-${activeDay}`;

          if (existingSnap.exists()) {
            return {
              ok: false,
              alreadyCheckedIn: true,
              participant,
              targetLabel: dayLabel,
              message: `${participant.name} sudah tercatat hadir (${dayLabel}).`,
            };
          }

          await setDoc(attRef, {
            participantCode: participant.code,
            participantName: participant.name,
            kind: 'panitia',
            day: activeDay,
            checkedInAt: serverTimestamp(),
            recordedBy: user?.uid ?? 'self-scan',
          });

          return {
            ok: true,
            participant,
            targetLabel: dayLabel,
            message: `Panitia hadir: ${participant.name} · ${dayLabel}`,
          };
        }
      } catch (err) {
        console.error('Check-in error:', err);
        return {
          ok: false,
          message:
            err instanceof Error && err.message.includes('permission')
              ? 'Absensi ditolak oleh aturan keamanan. Pastikan sesi aktif sudah diatur admin.'
              : 'Gagal menyimpan absensi. Periksa koneksi internet dan coba lagi.',
        };
      }
    },
    [sessions, user]
  );

  const deleteAttendance = useCallback(
    async (kind: ParticipantKind, attId: string) => {
      if (!isAdmin) throw new Error('Hanya admin yang dapat menghapus absensi.');
      const col = kind === 'peserta' ? 'sessionAttendance' : 'dayAttendance';
      try {
        await deleteDoc(doc(db, col, attId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `${col}/${attId}`);
      }
    },
    [isAdmin]
  );

  const createCommitteeAccount = useCallback(
    async (username: string, password: string, displayName: string, targetRole: UserRole) => {
      if (!isAdmin) throw new Error('Hanya admin yang dapat membuat akun panitia.');
      const cleanUsername = normalizeUsername(username);
      if (!isValidUsername(cleanUsername)) {
        throw new Error(
          'Username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).'
        );
      }
      if (password.length < 6) {
        throw new Error('Password minimal 6 karakter.');
      }
      const cleanName = sanitizeText(displayName, BLUEPRINT_LIMITS.nameMax);
      if (!cleanName) throw new Error('Nama panitia wajib diisi.');

      const { uid, email } = await provisionCommitteeAuthUser(cleanUsername, password);
      try {
        await setDoc(doc(db, 'admins', uid), {
          email,
          username: cleanUsername,
          displayName: cleanName,
          role: targetRole,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
      }
    },
    [isAdmin]
  );

  const upsertRole = useCallback(
    async (uid: string, email: string, displayName: string, targetRole: UserRole) => {
      if (!isAdmin) throw new Error('Hanya admin yang dapat mengatur peran.');
      const cleanUid = uid.trim();
      if (!cleanUid) throw new Error('UID wajib diisi.');
      try {
        await setDoc(doc(db, 'admins', cleanUid), {
          email: sanitizeText(email, BLUEPRINT_LIMITS.emailMax),
          displayName: sanitizeText(displayName, BLUEPRINT_LIMITS.nameMax),
          role: targetRole,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admins/${cleanUid}`);
      }
    },
    [isAdmin]
  );

  const removeRole = useCallback(
    async (uid: string) => {
      if (!isAdmin) throw new Error('Hanya admin yang dapat menghapus peran.');
      try {
        await deleteDoc(doc(db, 'admins', uid));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `admins/${uid}`);
      }
    },
    [isAdmin]
  );

  const value = useMemo<MakestaContextValue>(
    () => ({
      authReady,
      user,
      role,
      isAdmin,
      isCommittee,
      settings,
      settingsInitialized,
      sessions,
      participants,
      sessionAtt,
      dayAtt,
      admins,
      loading,
      error,
      signIn,
      signInWithCredentials,
      signOut,
      initializeEventDefaults,
      registerParticipant,
      bulkImportParticipants,
      deleteParticipant,
      setActiveSession,
      setActiveDay,
      updateSessionDetails,
      checkInByCode,
      deleteAttendance,
      createCommitteeAccount,
      upsertRole,
      removeRole,
    }),
    [
      authReady,
      user,
      role,
      isAdmin,
      isCommittee,
      settings,
      settingsInitialized,
      sessions,
      participants,
      sessionAtt,
      dayAtt,
      admins,
      loading,
      error,
      signIn,
      signInWithCredentials,
      signOut,
      initializeEventDefaults,
      registerParticipant,
      bulkImportParticipants,
      deleteParticipant,
      setActiveSession,
      setActiveDay,
      updateSessionDetails,
      checkInByCode,
      deleteAttendance,
      createCommitteeAccount,
      upsertRole,
      removeRole,
    ]
  );

  return <MakestaContext.Provider value={value}>{children}</MakestaContext.Provider>;
}

export function useMakesta(): MakestaContextValue {
  const ctx = useContext(MakestaContext);
  if (!ctx) throw new Error('useMakesta must be used inside MakestaProvider');
  return ctx;
}

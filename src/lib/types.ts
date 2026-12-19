import type { Timestamp } from 'firebase/firestore';

export type ParticipantKind = 'peserta' | 'panitia';
export type Gender = 'L' | 'P';
export type UserRole = 'admin' | 'panitia';

export const BLUEPRINT_LIMITS = {
  codeMin: 4,
  codeMax: 32,
  codePattern: /^[A-Z0-9-]+$/,
  nameMax: 120,
  originMax: 120,
  positionMax: 120,
  sessionNameMax: 120,
  scheduleMax: 80,
  eventTitleMax: 120,
  emailMax: 160,
  uidMax: 128,
  usernameMin: 3,
  usernameMax: 40,
  usernamePattern: /^[a-z0-9._-]+$/,
} as const;

export interface AdminRoleDoc {
  uid: string;
  email: string;
  username?: string;
  displayName: string;
  role: UserRole;
  createdAt?: Timestamp;
}

export interface EventSettings {
  activeSessionId: number;
  activeDay: number;
  eventTitle: string;
  updatedAt?: Timestamp;
}

export interface SessionItem {
  id: number;
  name: string;
  schedule: string;
  isActive: boolean;
  updatedAt?: Timestamp;
}

export interface Participant {
  code: string;
  name: string;
  gender: Gender;
  origin: string;
  kind: ParticipantKind;
  position: string;
  createdAt?: Timestamp;
  createdBy: string;
}

export interface SessionAttendance {
  id: string;
  participantCode: string;
  participantName: string;
  kind: 'peserta';
  sessionId: number;
  checkedInAt?: Timestamp;
  recordedBy: string;
}

export interface DayAttendance {
  id: string;
  participantCode: string;
  participantName: string;
  kind: 'panitia';
  day: number;
  checkedInAt?: Timestamp;
  recordedBy: string;
}

export const DEFAULT_EVENT_TITLE = 'Makesta Raya';

export const DEFAULT_SESSIONS: Omit<SessionItem, 'updatedAt'>[] = [
  { id: 1, name: 'Pembukaan & Kontrak Belajar', schedule: 'Hari 1 · 08:30', isActive: true },
  { id: 2, name: 'Ke-NU-an I', schedule: 'Hari 1 · 10:30', isActive: false },
  { id: 3, name: 'Ke-Aswaja-an I', schedule: 'Hari 1 · 13:30', isActive: false },
  { id: 4, name: 'Ke-IPNU/IPPNU-an I', schedule: 'Hari 1 · 15:30', isActive: false },
  { id: 5, name: 'Ke-Organisasian', schedule: 'Hari 1 · 19:30', isActive: false },
  { id: 6, name: 'Kepemimpinan', schedule: 'Hari 2 · 08:00', isActive: false },
  { id: 7, name: 'Kebangsaan', schedule: 'Hari 2 · 10:30', isActive: false },
  { id: 8, name: 'Analisis Sosial', schedule: 'Hari 2 · 13:00', isActive: false },
  { id: 9, name: 'Analisis Diri', schedule: 'Hari 2 · 14:15', isActive: false },
  { id: 10, name: 'Study Gender', schedule: 'Hari 2 · 15:15', isActive: false },
  { id: 11, name: 'Penutupan & Pengukuhan', schedule: 'Hari 2 · 16:15', isActive: false },
];

export function generateParticipantCode(kind: ParticipantKind): string {
  const prefix = kind === 'panitia' ? 'PAN' : 'MKS';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const randomValues = new Uint8Array(6);
  crypto.getRandomValues(randomValues);
  for (let i = 0; i < 6; i++) {
    suffix += chars[randomValues[i] % chars.length];
  }
  return `${prefix}-${suffix}`;
}

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function sanitizeText(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}

export function isValidParticipantCode(code: string): boolean {
  return (
    code.length >= BLUEPRINT_LIMITS.codeMin &&
    code.length <= BLUEPRINT_LIMITS.codeMax &&
    BLUEPRINT_LIMITS.codePattern.test(code)
  );
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
}

export function isValidUsername(username: string): boolean {
  return (
    username.length >= BLUEPRINT_LIMITS.usernameMin &&
    username.length <= BLUEPRINT_LIMITS.usernameMax &&
    BLUEPRINT_LIMITS.usernamePattern.test(username)
  );
}

export function usernameToEmail(username: string): string {
  const clean = normalizeUsername(username);
  return `${clean}@makesta.local`;
}

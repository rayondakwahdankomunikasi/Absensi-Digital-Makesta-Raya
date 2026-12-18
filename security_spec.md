# Makesta Raya Firestore Security Specification

## 1. Data Invariants

1. **Global Default Deny**: Any unmatched path or operation is rejected.
2. **Verified Admin Bootstrap**: Only the verified email `rayondakom2025@gmail.com` (`request.auth.token.email_verified == true`) or an existing UID in `/admins/{uid}` with `role == 'admin'` can manage admin/panitia roles, delete participants, or delete attendance records.
3. **Committee Operational Access**: Users in `/admins/{uid}` (role `'admin'` or `'panitia'`) plus the bootstrapped admin can register participants/panitia, update badge info, change the active session/day, and edit session names/schedules.
4. **Public Badge Readability Without PII**: `/participants` stores only public event badge metadata (`code`, `name`, `gender`, `origin`, `kind`, `position`). No email, phone number, or home address is stored. Queries are bounded (`limit <= 500`).
5. **Deterministic Duplicate-Proof Check-In**:
   - `/sessionAttendance/{attId}` requires `attId == participantCode + '_' + string(sessionId)`, the referenced participant must exist with `kind == 'peserta'`, `sessionId` must equal `/settings/event.activeSessionId`, and `checkedInAt == request.time`.
   - `/dayAttendance/{attId}` requires `attId == participantCode + '_H' + string(day)`, the referenced participant must exist with `kind == 'panitia'`, `day` must equal `/settings/event.activeDay`, and `checkedInAt == request.time`.
6. **Immutability**: `createdAt`, `createdBy`, and `code` on `/participants` are immutable after creation. Attendance records cannot be updated once created; only an admin can delete them.
7. **Strict Validation & Anti-Shadow Fields**: Every `create` verifies `keys().hasAll(...) && keys().hasOnly(...)` and every `update` verifies `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity](incoming())`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)

1. **Self-Promote Admin**: Signed-in non-admin writes `/admins/{ownUid}` with `{ "role": "admin", "email": "attacker@example.com" }`.
2. **Email Spoof**: User with `email: "rayondakom2025@gmail.com"` and `email_verified: false` attempts to delete a participant.
3. **Shadow Field on Participant**: Admin creates `/participants/MKS-TEST01` with extra key `"isVip": true`.
4. **Participant ID Poisoning**: Creating `/participants/bad id with spaces!!!` or >32 char ID.
5. **Fake CreatedBy**: Panitia creates participant with `createdBy: "someone-else-uid"`.
6. **Wrong Timestamp**: Check-in submitted with client-forged `checkedInAt` timestamp in the past.
7. **Check-in Non-Existent Code**: Submitting `/sessionAttendance/MKS-GHOST_1` when `/participants/MKS-GHOST` does not exist.
8. **Cross-Kind Check-in**: Submitting a `panitia` code into `/sessionAttendance` or a `peserta` code into `/dayAttendance`.
9. **Wrong Active Session**: Submitting check-in for session `5` while `/settings/event.activeSessionId` is `1`.
10. **Non-Deterministic Attendance ID**: Submitting `/sessionAttendance/RANDOM-ID` instead of `MKS-AB12CD_1` to bypass duplicate prevention.
11. **Mutate Attendance Record**: Attempting `update` on an existing `/sessionAttendance` record.
12. **Unbounded List Scrape**: Querying `/participants` or `/sessionAttendance` with no limit or `limit > max`.

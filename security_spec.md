# RADIG-MADITA Security Specification (Phase 0)

## 1. Data Invariants
1. **Master Gate & Verified Identity**: All Firestore operations require `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Zero Self-Assigned Roles**: Non-admin users cannot set `role: 'operator'` on `/userBindings/{uid}` without matching an operator-controlled secret in `/accountSecrets` (or matching the bootstrapped admin email `mdtulawusthadarulhikmah@gmail.com`).
3. **Class & Subject Isolation (Privacy)**:
   - `wali_kelas` can ONLY read/write `/students`, `/scores`, `/monthlyAttendance`, `/attendanceNotes`, `/waliPublic`, `/subjects`, `/assignments` matching their assigned `classKey` in `/waliScopes/{waliId}`.
   - `guru_mapel` can ONLY read `/students` and `/subjects` in their `assignedClassKeys` and ONLY read/write `/scores` matching their exact `assignmentKey` in `assignedMapelKeys` inside `/guruScopes/{guruId}`.
   - `guru_mapel` CANNOT read `/attendanceNotes` (Sikap Spiritual, Sikap Sosial, Catatan Wali Kelas) or `/waliProfiles` / other teachers' `/guruProfiles`.
   - `/accountSecrets` and `/operatorVault` are strictly readable and writable ONLY by `isOperator()`.
4. **Immutable Relational Keys**: Updates to `/scores`, `/monthlyAttendance`, `/attendanceNotes`, `/userBindings` cannot reassign `studentId`, `mapelId`, `classKey`, `assignmentKey`, or `uid`.
5. **Server Timestamps & Attribution**: All `updatedAt` fields must equal `request.time`, and mutable entries (`scores`, `monthlyAttendance`, `attendanceNotes`) must enforce `updatedBy == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Result in PERMISSION_DENIED)
1. **Unauthenticated read/write** (`auth == null`) on `/students/st-1`.
2. **Email Spoofing**: `auth.token.email == 'mdtulawusthadarulhikmah@gmail.com'` with `email_verified: false` writing `/madrasahSettings/global`.
3. **Privilege Escalation**: Guru Mapel writing `/userBindings/{uid}` with `role: 'operator'` and fake `verifierHash`.
4. **Cross-Class Student Snooping**: Wali Kelas `Ula_1` listing `/students` without `classKey == 'Ula_1'` filter (or reading `Ula_4` student).
5. **Cross-Subject Score Tampering**: Guru Mapel `gr-1` (assigned `Ula_1_mp-u1-2`) writing `/scores/{id}` with `assignmentKey: 'Ula_1_mp-u1-1'`.
6. **Guru Reading Wali Private Notes**: Guru Mapel `gr-1` reading `/attendanceNotes/{id}`.
7. **PII Scraping**: Guru Mapel `gr-1` reading `/guruProfiles/gr-2` or `/waliProfiles/wk-ula-1` (`nik`, `noHp`).
8. **Secret Credential Leak**: Non-operator reading `/accountSecrets/operator_admin` or `/operatorVault/op-1`.
9. **Shadow Update / Ghost Field Injection**: Wali Kelas updating `/scores/{id}` with extra field `isAdminApproved: true`.
10. **Score Boundary / Value Poisoning**: Guru Mapel writing `nilaiAkhir: 999` or string `100` or 2KB `catatan` (> 400 chars).
11. **Path ID Poisoning**: Creating `/scores/` with document ID `invalid id with spaces!` or > 128 chars.
12. **Client Timestamp Forgery / Attribution Spoof**: Writing `/scores/{id}` with `updatedBy: 'someone-else'` or client timestamp instead of `request.time`.

// Phase 0 Payload-First Security TDD Vectors for RADIG-MADITA Firestore Rules
// Verifies schema invariants, role isolation, and Dirty Dozen rejection rules.

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  reason: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated access rejected',
    collection: 'students',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'request.auth == null fails isVerifiedUser() master gate',
  },
  {
    id: 2,
    name: 'Unverified admin email spoof rejected',
    collection: 'madrasahSettings',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'request.auth.token.email_verified == true is mandatory',
  },
  {
    id: 3,
    name: 'Self-assigned operator role rejected',
    collection: 'userBindings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Operator binding requires isBootstrappedAdmin() or matching accountSecrets verifierHash',
  },
  {
    id: 4,
    name: 'Wali Kelas cross-class student read rejected',
    collection: 'students',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'Wali Kelas Ula_1 cannot access Ula_4 classKey',
  },
  {
    id: 5,
    name: 'Guru Mapel cross-subject score write rejected',
    collection: 'scores',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'assignmentKey must belong to myGuruAssignedMapelKeys()',
  },
  {
    id: 6,
    name: 'Guru Mapel reading Wali private notes rejected',
    collection: 'attendanceNotes',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'attendanceNotes strictly restricted to isOperator() or active Wali Kelas of classKey',
  },
  {
    id: 7,
    name: 'Cross-teacher PII profile read rejected',
    collection: 'guruProfiles',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'Only operator or matching accountId may read guruProfiles',
  },
  {
    id: 8,
    name: 'Account secrets read by non-operator rejected',
    collection: 'accountSecrets',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'accountSecrets is exclusively readable by isOperator()',
  },
  {
    id: 9,
    name: 'Shadow ghost field injection rejected',
    collection: 'scores',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidScore() enforces keys().hasOnly() and affectedKeys().hasOnly()',
  },
  {
    id: 10,
    name: 'Score range and catatan length poisoning rejected',
    collection: 'scores',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'nilaiAkhir bounded 0..100 and catatan.size() <= 400',
  },
  {
    id: 11,
    name: 'Document ID path poisoning rejected',
    collection: 'scores',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId(scoreId) enforces ^[a-zA-Z0-9_\\-]+$ and <= 128 chars',
  },
  {
    id: 12,
    name: 'Timestamp forgery and updatedBy spoof rejected',
    collection: 'monthlyAttendance',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'updatedAt == request.time and updatedBy == request.auth.uid required',
  },
];

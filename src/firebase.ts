import {initializeApp} from 'firebase/app';
import {getAuth, GoogleAuthProvider} from 'firebase/auth';
import {doc, getDocFromServer, getFirestore} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'mdtulawusthadarulhikmah@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function formatFirestoreErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  let parsedError = raw;
  let path = '';
  try {
    const obj = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (obj && typeof obj.error === 'string') {
      parsedError = obj.error;
      path = obj.path ? ` (${obj.path})` : '';
    }
  } catch {
    // Bukan JSON
  }

  const lower = parsedError.toLowerCase();
  if (lower.includes('permission_denied') || lower.includes('missing or insufficient permissions')) {
    return `Akses ditolak server Firebase${path}. Pastikan akun Anda memiliki izin aktif dan data kolom sesuai ketentuan.`;
  }
  if (lower.includes('quota') || lower.includes('resource_exhausted')) {
    return 'Kuota harian database Firebase sedang penuh. Coba lagi nanti atau cek kuota project Firebase Anda.';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Koneksi ke server Firebase terganggu/offline. Periksa internet Anda lalu coba lagi.';
  }
  if (lower.includes('invalid-argument') || lower.includes('maximum') || lower.includes('too large')) {
    return `Sebagian data terlalu besar atau tidak valid saat dikirim ke server${path}.`;
  }
  return `${parsedError}${path}`;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(formatFirestoreErrorMessage(JSON.stringify(errInfo)));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (Firestore offline).');
    }
  }
}

void testConnection();

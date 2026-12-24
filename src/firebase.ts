import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  enableNetwork,
  Firestore,
  FirestoreSettings,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { notifyError } from './utils/feedbackToast';

export const OWNER_EMAIL = 'pramodkumar198524@gmail.com';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  const databaseId = firebaseConfig.firestoreDatabaseId;
  const baseSettings: FirestoreSettings = {
    experimentalAutoDetectLongPolling: true,
    ignoreUndefinedProperties: true,
  };

  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          ...baseSettings,
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        databaseId,
      );
    } catch {
      // Fallback to memory cache if IndexedDB is unavailable/blocked in iframe or already initialized
    }
  }

  try {
    return initializeFirestore(
      app,
      {
        ...baseSettings,
        localCache: memoryLocalCache(),
      },
      databaseId,
    );
  } catch {
    return getFirestore(app, databaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isOfflineFirestoreError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: string }).code).toLowerCase() : '';
  const msg = 'message' in error ? String((error as { message?: string }).message).toLowerCase() : '';
  return (
    code === 'unavailable' ||
    code === 'auth/network-request-failed' ||
    msg.includes('client is offline') ||
    msg.includes('the operation could not be completed') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('backend didn\'t respond') ||
    msg.includes('fetching auth token failed') ||
    msg.includes('auth/network-request-failed') ||
    msg.includes('network-request-failed') ||
    msg.includes('network error')
  );
}

let onlineRetryScheduled = false;

export async function ensureAuthTokenReady(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  try {
    await auth.authStateReady();
    if (auth.currentUser) {
      await auth.currentUser.getIdToken();
    }
    return true;
  } catch (error) {
    if (isOfflineFirestoreError(error)) {
      return false;
    }
    return true;
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  return signOut(auth);
}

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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (path !== 'test/connection') {
    notifyError(errInfo, 'Database Error');
  }
  throw new Error(JSON.stringify(errInfo));
}

let lastHealthyCheckAt = 0;
let pendingReachableCheck: Promise<boolean> | null = null;
let visibilityRetryScheduled = false;

function scheduleConnectionRetryOnOnline(): void {
  if (typeof window === 'undefined') return;
  if (!onlineRetryScheduled) {
    onlineRetryScheduled = true;
    window.addEventListener(
      'online',
      () => {
        onlineRetryScheduled = false;
        lastHealthyCheckAt = 0;
        void enableNetwork(db).catch(() => undefined);
        void testConnection(0);
      },
      { once: true },
    );
  }

  if (typeof document !== 'undefined' && !visibilityRetryScheduled) {
    visibilityRetryScheduled = true;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        document.removeEventListener('visibilitychange', onVisibility);
        visibilityRetryScheduled = false;
        if (typeof navigator === 'undefined' || navigator.onLine) {
          lastHealthyCheckAt = 0;
          void enableNetwork(db).catch(() => undefined);
          void testConnection(0);
        } else {
          scheduleConnectionRetryOnOnline();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
  }
}

async function isFirestoreEndpointHealthy(): Promise<boolean> {
  if (typeof fetch === 'undefined') return true;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents/test/connection`;
    const res = await fetch(endpoint, {
      method: 'GET',
      cache: 'no-store',
      ...(controller ? { signal: controller.signal } : {}),
    });
    // 200 (readable), 403 (rules enforcing permissions), or 404 (doc missing) means backend & config are reachable
    return res.status === 200 || res.status === 403 || res.status === 404;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function ensureFirestoreReachable(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    lastHealthyCheckAt = 0;
    scheduleConnectionRetryOnOnline();
    return false;
  }

  const tokenReady = await ensureAuthTokenReady();
  if (!tokenReady) {
    lastHealthyCheckAt = 0;
    scheduleConnectionRetryOnOnline();
    return false;
  }

  if (Date.now() - lastHealthyCheckAt < 30_000) {
    return true;
  }

  if (!pendingReachableCheck) {
    pendingReachableCheck = (async () => {
      try {
        let ok = await isFirestoreEndpointHealthy();
        if (!ok && (typeof navigator === 'undefined' || navigator.onLine)) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          ok = await isFirestoreEndpointHealthy();
        }
        if (ok) {
          lastHealthyCheckAt = Date.now();
        } else {
          scheduleConnectionRetryOnOnline();
        }
        return ok;
      } catch {
        scheduleConnectionRetryOnOnline();
        return false;
      } finally {
        pendingReachableCheck = null;
      }
    })();
  }

  return pendingReachableCheck;
}

let connectionProbeInFlight = false;
let sdkConnectedHealthy = false;

export function markFirestoreOnline(): void {
  sdkConnectedHealthy = true;
  lastHealthyCheckAt = Date.now();
}

export function isFirestoreOnline(): boolean {
  return sdkConnectedHealthy;
}

async function testConnection(attempt = 0): Promise<void> {
  if (attempt === 0 && (connectionProbeInFlight || sdkConnectedHealthy)) return;
  if (attempt === 0) connectionProbeInFlight = true;

  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      lastHealthyCheckAt = 0;
      sdkConnectedHealthy = false;
      scheduleConnectionRetryOnOnline();
      return;
    }

    const reachable = await ensureFirestoreReachable();
    if (sdkConnectedHealthy) return;
    if (!reachable) {
      if (attempt < 1 && (typeof navigator === 'undefined' || navigator.onLine)) {
        await new Promise((resolve) => setTimeout(resolve, 2500));
        return testConnection(attempt + 1);
      }
      return;
    }

    await getDocFromServer(doc(db, 'test', 'connection'));
    markFirestoreOnline();
  } catch (error) {
    if (isOfflineFirestoreError(error)) {
      lastHealthyCheckAt = 0;
      sdkConnectedHealthy = false;
      scheduleConnectionRetryOnOnline();
    } else {
      // Any non-offline response (such as permission-denied on test/connection) proves the SDK reached the server
      markFirestoreOnline();
    }
  } finally {
    if (attempt === 0) connectionProbeInFlight = false;
  }
}

if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    if (!sdkConnectedHealthy) {
      void testConnection();
    }
  }, 15000);
}

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';

export type AlertLogChannel =
  | 'email'
  | 'sms'
  | 'whatsapp'
  | 'webhook_razorpay'
  | 'webhook_cashfree';

export interface PersistentAlertLog {
  id: string;
  channel: AlertLogChannel;
  status: string;
  reference: string;
  summary: string;
  source: 'client' | 'server';
  atIso: string;
  createdByUid?: string;
}

const COLLECTION = 'alertLogs';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `log_${Date.now()}`;
}

export async function persistAlertLog(entry: {
  id?: string;
  channel: AlertLogChannel;
  status: string;
  reference: string;
  summary: string;
  source: 'client' | 'server';
  atIso?: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;

  const docId = sanitizeId(
    entry.id || `${entry.channel}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  );
  const atIso = (entry.atIso || new Date().toISOString()).slice(0, 40);

  try {
    await setDoc(
      doc(db, COLLECTION, docId),
      {
        channel: entry.channel,
        status: String(entry.status || 'logged').slice(0, 60),
        reference: String(entry.reference || 'ORDER').slice(0, 60),
        summary: String(entry.summary || '').slice(0, 400),
        source: entry.source,
        atIso,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
      },
      { merge: true },
    );
    return true;
  } catch {
    return false;
  }
}

export async function fetchPersistentAlertLogs(max = 120): Promise<PersistentAlertLog[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];
  try {
    const q = query(collection(db, COLLECTION), orderBy('createdAt', 'desc'), limit(max));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Partial<PersistentAlertLog>;
      return {
        id: d.id,
        channel: (data.channel || 'email') as AlertLogChannel,
        status: String(data.status || 'logged'),
        reference: String(data.reference || 'ORDER'),
        summary: String(data.summary || ''),
        source: data.source === 'server' ? 'server' : 'client',
        atIso: String(data.atIso || new Date().toISOString()),
        createdByUid: data.createdByUid,
      };
    });
  } catch {
    return [];
  }
}

export async function syncServerEventsToFirestore(
  serverEvents: {
    id: string;
    channel: AlertLogChannel;
    status: string;
    reference: string;
    summary: string;
    atIso: string;
  }[],
  existingIds: Set<string>,
): Promise<number> {
  let synced = 0;
  for (const ev of serverEvents) {
    const docId = sanitizeId(`srv_${ev.id}`);
    if (existingIds.has(docId)) continue;
    const ok = await persistAlertLog({
      id: docId,
      channel: ev.channel,
      status: ev.status,
      reference: ev.reference,
      summary: ev.summary,
      source: 'server',
      atIso: ev.atIso,
    });
    if (ok) {
      existingIds.add(docId);
      synced += 1;
    }
  }
  return synced;
}

export async function clearPersistentAlertLogs(): Promise<number> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return 0;
  let removed = 0;
  try {
    const q = query(collection(db, COLLECTION), limit(200));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
      removed += 1;
    }
  } catch {
    // Caller may not have delete permission
  }
  return removed;
}

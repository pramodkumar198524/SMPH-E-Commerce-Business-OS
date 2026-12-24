import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { NextFunction, Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OWNER_EMAIL = 'pramodkumar198524@gmail.com';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  idToken: string;
}

export interface AuthedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
}

interface FirebaseMeta {
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedMeta: FirebaseMeta | null = null;
function getFirebaseMeta(): FirebaseMeta | null {
  if (cachedMeta) return cachedMeta;
  try {
    const raw = fs.readFileSync(
      path.resolve(__dirname, '..', 'firebase-applet-config.json'),
      'utf-8',
    );
    const parsed = JSON.parse(raw) as Partial<FirebaseMeta>;
    if (parsed.projectId && parsed.firestoreDatabaseId) {
      cachedMeta = {
        projectId: parsed.projectId,
        firestoreDatabaseId: parsed.firestoreDatabaseId,
      };
      return cachedMeta;
    }
  } catch {
    // Config missing
  }
  return null;
}

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;
async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(6000) });
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase public signing certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.min(Math.max(Number(maxAgeMatch[1]), 300), 86400) : 3600;
  certCache = { certs, expiresAt: now + ttlSec * 1000 };
  return certs;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64');
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  const meta = getFirebaseMeta();
  if (!meta) {
    throw new Error('Firebase project config is unavailable on server.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported token signing algorithm.');
  }

  let certs = await getGooglePublicCerts(false);
  let cert = certs[header.kid];
  if (!cert) {
    certs = await getGooglePublicCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error('Token signing key not recognized.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValidSig = verifier.verify(cert, decodeBase64Url(sigB64));
  if (!isValidSig) {
    throw new Error('Invalid authentication token signature.');
  }

  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf-8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${meta.projectId}`;
  if (payload.aud !== meta.projectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 30) {
    throw new Error('Authentication token expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issue time.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    idToken,
  };
}

function extractBearerToken(req: Request): string {
  const header = String(req.headers.authorization || '').trim();
  if (!header.toLowerCase().startsWith('bearer ')) return '';
  return header.slice(7).trim();
}

export async function requireFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, error: 'Authentication required. Please sign in.' });
    return;
  }
  try {
    const user = await verifyFirebaseIdToken(token);
    if (!user.emailVerified) {
      res.status(403).json({ ok: false, error: 'Verified email required.' });
      return;
    }
    req.firebaseUser = user;
    next();
  } catch (err) {
    res.status(401).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid authentication token.',
    });
  }
}

async function isFirestoreAdmin(user: VerifiedFirebaseUser): Promise<boolean> {
  if (user.email === OWNER_EMAIL) return true;
  const meta = getFirebaseMeta();
  if (!meta) return false;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    meta.projectId,
  )}/databases/${encodeURIComponent(meta.firestoreDatabaseId)}/documents/admins/${encodeURIComponent(user.uid)}`;
  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${user.idToken}` },
      signal: AbortSignal.timeout(4000),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function requireAdminUser(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await requireFirebaseAuth(req, res, async () => {
    if (!req.firebaseUser) return;
    const admin = await isFirestoreAdmin(req.firebaseUser);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'Admin permission required.' });
      return;
    }
    next();
  });
}

function readFirestoreNumber(field: unknown): number | null {
  if (!field || typeof field !== 'object') return null;
  const f = field as { doubleValue?: number; integerValue?: string };
  if (typeof f.doubleValue === 'number' && Number.isFinite(f.doubleValue)) return f.doubleValue;
  if (typeof f.integerValue === 'string') {
    const n = Number(f.integerValue);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function readFirestoreString(field: unknown): string {
  if (!field || typeof field !== 'object') return '';
  const f = field as { stringValue?: string };
  return typeof f.stringValue === 'string' ? f.stringValue : '';
}

export interface AuthoritativeOrderSnapshot {
  orderId: string;
  orderNumber: string;
  customerId: string;
  grandTotal: number;
  balanceDue: number;
  paymentStatus: string;
  status: string;
}

/**
 * Fetches an order document via Firestore REST API using the caller's own verified ID token
 * so Firestore security rules enforce read access and the server reads the real stored amount.
 */
export async function fetchOrderForCaller(
  orderId: string,
  callerIdToken: string,
): Promise<AuthoritativeOrderSnapshot | null> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) return null;
  const meta = getFirebaseMeta();
  if (!meta) return null;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    meta.projectId,
  )}/databases/${encodeURIComponent(meta.firestoreDatabaseId)}/documents/orders/${encodeURIComponent(orderId)}`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${callerIdToken}` },
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) return null;
  const doc = (await resp.json()) as { fields?: Record<string, unknown> };
  const fields = doc.fields || {};
  const grandTotal = readFirestoreNumber(fields.grandTotal);
  if (grandTotal === null || grandTotal <= 0) return null;
  const balanceDue = readFirestoreNumber(fields.balanceDue) ?? grandTotal;
  return {
    orderId,
    orderNumber: readFirestoreString(fields.orderNumber),
    customerId: readFirestoreString(fields.customerId),
    grandTotal,
    balanceDue,
    paymentStatus: readFirestoreString(fields.paymentStatus),
    status: readFirestoreString(fields.status),
  };
}

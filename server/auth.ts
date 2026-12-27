import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { users, type DietPreference } from '../src/db/schema.ts';
import { adminAuth } from '../src/lib/firebase-admin.ts';

// Process-scoped ephemeral signing secret fallback if JWT_SECRET is not set in environment.
// In production, configure JWT_SECRET in Secrets.
const FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const getJwtSecret = () => process.env['JWT_SECRET'] || FALLBACK_SECRET;
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface TokenPayload {
  sub: string; // users.uid
  userId: number;
  email: string;
  isEval?: boolean;
  iat: number;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hexHash] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signAppToken(payload: Omit<TokenPayload, 'iat' | 'exp'>, ttlSeconds = TOKEN_TTL_SECONDS): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: TokenPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(fullPayload));
  const data = `${headerB64}.${payloadB64}`;
  const sig = crypto.createHmac('sha256', getJwtSecret()).update(data).digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

export function verifyAppToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(base64UrlDecode(headerB64)) as { alg?: string };
    if (header.alg !== 'HS256') return null;

    const data = `${headerB64}.${payloadB64}`;
    const expectedSig = base64UrlEncode(crypto.createHmac('sha256', getJwtSecret()).update(data).digest());
    const sigBuf = Buffer.from(sigB64);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(payloadB64)) as TokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!payload.sub || !payload.exp || payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}

export type SafeUser = {
  id: number;
  uid: string;
  name: string;
  email: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  diet: DietPreference;
  allergens: string[];
  defaultBudget: number | null;
  isEval: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export function toSafeUser(u: typeof users.$inferSelect): SafeUser {
  return {
    id: u.id,
    uid: u.uid,
    name: u.name,
    email: u.email,
    address: u.address,
    city: u.city,
    lat: u.lat,
    lng: u.lng,
    diet: u.diet,
    allergens: Array.isArray(u.allergens) ? u.allergens : [],
    defaultBudget: u.defaultBudget,
    isEval: u.isEval,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

export async function authenticateBearerToken(rawHeader?: string | null): Promise<SafeUser | null> {
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return null;
  const token = rawHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  // 1. Check server-signed HS256 JWT (used by email/password login, register, and POST /api/eval/token / MCP clients)
  const localPayload = verifyAppToken(token);
  if (localPayload) {
    const rows = await db.select().from(users).where(eq(users.uid, localPayload.sub)).limit(1);
    return rows[0] ? toSafeUser(rows[0]) : null;
  }

  // 2. Check Firebase ID token (used by Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email ?? `${decoded.uid}@firebase.local`;
    const name = decoded.name ?? email.split('@')[0] ?? 'Twiggy Diner';
    const upserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        name,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();
    return upserted[0] ? toSafeUser(upserted[0]) : null;
  } catch {
    return null;
  }
}

export interface AuthedRequest extends Request {
  authUser?: SafeUser;
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await authenticateBearerToken(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized: valid Bearer token required.' });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    console.error('Authentication check failed:', err);
    res.status(401).json({ error: 'Unauthorized: token verification failed.' });
  }
}

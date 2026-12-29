import { SignJWT, jwtVerify } from 'jose';

export const COOKIE = 'sid';
const secret = () =>
  new TextEncoder().encode(process.env.AUTH_SECRET || 'dev-only-secret-change-me-dev-only-secret');

export async function signSession(uid: number): Promise<string> {
  return new SignJWT({ uid })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secret());
}
export async function readSession(token?: string | null): Promise<number | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return typeof payload.uid === 'number' ? payload.uid : null;
  } catch {
    return null;
  }
}

export async function signTicket(uid: number): Promise<string> {
  return new SignJWT({ uid, t: '2fa' }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('10m').sign(secret());
}
export async function readTicket(token?: string | null): Promise<number | null> {
  if (!token) return null;
  try { const { payload } = await jwtVerify(token, secret()); return payload.t === '2fa' && typeof payload.uid === 'number' ? payload.uid : null; } catch { return null; }
}

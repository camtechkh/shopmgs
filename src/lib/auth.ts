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

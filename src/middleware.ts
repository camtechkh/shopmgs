import { NextRequest, NextResponse } from 'next/server';
import { COOKIE, readSession } from '@/lib/auth';

const PUBLIC = ['/login', '/register'];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith('/api')) return NextResponse.next(); // API checks itself
  const uid = await readSession(req.cookies.get(COOKIE)?.value);
  const isPublic = PUBLIC.some((p) => pathname === p) || pathname.startsWith('/s/');
  if (!uid && !isPublic) {
    const u = req.nextUrl.clone();
    u.pathname = '/login';
    return NextResponse.redirect(u);
  }
  if (uid && isPublic) {
    const u = req.nextUrl.clone();
    u.pathname = '/dashboard';
    return NextResponse.redirect(u);
  }
  return NextResponse.next();
}
export const config = { matcher: ['/((?!_next/|favicon|.*\\..*).*)'] };

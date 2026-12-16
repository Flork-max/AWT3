import { NextRequest, NextResponse } from 'next/server';
const protectedPaths = ['/dashboard', '/tickets', '/admin'];
export async function middleware(request: NextRequest) {
  const isProtected = protectedPaths.some((path) => request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(path + '/'));
  const isEvents = request.nextUrl.pathname === '/api/events';
  const access = request.cookies.get('deskflow_access')?.value;
  const refresh = request.cookies.get('deskflow_refresh')?.value;
  if ((isProtected || isEvents) && !access) return isEvents ? new NextResponse('Unauthorized', { status: 401 }) : NextResponse.redirect(new URL('/login', request.url));
  if (access && refresh) {
    try {
      const payload = JSON.parse(atob(access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now() + 60_000) {
        const base = process.env.DESKFLOW_API_URL ?? 'http://localhost:3000/api/v1';
        const rotated = await fetch(base + '/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: refresh }) });
        if (rotated.ok) {
          const tokens = await rotated.json();
          request.cookies.set('deskflow_access', tokens.accessToken);
          request.cookies.set('deskflow_refresh', tokens.refreshToken);
          const response = NextResponse.next({ request });
          const cookie = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/' };
          response.cookies.set('deskflow_access', tokens.accessToken, { ...cookie, maxAge: 900 });
          response.cookies.set('deskflow_refresh', tokens.refreshToken, { ...cookie, maxAge: 604800 });
          return response;
        }
      }
    } catch { /* the server session check below handles invalid or malformed access tokens */ }
  }
  return NextResponse.next();
}
export const config = { matcher: ['/dashboard/:path*', '/tickets/:path*', '/admin/:path*', '/api/events'] };

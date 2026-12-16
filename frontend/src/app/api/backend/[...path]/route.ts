import { NextRequest, NextResponse } from 'next/server';
const base = () => process.env.DESKFLOW_API_URL ?? 'http://localhost:3000/api/v1';
const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/' };
type Context = { params: Promise<{ path: string[] }> };

async function handler(request: NextRequest, context: Context) {
  const { path } = await context.params;
  const endpoint = path.join('/');
  const isLogin = endpoint === 'auth/login' || endpoint === 'auth/register';
  const isRefresh = endpoint === 'auth/refresh';
  let payload: Record<string, unknown> | undefined;
  if (request.method !== 'GET' && request.method !== 'HEAD') payload = await request.json().catch(() => ({}));
  if (isRefresh) payload = { refreshToken: request.cookies.get('deskflow_refresh')?.value };
  if (endpoint === 'auth/logout') payload = { refreshToken: request.cookies.get('deskflow_refresh')?.value };
  let access = request.cookies.get('deskflow_access')?.value;
  const send = (token?: string) => fetch(base() + '/' + endpoint + request.nextUrl.search, {
    method: request.method,
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(payload ? { 'Content-Type': 'application/json' } : {}) },
    ...(payload ? { body: JSON.stringify(payload) } : {}), cache: 'no-store',
  });
  let response = await send(isLogin || isRefresh ? undefined : access);
  if (response.status === 401 && !isLogin && !isRefresh) {
    const refreshToken = request.cookies.get('deskflow_refresh')?.value;
    if (refreshToken) {
      const refreshed = await fetch(base() + '/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
      if (refreshed.ok) {
        const tokens = await refreshed.json(); access = tokens.accessToken; response = await send(access);
        const result = await copyResponse(response);
        result.cookies.set('deskflow_access', tokens.accessToken, { ...cookieOptions, maxAge: 900 });
        result.cookies.set('deskflow_refresh', tokens.refreshToken, { ...cookieOptions, maxAge: 604800 });
        return result;
      }
    }
  }
  if (isLogin && response.ok) {
    const data = await response.json(); const result = NextResponse.json({ user: data.user });
    result.cookies.set('deskflow_access', data.accessToken, { ...cookieOptions, maxAge: 900 });
    result.cookies.set('deskflow_refresh', data.refreshToken, { ...cookieOptions, maxAge: 604800 });
    return result;
  }
  if (isRefresh && response.ok) {
    const data = await response.json(); const result = NextResponse.json({ ok: true });
    result.cookies.set('deskflow_access', data.accessToken, { ...cookieOptions, maxAge: 900 });
    result.cookies.set('deskflow_refresh', data.refreshToken, { ...cookieOptions, maxAge: 604800 });
    return result;
  }
  const result = await copyResponse(response);
  if (endpoint === 'auth/logout') {
    result.cookies.set('deskflow_access', '', { ...cookieOptions, maxAge: 0 });
    result.cookies.set('deskflow_refresh', '', { ...cookieOptions, maxAge: 0 });
  }
  return result;
}
async function copyResponse(response: Response) {
  return new NextResponse(response.status === 204 ? null : await response.text(), { status: response.status, headers: { 'Content-Type': response.headers.get('content-type') ?? 'application/json' } });
}
export { handler as GET, handler as POST, handler as PATCH, handler as DELETE };

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Role, User } from './types';

export async function session(): Promise<User | null> {
  const token = (await cookies()).get('deskflow_access')?.value;
  if (!token) return null;
  const base = process.env.DESKFLOW_API_URL ?? 'http://localhost:3000/api/v1';
  const response = await fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!response.ok) return null;
  return response.json() as Promise<User>;
}

export async function requireSession(roles?: Role[]) {
  const user = await session();
  if (!user) redirect('/login');
  if (roles && !roles.includes(user.role)) redirect('/403');
  return user;
}

import { cookies } from 'next/headers';
import { requireSession } from '@/lib/auth';
import type { Page, User } from '@/lib/types';
import { UsersTable } from './users-table';
export default async function AdminUsersPage(){const admin=await requireSession(['admin']);const token=(await cookies()).get('deskflow_access')?.value;const base=process.env.DESKFLOW_API_URL??'http://localhost:3000/api/v1';let users:User[]=[];try{const response=await fetch(base+'/users?page=1&limit=100',{headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store'});if(response.ok){const result=await response.json() as Page<User>;users=result.data;}}catch{}return <main className="mx-auto max-w-7xl px-5 py-9"><p className="muted text-sm">Workspace settings</p><h1 className="mt-1 text-3xl font-bold">Team members</h1><p className="muted mt-2">Manage access for everyone in your workspace.</p><UsersTable users={users} currentUserId={admin.id}/></main>}

'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LayoutDashboard, LogOut, Moon, Ticket, Users } from 'lucide-react';
import type { User } from '@/lib/types';
export function WorkspaceNav({ user }: { user: User }) {
  const router=useRouter();
  async function logout(){await fetch('/api/backend/auth/logout',{method:'POST'});router.push('/login');router.refresh();}
  function toggleTheme(){document.documentElement.classList.toggle('dark');}
  return <header className="surface sticky top-0 z-10 border-x-0 border-t-0"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3"><Link href="/dashboard" className="flex items-center gap-2 text-lg font-bold"><span className="grid size-8 place-items-center rounded-lg bg-[#5b5ce2] text-white">D</span>deskflow</Link><nav className="flex items-center gap-1"><Link className="muted rounded-lg px-3 py-2 text-sm hover:bg-[var(--background)]" href="/dashboard"><LayoutDashboard className="mr-1 inline" size={16}/>Overview</Link><Link className="muted rounded-lg px-3 py-2 text-sm hover:bg-[var(--background)]" href="/tickets"><Ticket className="mr-1 inline" size={16}/>Tickets</Link>{user.role==='admin'&&<Link className="muted rounded-lg px-3 py-2 text-sm hover:bg-[var(--background)]" href="/admin/users"><Users className="mr-1 inline" size={16}/>Team</Link>}</nav><div className="flex items-center gap-3"><button aria-label="Toggle dark mode" onClick={toggleTheme} className="muted rounded-lg p-2 hover:bg-[var(--background)]"><Moon size={17}/></button><div className="hidden text-right sm:block"><p className="text-xs font-semibold">{user.name}</p><p className="muted text-[11px] capitalize">{user.role}</p></div><button onClick={logout} aria-label="Sign out" className="muted rounded-lg p-2 hover:bg-[var(--background)]"><LogOut size={17}/></button></div></div></header>;
}

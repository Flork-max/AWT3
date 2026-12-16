import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { requireSession } from '@/lib/auth';
import type { Ticket } from '@/lib/types';
import { TicketDetail } from './ticket-detail';
async function loadTicket(id:string):Promise<Ticket|null>{const token=(await cookies()).get('deskflow_access')?.value;const base=process.env.DESKFLOW_API_URL??'http://localhost:3000/api/v1';try{const response=await fetch(base+'/tickets/'+encodeURIComponent(id),{headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store'});if(response.status===404)return null;if(!response.ok)throw new Error('Unable to load this ticket');return response.json();}catch{return null;}}
export default async function TicketPage({params}:{params:Promise<{id:string}>}){const [{id},user]=await Promise.all([params,requireSession()]);const ticket=await loadTicket(id);if(!ticket)notFound();return <main className="mx-auto max-w-5xl px-5 py-9"><TicketDetail initialTicket={ticket} user={user}/></main>}

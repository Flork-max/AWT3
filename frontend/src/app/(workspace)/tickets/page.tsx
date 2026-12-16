import Link from 'next/link';
import { CirclePlus } from 'lucide-react';
import { requireSession } from '@/lib/auth';
import { TicketList } from './ticket-list';
import { NewTicketForm } from './new-ticket-form';
export default async function TicketsPage({searchParams}:{searchParams:Promise<{new?:string}>}){await requireSession();const params=await searchParams;const showNew=params.new==='1';return <main className="mx-auto max-w-7xl px-5 py-9"><div className="flex flex-wrap items-end justify-between gap-4"><h1 className="text-3xl font-bold">Tickets</h1><Link href={showNew?'/tickets':'/tickets?new=1'} className="button-primary rounded-xl px-4 py-3 text-sm font-semibold"><CirclePlus className="mr-2 inline" size={17}/>{showNew?'Close form':'New ticket'}</Link></div>{showNew&&<section className="mt-5 max-w-2xl"><NewTicketForm/></section>}<TicketList openNew={showNew}/></main>}

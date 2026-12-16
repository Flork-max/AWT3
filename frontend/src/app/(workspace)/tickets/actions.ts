'use server';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ticketSchema } from '@/lib/schemas';
export async function createTicketAction(_previous:{error:string},formData:FormData){const parsed=ticketSchema.safeParse({title:formData.get('title'),description:formData.get('description'),priority:formData.get('priority')});if(!parsed.success)return{error:parsed.error.issues[0]?.message??'Check the ticket fields.'};const token=(await cookies()).get('deskflow_access')?.value;const base=process.env.DESKFLOW_API_URL??'http://localhost:3000/api/v1';const response=await fetch(base+'/tickets',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(parsed.data),cache:'no-store'});if(!response.ok){const body=await response.json().catch(()=>null);return{error:body?.error?.message??'Could not create the ticket.'};}revalidatePath('/tickets');revalidatePath('/dashboard');const ticket=await response.json();redirect('/tickets/'+ticket.id);}

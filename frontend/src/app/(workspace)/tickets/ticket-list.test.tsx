import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TicketList } from './ticket-list';
jest.mock('@/lib/api',()=>({api:jest.fn().mockResolvedValue({data:[],meta:{page:1,limit:8,total:0,totalPages:1}})}));
it('loads the ticket list through the query-backed data hook',async()=>{const client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><TicketList openNew={false}/></QueryClientProvider>);await waitFor(()=>expect(screen.getByText('No tickets match these filters.')).toBeInTheDocument());});

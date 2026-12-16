import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UsersTable } from './users-table';
const user={id:'1',name:'Customer One',email:'customer@test.local',role:'customer' as const};
it('renders role controls for an admin managing other users',()=>{const client=new QueryClient();render(<QueryClientProvider client={client}><UsersTable users={[user]} currentUserId="admin-id"/></QueryClientProvider>);expect(screen.getByLabelText('Role for Customer One')).toHaveValue('customer');});

import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { AuthForm } from './auth-form';
jest.mock('next/navigation',()=>({useRouter:()=>({push:jest.fn(),refresh:jest.fn()})}));
jest.mock('next/link',()=>({__esModule:true,default:({href,children}:React.PropsWithChildren<{href:string}>)=><a href={href}>{children}</a>}));
describe('AuthForm',()=>{it('renders accessible login fields',()=>{render(<AuthForm mode="login"/>);expect(screen.getByLabelText('Work email')).toBeInTheDocument();expect(screen.getByLabelText('Password')).toBeInTheDocument();});it('shows company registration fields',()=>{render(<AuthForm mode="register"/>);expect(screen.getByLabelText('Company name')).toBeInTheDocument();expect(screen.getByLabelText('Your name')).toBeInTheDocument();});});

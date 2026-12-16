import { z } from 'zod';
export const loginSchema = z.object({ email: z.string().trim().email('Enter a valid email address'), password: z.string().min(1, 'Password is required'), role: z.enum(['admin', 'agent', 'customer'], { message: 'Choose an account type' }) });
export const registerSchema = z.object({ companyName: z.string().trim().min(2, 'Company name must be at least 2 characters'), name: z.string().trim().min(2, 'Name must be at least 2 characters'), email: z.string().trim().email('Enter a valid email address'), password: z.string().min(8, 'Password must be at least 8 characters') });
export const ticketSchema = z.object({ title: z.string().trim().min(3, 'Title must be at least 3 characters'), description: z.string().trim().min(3, 'Description must be at least 3 characters'), priority: z.enum(['low', 'medium', 'high']) });
export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;

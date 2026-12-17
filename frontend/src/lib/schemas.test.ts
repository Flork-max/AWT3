import { loginSchema, registerSchema } from './schemas';
describe('login validation', () => {
    it('rejects a malformed email at the field', () => {
        const result = loginSchema.safeParse({ email: 'bad', password: 'x', role: 'agent' }); expect(result.success).toBe(false);
        if (!result.success) expect(result.error.issues[0].message).toBe('Enter a valid email address');
    }); it('requires and accepts a selected account type', () => { expect(loginSchema.safeParse({ email: '  a@deskflow.test ', password: 'secret', role: 'customer' }).success).toBe(true); expect(loginSchema.safeParse({ email: 'a@deskflow.test', password: 'secret' }).success).toBe(false); });
});
describe('company registration validation', () => {
    it('requires a company name, valid email and strong password', () => { expect(registerSchema.safeParse({ companyName: 'A', name: 'J', email: 'bad', password: 'short' }).success).toBe(false); });
    it('accepts complete registration fields', () => { expect(registerSchema.safeParse({ companyName: 'Acme Support', name: 'Jordan Lee', email: 'jordan@acme.test', password: 'Password123!' }).success).toBe(true); });
});

import { test, expect } from '@playwright/test';
const email='admin@acme.test';
const password='Password123!';
test('log in, create a ticket, and see it in the list', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Admin' }).click(); await page.getByLabel('Work email').fill(email); await page.getByLabel('Password').fill(password); await page.getByRole('button', { name: 'Sign in' }).click(); await expect(page).toHaveURL(/dashboard/);
    await page.goto('/tickets?new=1');
    await page.getByLabel('Ticket title').fill('Playwright purchase question');
    await page.getByLabel('Description').fill('I need help with a recent order.'); await page.getByRole('button', { name: 'Create ticket' }).click();
    await expect(page.getByText('Playwright purchase question')).toBeVisible();
});
test('shows an inline error for a wrong password', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Admin' }).click();
    await page.getByLabel('Work email').fill(email);
    await page.getByLabel('Password').fill('wrong-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.locator('form').getByRole('alert')).toContainText('Invalid email, password, or account type');
});

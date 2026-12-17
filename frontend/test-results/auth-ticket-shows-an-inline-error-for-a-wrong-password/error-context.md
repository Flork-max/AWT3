# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth-ticket.spec.ts >> shows an inline error for a wrong password
- Location: e2e\auth-ticket.spec.ts:12:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: getByRole('alert')
Expected substring: "Invalid email, password, or account type"
Error: strict mode violation: getByRole('alert') resolved to 2 elements:
    1) <p role="alert" class="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">Invalid email, password, or account type</p> aka getByText('Invalid email, password, or')
    2) <div role="alert" aria-live="assertive" id="__next-route-announcer__"></div> aka locator('[id="__next-route-announcer__"]')

Call log:
  - Expect "toContainText" getByRole('alert') with timeout 5000ms
  - waiting for getByRole('alert')
    4 × locator resolved to <div role="alert" aria-live="assertive" id="__next-route-announcer__"></div>
      - unexpected value ""

```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - main [ref=e3]:
    - generic [ref=e5]:
      - link "deskflow" [ref=e6] [cursor=pointer]:
        - /url: /
      - heading "Welcome back" [level=1] [ref=e12]
      - paragraph [ref=e13]: Sign in to continue to your workspace.
      - generic [ref=e14]:
        - group "Sign in as" [ref=e15]:
          - generic [ref=e17]:
            - button "Agent" [ref=e18]
            - button "Customer" [pressed] [ref=e19]
            - button "Admin · seeded" [ref=e20]
        - generic [ref=e21]:
          - generic [ref=e22]: Work email
          - textbox "Work email" [ref=e23]:
            - /placeholder: you@company.com
            - text: admin@acme.test
        - generic [ref=e24]:
          - generic [ref=e25]: Password
          - textbox "Password" [ref=e26]:
            - /placeholder: Your password
            - text: wrong-password
        - alert [ref=e27]: Invalid email, password, or account type
        - button "Sign in" [ref=e28]
        - paragraph [ref=e29]:
          - text: New to DeskFlow?
          - link "Create an account" [ref=e30] [cursor=pointer]:
            - /url: /register
    - complementary [ref=e31]:
      - link "deskflow" [ref=e32] [cursor=pointer]:
        - /url: /
      - generic [ref=e33]:
        - paragraph [ref=e34]: “The right support experience makes every conversation feel personal.”
        - paragraph [ref=e35]: A calmer way to care for your customers.
      - paragraph [ref=e36]: Your workspace is private and secure
  - button "Open Next.js Dev Tools" [ref=e45] [cursor=pointer]
  - alert [ref=e49]
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | const email='admin@acme.test';
  3  | const password='Password123!';
  4  | test('log in, create a ticket, and see it in the list', async ({ page }) => {
  5  |     await page.goto('/login');
  6  |     await page.getByRole('button', { name: 'Admin' }).click(); await page.getByLabel('Work email').fill(email); await page.getByLabel('Password').fill(password); await page.getByRole('button', { name: 'Sign in' }).click(); await expect(page).toHaveURL(/dashboard/);
  7  |     await page.goto('/tickets?new=1');
  8  |     await page.getByLabel('Ticket title').fill('Playwright purchase question');
  9  |     await page.getByLabel('Description').fill('I need help with a recent order.'); await page.getByRole('button', { name: 'Create ticket' }).click();
  10 |     await expect(page.getByText('Playwright purchase question')).toBeVisible();
  11 | });
  12 | test('shows an inline error for a wrong password', async ({ page }) => {
  13 |     await page.goto('/login'); await page.getByRole('button', { name: 'Customer' }).click(); await page.getByLabel('Work email').fill(email); await page.getByLabel('Password').fill('wrong-password'); await page.getByRole('button', { name: 'Sign in' }).click();
> 14 |     await expect(page.getByRole('alert')).toContainText('Invalid email, password, or account type');
     |                                           ^ Error: expect(locator).toContainText(expected) failed
  15 | });
  16 | 
```
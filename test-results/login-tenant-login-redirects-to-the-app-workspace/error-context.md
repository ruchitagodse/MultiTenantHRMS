# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: login.spec.ts >> tenant login redirects to the app workspace
- Location: tests\e2e\login.spec.ts:6:1

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://karuyaki.localhost:3000/
Call log:
  - navigating to "http://karuyaki.localhost:3000/", waiting until "load"

```

# Test source

```ts
  1  | import { expect, test } from '@playwright/test';
  2  | 
  3  | const tenantEmail = process.env.E2E_TENANT_EMAIL ?? '';
  4  | const tenantPassword = process.env.E2E_TENANT_PASSWORD ?? '';
  5  | 
  6  | test('tenant login redirects to the app workspace', async ({ page }) => {
  7  |   expect(
  8  |     tenantEmail,
  9  |     'Set E2E_TENANT_EMAIL before running Playwright tests.'
  10 |   ).not.toBe('');
  11 |   expect(
  12 |     tenantPassword,
  13 |     'Set E2E_TENANT_PASSWORD before running Playwright tests.'
  14 |   ).not.toBe('');
  15 | 
> 16 |   await page.goto('/');
     |              ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://karuyaki.localhost:3000/
  17 | 
  18 |   await page.getByRole('textbox', { name: 'Work email' }).fill(tenantEmail);
  19 |   await page.getByRole('textbox', { name: 'Password' }).fill(tenantPassword);
  20 |   await page.getByRole('button', { name: 'Login with Email and Password' }).click();
  21 | 
  22 |   await expect(page).toHaveURL(/\/app\/?$/);
  23 |   await expect(
  24 |     page.getByRole('heading', {
  25 |       name: 'The workspace is live and ready for organization buildout'
  26 |     })
  27 |   ).toBeVisible();
  28 | });
  29 | 
```
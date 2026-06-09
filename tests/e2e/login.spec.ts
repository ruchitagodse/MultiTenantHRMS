import { expect, test } from '@playwright/test';

const tenantEmail = process.env.E2E_TENANT_EMAIL ?? '';
const tenantPassword = process.env.E2E_TENANT_PASSWORD ?? '';

test('tenant login redirects to the app workspace', async ({ page }) => {
  expect(
    tenantEmail,
    'Set E2E_TENANT_EMAIL before running Playwright tests.'
  ).not.toBe('');
  expect(
    tenantPassword,
    'Set E2E_TENANT_PASSWORD before running Playwright tests.'
  ).not.toBe('');

  await page.goto('/');

  await page.getByRole('textbox', { name: 'Work email' }).fill(tenantEmail);
  await page.getByRole('textbox', { name: 'Password' }).fill(tenantPassword);
  await page.getByRole('button', { name: 'Login with Email and Password' }).click();

  await expect(page).toHaveURL(/\/app\/?$/);
  await expect(
    page.getByRole('heading', {
      name: 'The workspace is live and ready for organization buildout'
    })
  ).toBeVisible();
});

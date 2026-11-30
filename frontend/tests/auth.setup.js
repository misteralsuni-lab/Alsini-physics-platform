import { test as setup, expect } from '@playwright/test';

// One-time authentication for the golden regression suite. Credentials must
// be supplied by the runner; never commit or silently use a reusable account.
const EMAIL = process.env.E2E_EMAIL;
const PASSWORD = process.env.E2E_PASSWORD;
if (!EMAIL || !PASSWORD) {
  throw new Error('E2E_EMAIL and E2E_PASSWORD must be provided to run Playwright tests.');
}
const AUTH_FILE = 'playwright/.auth/user.json';

setup('authenticate test account', async ({ page }) => {
  await page.goto('/auth');

  // Open the quiet Email + Password fallback toggle
  const passwordToggle = page.getByRole('button', { name: /Use password instead/i });
  await expect(passwordToggle).toBeVisible();
  await passwordToggle.click();

  await expect(page.getByLabel(/Email address/i)).toBeVisible();
  await page.getByLabel(/Email address/i).fill(EMAIL);
  await page.getByLabel(/^Password$/i).fill(PASSWORD);
  await page.getByRole('button', { name: /^Sign in$/i }).click();

  // Successful login redirects to the dashboard.
  await page.waitForURL('**/dashboard**', { timeout: 20_000 });
  await expect(page).toHaveURL(/\/dashboard/);

  await page.context().storageState({ path: AUTH_FILE });
});

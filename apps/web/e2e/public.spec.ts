import { expect, test } from '@playwright/test';
import { axe, collectProblems, pageReady } from './helpers';

const PUBLIC = [
  '/login',
  '/signup',
  '/forgot-password',
  '/magic-link',
  '/reset-password',
  '/verify-email',
  '/invite',
];

test.describe('public pages', () => {
  for (const locale of ['en', 'fr'] as const) {
    for (const p of PUBLIC) {
      test(`${locale}${p} renders, has a nonce CSP and no serious accessibility issues`, async ({ page }) => {
        const problems = collectProblems(page);
        const res = await page.goto(`/${locale}${p}`);
        expect(res?.status()).toBe(200);
        const csp = res!.headers()['content-security-policy']!;
        expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
        expect(csp).toContain("frame-ancestors 'none'");
        expect(await page.locator('html').getAttribute('lang')).toBe(locale);
        await expect(page.locator('h1')).toBeVisible();
        expect(await axe(page)).toEqual([]);
        expect(problems.filter((x) => !x.includes('Failed to load resource'))).toEqual([]);
      });
    }
  }

  test('a bare URL gets a locale and protected pages send you to sign in with a return path', async ({
    page,
  }) => {
    await page.goto('/team/users');
    await expect(page).toHaveURL(/\/en\/login\?returnTo=%2Fteam%2Fusers/);
  });

  test('wrong password shows a plain-language error in the page language', async ({ page }) => {
    await page.goto('/fr/login');
    await pageReady(page);
    await page.locator('#email').fill('analyst@demo.example.com');
    await page.locator('#password').fill('not-the-password-123');
    await page.locator('form button[type=submit]').click();
    await expect(page.locator('form [role=alert]')).toHaveText('E-mail ou mot de passe incorrect.');
  });

  test('switching language keeps the page', async ({ page }) => {
    await page.goto('/en/forgot-password');
    await pageReady(page);
    await page.getByRole('button', { name: 'Passer en français' }).click();
    await expect(page).toHaveURL(/\/fr\/forgot-password/);
    await expect(page.locator('h1')).toHaveText('Réinitialiser votre mot de passe');
  });

  test('forgot password always answers the same way (no account enumeration)', async ({ page }) => {
    for (const email of ['analyst@demo.example.com', 'nobody@demo.example.com']) {
      await page.goto('/en/forgot-password');
      await pageReady(page);
      await page.locator('#email').fill(email);
      await page.getByRole('button', { name: 'Send reset link' }).click();
      await expect(page.getByRole('status')).toContainText(`If ${email} has an account`);
    }
  });

  test('security headers are set on pages', async ({ request }) => {
    const r = await request.get('/en/login');
    const h = r.headers();
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(h['x-powered-by']).toBeUndefined();
  });
});

import { MODULES } from '@md/core';
import { expect, test } from '@playwright/test';
import { axe, collectProblems, passwordSignIn, signInWithTotpSetup, totp } from './helpers';

test('Analyst (no 2FA required) sees only the 12 modules the role allows; Team is not reachable', async ({
  page,
}) => {
  await passwordSignIn(page, 'analyst@demo.example.com');
  await page.waitForURL(/\/en\/dashboard\/overview/);
  const nav = page.getByRole('navigation', { name: 'Modules' });
  await expect(nav.getByRole('link')).toHaveCount(12);
  await expect(nav.getByRole('link', { name: 'Team & Access' })).toHaveCount(0);
  expect((await page.goto('/en/team/users'))?.status()).toBe(404);
});

test('Super Admin: two-step setup, all 22 modules and 132 tabs, then a second sign-in asks for the code', async ({
  page,
  browser,
  browserName,
}) => {
  test.setTimeout(300_000);
  const secret = await signInWithTotpSetup(page, 'superadmin@demo.example.com');
  const nav = page.getByRole('navigation', { name: 'Modules' });
  await expect(nav.getByRole('link')).toHaveCount(22);
  let tabs = 0;
  for (const m of MODULES) {
    await page.goto(`/en/${m.id}/${m.tabs[0]!.slug}`);
    tabs += await page.getByRole('navigation', { name: 'Sections' }).getByRole('link').count();
  }
  expect(tabs).toBe(132);

  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await passwordSignIn(p2, 'superadmin@demo.example.com');
  await p2.waitForURL(/\/login\/mfa/);
  await p2.locator('#code').fill(totp(secret, 1));
  await p2.getByRole('button', { name: 'Verify' }).click();
  await p2.waitForURL(/\/dashboard\/overview/);

  // ── 3.6 Super Admin console: a TOTP sign-in is not enough; a hardware security key is required ──
  const problems = collectProblems(p2);
  await p2.goto('/en/admin/tenants');
  await expect(p2.getByText(/needs a sign-in with a hardware security key/)).toBeVisible();
  // The virtual security key needs the Chrome DevTools Protocol, so the console part runs in Chromium only.
  if (browserName !== 'chromium') {
    await ctx2.close();
    return;
  }
  const cdp = await ctx2.newCDPSession(p2);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'usb',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await p2.goto('/en/settings/profile');
  await p2.locator('#k-name').fill('Desk key');
  await p2.getByRole('button', { name: 'Add security key' }).click();
  await expect(p2.getByText('Security key added.')).toBeVisible();
  await p2.getByRole('button', { name: 'Sign out' }).click();
  await p2.waitForURL(/\/login\?signedOut=1/);
  await passwordSignIn(p2, 'superadmin@demo.example.com');
  await p2.waitForURL(/\/login\/mfa/);
  await p2.getByRole('button', { name: 'Use a security key' }).click();
  await p2.waitForURL(/\/dashboard\/overview/);

  const adminTabs = MODULES.find((m) => m.id === 'admin')!.tabs;
  expect(adminTabs).toHaveLength(6);
  const issues: string[] = [];
  for (const tab of adminTabs) {
    await p2.goto(`/en/admin/${tab.slug}`);
    await p2.waitForLoadState('networkidle');
    await expect(p2.getByRole('status').filter({ hasText: 'Loading' })).toHaveCount(0);
    await expect(p2.getByText(/hardware security key/)).toHaveCount(0);
    if (process.env.SCREENS_DIR)
      await p2.screenshot({ path: `${process.env.SCREENS_DIR}/admin--${tab.slug}.png`, fullPage: true });
    for (const v of await axe(p2))
      issues.push(`admin/${tab.slug}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  }
  expect(issues).toEqual([]);

  // A feature flag for everyone, then off again.
  await p2.goto('/en/admin/feature-flags');
  await expect(p2.getByText('desktop.app_download')).toBeVisible();
  await p2.locator('#fl-key').fill('inbox.sample_flag');
  await p2.locator('#fl-roll').fill('25');
  await p2.getByRole('button', { name: 'Save' }).click();
  await expect(p2.getByRole('cell', { name: 'inbox.sample_flag', exact: true })).toBeVisible();
  await p2.getByRole('button', { name: 'Turn off inbox.sample_flag' }).click();
  await expect(p2.getByRole('button', { name: 'Turn on inbox.sample_flag' })).toBeVisible();

  // System health answers for every dependency.
  await p2.goto('/en/admin/system-health');
  await expect(p2.getByText('Database', { exact: true })).toBeVisible();

  // Read-only view of an organisation: banner on every screen, writes refused, ending signs out.
  await p2.goto('/en/admin/tenants');
  await p2.getByRole('button', { name: 'Manage DigiSol Group' }).click();
  await p2
    .getByLabel('Reason (recorded in the audit log)')
    .last()
    .fill('Checking a reported scheduling problem');
  await p2.getByRole('button', { name: 'Start read-only view' }).click();
  await p2.waitForURL(/\/dashboard\/overview/);
  await expect(p2.getByText(/Read-only view of DigiSol Group by DigiSol support/)).toBeVisible();
  await p2.goto('/en/settings/workspace');
  await p2.locator('#tk-subject').fill('Should be refused');
  await p2.locator('#tk-body').fill('Writes are not allowed in a read-only view.');
  await p2.getByRole('button', { name: 'Open ticket' }).click();
  await expect(p2.getByRole('alert').filter({ hasText: 'view-only' })).toBeVisible();
  await p2.getByRole('button', { name: 'End view' }).click();
  await p2.waitForURL(/\/login\?signedOut=1/);
  expect(problems.filter((x) => !/40[13]/.test(x))).toEqual([]);
  await ctx2.close();
});

test('Workspace Admin is sent to two-step setup and cannot skip it by typing a module URL', async ({
  page,
}) => {
  await passwordSignIn(page, 'admin@demo.example.com');
  await page.waitForURL(/\/setup-2fa/);
  await page.goto('/en/team/users');
  await expect(page).toHaveURL(/\/en\/setup-2fa\?returnTo=%2Fteam%2Fusers/);
});

test('return path after sign-in is kept, and outside URLs are refused', async ({ page }) => {
  await page.goto('/en/login?returnTo=%2Fanalytics%2Faudience');
  await page.locator('#email').fill('manager@demo.example.com');
  await page.locator('#password').fill('Mboa-Foods-e2e-2026!');
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(/\/en\/analytics\/audience/);
  await page.context().clearCookies();
  await page.goto('/en/login?returnTo=%2F%2Fevil.example.com');
  await page.locator('#email').fill('creator@demo.example.com');
  await page.locator('#password').fill('Mboa-Foods-e2e-2026!');
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(/\/en\/dashboard\/overview/);
});

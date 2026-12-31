import { MODULES } from '@md/core';
import { expect, test } from '@playwright/test';
import {
  openUserMenu,
  axe,
  collectProblems,
  moduleEntries,
  passwordSignIn,
  sectionLinks,
  signInWithTotpSetup,
  totp,
} from './helpers';

test('Analyst (no 2FA required) sees only the 12 modules the role allows; Team is not reachable', async ({
  page,
}) => {
  await passwordSignIn(page, 'analyst@demo.example.com');
  await page.waitForURL(/\/en\/dashboard\/overview/);
  const nav = page.getByRole('navigation', { name: 'Modules' });
  await expect(moduleEntries(page)).toHaveCount(12);
  await expect(nav.getByRole('button', { name: 'Team & Access' })).toHaveCount(0);
  expect((await page.goto('/en/team/users'))?.status()).toBe(404);
});

test('Super Admin: two-step setup, only the console and profile without an organisation, then a second sign-in asks for the code', async ({
  page,
  browser,
  browserName,
}) => {
  test.setTimeout(300_000);
  const secret = await signInWithTotpSetup(page, 'superadmin@demo.example.com');
  await expect(moduleEntries(page)).toHaveCount(7);
  await page.goto('/en/dashboard/overview');
  await expect(page).toHaveURL(/\/en\/admin\/dashboard/);
  await expect(page.locator('h1')).toHaveText('Dashboard');
  // the console's 6 pages are links of their own, with Settings below them
  await expect(page.getByRole('navigation', { name: 'Modules' }).locator('a[href*="/admin/"]')).toHaveCount(
    6,
  );
  await expect(moduleEntries(page).last()).toHaveText('Settings');
  await page.goto('/en/settings/profile');
  await expect(sectionLinks(page)).toHaveCount(1);

  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await passwordSignIn(p2, 'superadmin@demo.example.com');
  await p2.waitForURL(/\/login\/mfa/);
  await p2.locator('#code').fill(totp(secret, 1));
  await p2.getByRole('button', { name: 'Verify' }).click();
  await p2.waitForURL(/\/admin\/dashboard/);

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
  await openUserMenu(p2);
  await p2.getByRole('menuitem', { name: 'Sign out' }).click();
  await p2.waitForURL(/\/login\?signedOut=1/);
  await passwordSignIn(p2, 'superadmin@demo.example.com');
  await p2.waitForURL(/\/login\/mfa/);
  await p2.getByRole('button', { name: 'Use a security key' }).click();
  await p2.waitForURL(/\/admin\/dashboard/);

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

  // The dashboard's Suspended card opens the organisations already filtered; the cards there still count them all.
  await p2.goto('/en/admin/dashboard');
  const card = (name: string) => p2.locator('main [data-slot=kpi]').filter({ hasText: name });
  await card('Suspended').click();
  await expect(p2).toHaveURL(/\/admin\/tenants\?status=suspended/);
  await expect(card('Suspended')).toHaveAttribute('aria-pressed', 'true');
  await expect(p2.getByRole('button', { name: 'Actions for DigiSol Group' })).toHaveCount(0);
  await card('Organisations').click();
  await expect(p2.getByRole('button', { name: 'Actions for DigiSol Group' })).toBeVisible();

  // A feature flag for everyone, then off again.
  await p2.goto('/en/admin/feature-flags');
  await expect(p2.getByText('desktop.app_download')).toBeVisible();
  await p2.locator('#fl-key').fill('inbox.sample_flag');
  await p2.locator('#fl-roll').fill('25');
  await p2.getByRole('button', { name: 'Save' }).click();
  await expect(p2.getByRole('cell', { name: 'inbox.sample_flag', exact: true })).toBeVisible();
  await p2.getByRole('button', { name: 'Actions for inbox.sample_flag' }).click();
  await p2.getByRole('button', { name: 'Turn off inbox.sample_flag' }).click();
  await p2.getByRole('button', { name: 'Actions for inbox.sample_flag' }).click();
  await expect(p2.getByRole('button', { name: 'Turn on inbox.sample_flag' })).toBeVisible();

  // Read-only view of an organisation: banner on every screen, writes refused, ending signs out.
  await p2.goto('/en/admin/tenants');
  await p2.getByRole('button', { name: 'Actions for DigiSol Group' }).click();
  await p2.getByRole('button', { name: 'View as the customer' }).click();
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
  // the helper refills until both fields stick (WebKit can hydrate after the first fill and clear it)
  await passwordSignIn(page, 'manager@demo.example.com', 'en', '/analytics/audience');
  await page.waitForURL(/\/en\/analytics\/audience/);
  await page.context().clearCookies();
  await passwordSignIn(page, 'creator@demo.example.com', 'en', '//evil.example.com');
  await page.waitForURL(/\/en\/dashboard\/overview/);
});

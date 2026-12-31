import { MODULES } from '@md/core';
import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { openUserMenu, axe, passwordSignIn, signInWithTotpSetup, switchWorkspace } from './helpers';

/**
 * Visual regression: every module and child tab (132 screens) in light and dark: 126 as the Tenant Owner in the
 * fictional sample workspace, the 6 Super Admin console tabs as the Super Admin. Runs only in the `visual` project
 * (`pnpm test:visual`), on its own fresh database, because both people set up two-step sign-in here.
 *
 * Baselines live in e2e/visual.spec.ts-snapshots/. After an intended design change, review the diff in the HTML report
 * and refresh them with `pnpm test:visual --update-snapshots`.
 *
 * Text that changes with the clock (relative times, "today" counters) can move a few pixels between runs, so each
 * comparison allows up to 1 % of pixels to differ; a layout, colour or missing-element regression is far larger.
 */
test.describe.configure({ mode: 'serial' });

let owner: BrowserContext;
let admin: BrowserContext;
let ownerPage: Page;
let adminPage: Page;

test.beforeAll(async ({ browser }, info) => {
  info.setTimeout(240_000);
  const opts = { viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' as const };
  // The Tenant Owner sees every module except the Super Admin console; screens show the fictional sample workspace.
  owner = await browser.newContext(opts);
  ownerPage = await owner.newPage();
  await signInWithTotpSetup(ownerPage, 'owner@demo.example.com');
  await switchWorkspace(ownerPage, 'Mboa Foods SARL · sample data');
  // The Super Admin console needs a sign-in with a hardware security key: a virtual one through the DevTools Protocol.
  admin = await browser.newContext(opts);
  adminPage = await admin.newPage();
  await signInWithTotpSetup(adminPage, 'superadmin@demo.example.com');
  const cdp = await admin.newCDPSession(adminPage);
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
  await adminPage.goto('/en/settings/profile');
  await adminPage.locator('#k-name').fill('Desk key');
  await adminPage.getByRole('button', { name: 'Add security key' }).click();
  await expect(adminPage.getByText('Security key added.')).toBeVisible();
  await openUserMenu(adminPage);
  await adminPage.getByRole('menuitem', { name: 'Sign out' }).click();
  await adminPage.waitForURL(/\/login\?signedOut=1/);
  await passwordSignIn(adminPage, 'superadmin@demo.example.com');
  await adminPage.waitForURL(/\/login\/mfa/);
  await adminPage.getByRole('button', { name: 'Use a security key' }).click();
  await adminPage.waitForURL(/\/admin\/dashboard/);
});

test.afterAll(async () => {
  await owner?.close();
  await admin?.close();
});

for (const theme of ['light', 'dark'] as const) {
  test(`all 132 screens match their ${theme} baseline and have no serious or critical accessibility issues`, async () => {
    test.setTimeout(900_000);
    for (const c of [owner, admin])
      await c.addCookies([{ name: 'md_theme', value: theme, url: 'http://localhost:3100' }]);
    let screens = 0;
    const a11y: string[] = [];
    for (const m of MODULES) {
      const page = m.id === 'admin' ? adminPage : ownerPage;
      for (const t of m.tabs) {
        await page.goto(`/en/${m.id}/${t.slug}`);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await page.waitForLoadState('networkidle');
        await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        await expect.soft(page).toHaveScreenshot(`${theme}-${m.id}-${t.slug}.png`, {
          maxDiffPixelRatio: 0.01,
          animations: 'disabled',
          caret: 'hide',
        });
        for (const v of await axe(page))
          a11y.push(
            `${theme} ${m.id}/${t.slug}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
          );
        screens++;
      }
    }
    expect(screens).toBe(132);
    expect(a11y).toEqual([]);
  });
}

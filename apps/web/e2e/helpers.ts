import { createHmac } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

export const PASSWORD = 'Mboa-Foods-e2e-2026!';

function base32(s: string): Buffer {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of s.replace(/=+$/, '').toUpperCase()) bits += A.indexOf(ch).toString(2).padStart(5, '0');
  const out: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}

/** RFC 6238 code for a base32 secret; `step` lets a test use the next window (the API refuses a replayed counter). */
export function totp(secret: string, step = 0): string {
  const counter = Math.floor(Date.now() / 30_000) + step;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', base32(secret)).update(buf).digest();
  const o = h[h.length - 1]! & 0xf;
  const n = ((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0');
  return n;
}

/** Signs in with email and password and returns the page on whatever step the API asked for. */
/** Waits until React has hydrated the page (see components/hydration-mark.tsx). */
export async function pageReady(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-ready', '1', { timeout: 15_000 });
}

export async function passwordSignIn(
  page: Page,
  email: string,
  locale: 'en' | 'fr' = 'en',
  returnTo?: string,
) {
  await page.goto(`/${locale}/login${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`);
  await pageReady(page);
  // WebKit can hydrate the form after the first fill and clear it; fill again until both values stick.
  await expect(async () => {
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(PASSWORD);
    await expect(page.locator('#email')).toHaveValue(email, { timeout: 500 });
    await expect(page.locator('#password')).toHaveValue(PASSWORD, { timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await page.locator('form button[type=submit]').click();
}

/** First sign-in for a role that must use two-step sign-in: set it up and return the secret. */
export async function signInWithTotpSetup(page: Page, email: string): Promise<string> {
  await passwordSignIn(page, email);
  await page.waitForURL(/\/setup-2fa/);
  const secret = (await page.getByTestId('totp-secret').textContent())!.trim();
  await page.locator('#totp-code').fill(totp(secret));
  await page.getByRole('button', { name: 'Turn on two-step sign-in' }).click();
  await expect(page.getByRole('list', { name: 'Recovery codes' }).locator('li')).toHaveCount(10);
  await page.getByRole('button', { name: 'I have saved them, continue' }).click();
  // a super admin who belongs to no organisation starts in the console
  await page.waitForURL(/\/(dashboard\/overview|admin\/dashboard)/);
  return secret;
}

export async function axe(page: Page) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

export function collectProblems(page: Page): string[] {
  const out: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') out.push(`console: ${m.text()}`);
  });
  // Firefox reports a response stream cut off because the page is being left as "Error in input stream". Only that
  // message, and only within 2 seconds of a page navigation, is treated as expected; anything else is a problem.
  let navigatedAt = 0;
  page.on('request', (r) => {
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) navigatedAt = Date.now();
  });
  // WebKit reports a same-origin request cancelled by leaving the page (a link prefetch, or a screen's data fetch when
  // the screen unmounts) as "<url> due to access control checks." A same-origin request can never fail a real
  // cross-origin check, so for this app's own origin the message always means "cancelled". Other origins still count.
  const cancelledSameOrigin = /^\/localhost:\d+\/[^ ]* due to access control checks\.$/;
  page.on('pageerror', (e) => {
    const justNavigated = Date.now() - navigatedAt < 2_000;
    if (e.message === 'Error in input stream' && justNavigated) return;
    if (cancelledSameOrigin.test(e.message)) return;
    out.push(`pageerror: ${e.message}`);
  });
  return out;
}

/** Chooses an option in a shadcn select (the trigger button), by value or by its visible label. */
export async function pick(select: Locator, option: string | { label: string }) {
  await select.click();
  const list = select.page().getByRole('listbox');
  await (
    typeof option === 'string'
      ? list.locator(`[role=option][data-value="${option}"]`)
      : list.getByRole('option', { name: option.label, exact: true })
  ).click();
  await expect(list).toHaveCount(0);
}

/** Opens the header's user menu (profile, language, theme, low-bandwidth mode, sign out). */
export async function openUserMenu(page: Page) {
  await page.getByTestId('user-menu').click();
  await expect(page.getByRole('menu')).toBeVisible();
}

/** Picks a workspace in the header and waits until the page has refreshed with it. */
export async function switchWorkspace(page: Page, label: string) {
  const refreshed = page.waitForResponse((r) => r.request().headers()['rsc'] === '1', { timeout: 15_000 });
  await pick(page.getByTestId('workspace-switcher'), { label });
  await refreshed;
  await page.waitForLoadState('networkidle');
}

/** The sidebar's top-level entries: a button per module, or a link per page of the Super Admin console. */
export const moduleEntries = (page: Page) =>
  page.getByRole('navigation', { name: 'Modules' }).locator('[role=group] > ul > li > :first-child');

/** The open module's subpage links in the sidebar. */
export const sectionLinks = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Modules' })
    .locator('[data-slot=collapsible-content][data-state=open]')
    .getByRole('link');

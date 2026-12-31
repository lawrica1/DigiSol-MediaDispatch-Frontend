import { MODULES } from '@md/core';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { INNER_SCREENS } from '../src/lib/nav';
import {
  axe,
  collectProblems,
  moduleEntries,
  openUserMenu,
  sectionLinks,
  signInWithTotpSetup,
  switchWorkspace,
  pick,
} from './helpers';

test.describe.configure({ mode: 'serial' });

let ctx: BrowserContext;
let page: Page;
const owner = MODULES.filter((m) => m.id !== 'admin');

test.beforeAll(async ({ browser }) => {
  ctx = await browser.newContext();
  page = await ctx.newPage();
});
test.afterAll(async () => ctx.close());

test('Tenant Owner must set up two-step sign-in, gets 10 recovery codes, lands on the dashboard', async () => {
  await signInWithTotpSetup(page, 'owner@demo.example.com');
  await expect(page.locator('h1')).toHaveText('Overview');
});

test('sidebar shows the 21 modules a Tenant Owner may use, grouped, without Super Admin', async () => {
  const nav = page.getByRole('navigation', { name: 'Modules' });
  await expect(moduleEntries(page)).toHaveCount(21);
  await expect(nav.getByRole('button', { name: 'Super Admin' })).toHaveCount(0);
  await expect(nav.getByRole('group')).toHaveCount(8);
});

test('every module and child tab (126 screens) opens with its title, sidebar links and no errors', async () => {
  test.setTimeout(240_000);
  const problems = collectProblems(page);
  const overflow: string[] = [];
  for (const m of owner) {
    for (const t of m.tabs) {
      const res = await page.goto(`/en/${m.id}/${t.slug}`);
      expect(res?.status(), `${m.id}/${t.slug}`).toBe(200);
      await expect(page.locator('h1')).toHaveText(t.label);
      const tabs = sectionLinks(page);
      // inner pages have no link: the subpage they open from is highlighted instead
      await expect(tabs).toHaveCount(m.tabs.filter((x) => !(`${m.id}/${x.slug}` in INNER_SCREENS)).length);
      const parent = INNER_SCREENS[`${m.id}/${t.slug}`];
      const shown = parent ? m.tabs.find((x) => x.slug === parent)! : t;
      await expect(tabs.and(page.locator('[aria-current=page]'))).toHaveText(shown.label);
      // No screen may be wider than the viewport (phones included): wide tables scroll inside their own box.
      const w = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      if (w[0]! > w[1]! + 1) overflow.push(`${m.id}/${t.slug} ${w[0]}px > ${w[1]}px`);
    }
  }
  expect(problems).toEqual([]);
  expect(overflow).toEqual([]);
});

test('3.4 screens with sample data: all 41 open without errors and with no serious accessibility issues', async () => {
  test.setTimeout(300_000);
  const problems = collectProblems(page);
  await page.goto('/en/dashboard/overview');
  await switchWorkspace(page, 'Mboa Foods SARL · sample data');
  await expect(page.locator('main#main')).toHaveAttribute('data-workspace-type', 'client');
  const ids = ['campaigns', 'calendar', 'approvals', 'inbox', 'analytics', 'notifications', 'clients'];
  const screens = [
    ...owner.filter((m) => ids.includes(m.id)).flatMap((m) => m.tabs.map((t) => `${m.id}/${t.slug}`)),
    'dashboard/campaign-pulse',
  ];
  expect(screens).toHaveLength(41); // 40 tabs of the seven modules + Campaign Pulse
  const issues: string[] = [];
  for (const s of screens) {
    const res = await page.goto(`/en/${s}`);
    expect(res?.status(), s).toBe(200);
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('status')).toHaveCount(0); // finished loading
    await expect(page.getByText('Your role cannot open this screen.')).toHaveCount(0);
    if (process.env.SCREENS_DIR)
      await page.screenshot({
        path: `${process.env.SCREENS_DIR}/${s.replace('/', '--')}.png`,
        fullPage: true,
      });
    for (const v of await axe(page))
      issues.push(`${s}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  }
  expect(issues).toEqual([]);
  expect(problems).toEqual([]);
  await switchWorkspace(page, 'DigiSol Group');
  await expect(page.locator('main#main')).toHaveAttribute('data-workspace-type', 'internal');
});

test('3.5 money: the owner buys AI credits with MTN Mobile Money (sandbox) and gets a paid invoice', async () => {
  test.setTimeout(120_000);
  const problems = collectProblems(page);
  await page.goto('/en/billing/plan-usage');
  await expect(page.getByText('Test mode', { exact: true })).toBeVisible();
  await page.locator('[role=radio][value="ai-500"]').check();
  await pick(page.locator('#pay-method'), 'mtn_momo');
  await page.locator('#pay-phone').fill('670000001');
  await expect(page.getByText('Total:')).toBeVisible();
  await page.getByRole('button', { name: 'Send payment request' }).click();
  await expect(page.getByText(/Approve the request on/)).toBeVisible();
  await expect(page.getByText('Payment received. 500 AI credits were added.')).toBeVisible({
    timeout: 60_000,
  });
  await page.waitForLoadState('networkidle');
  expect((await axe(page)).map((v) => v.id)).toEqual([]);

  await page.goto('/en/billing/payment-history');
  await expect(page.getByRole('cell', { name: 'MTN Mobile Money' }).first()).toBeVisible();
  await page.goto('/en/billing/invoices-receipts');
  const row = page.getByRole('row', { name: /DS-\d{4}-\d{6} Test .* Paid FCFA 5,000/ }).first();
  await expect(row).toBeVisible();
  await expect(row.getByRole('button', { name: /^Receipt DS-/ })).toHaveText('Receipt');
  expect(problems).toEqual([]);
});

test('3.5 money: a card payment goes through the sandbox checkout page and comes back paid', async () => {
  test.setTimeout(120_000);
  const problems = collectProblems(page);
  await page.goto('/en/billing/plan-usage');
  await page.locator('[role=radio][value="seo-200"]').check();
  await pick(page.locator('#pay-method'), 'card');
  await expect(page.getByText('Card payments go through Stripe on a secure page.')).toBeVisible();
  await page.getByRole('button', { name: 'Pay by card' }).click();
  await page.waitForURL(/\/billing\/sandbox-checkout\?provider=stripe&ref=/);
  await expect(page.getByText('Test checkout')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect((await axe(page)).map((v) => v.id)).toEqual([]);
  await page.getByRole('button', { name: 'Pay (test)' }).click();
  await expect(page.getByText('Payment received. 200 SEO credits were added.')).toBeVisible();
  await page.getByRole('link', { name: 'Back to payment history' }).click();
  await page.waitForURL(/\/billing\/payment-history\?payment=/);
  await expect(page.getByRole('cell', { name: 'Card' }).first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('3.5 screens with sample data: all 26 open without errors and with no serious accessibility issues', async () => {
  test.setTimeout(300_000);
  const problems = collectProblems(page);
  await page.goto('/en/dashboard/overview');
  await switchWorkspace(page, 'Mboa Foods SARL · sample data');
  await expect(page.locator('main#main')).toHaveAttribute('data-workspace-type', 'client');
  const ids = ['billing', 'geo', 'ai', 'seo'];
  const screens = owner
    .filter((m) => ids.includes(m.id))
    .flatMap((m) => m.tabs.map((t) => `${m.id}/${t.slug}`));
  expect(screens).toHaveLength(26); // Billing 5, Audience & Geo 5, AI Hub 7, SEO 9
  const issues: string[] = [];
  for (const s of screens) {
    const res = await page.goto(`/en/${s}`);
    expect(res?.status(), s).toBe(200);
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('status').filter({ hasText: 'Loading' }), s).toHaveCount(0); // finished loading
    await expect(page.getByText('Your role cannot open this screen.')).toHaveCount(0);
    await expect(page.getByText('This screen is specified in the design pack')).toHaveCount(0);
    if (process.env.SCREENS_DIR)
      await page.screenshot({
        path: `${process.env.SCREENS_DIR}/${s.replace('/', '--')}.png`,
        fullPage: true,
      });
    for (const v of await axe(page))
      issues.push(`${s}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  }
  expect(issues).toEqual([]);
  expect(problems).toEqual([]);
  await switchWorkspace(page, 'DigiSol Group');
  await expect(page.locator('main#main')).toHaveAttribute('data-workspace-type', 'internal');
});

test('3.6 screens: Security and Settings (10 new tabs) open without errors and with no serious accessibility issues', async () => {
  test.setTimeout(180_000);
  const problems = collectProblems(page);
  await page.goto('/en/dashboard/overview');
  await switchWorkspace(page, 'DigiSol Group');
  await expect(page.locator('main#main')).toHaveAttribute('data-workspace-type', 'internal');
  const screens = [
    'security/login-activity',
    'security/bot-threat-events',
    'security/api-keys',
    'security/data-export-deletion',
    'settings/workspace',
    'settings/language-region',
    'settings/integrations',
    'settings/webhooks',
    'settings/developer-api',
    'security/audit-log',
  ];
  const issues: string[] = [];
  for (const s of screens) {
    const res = await page.goto(`/en/${s}`);
    expect(res?.status(), s).toBe(200);
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('status').filter({ hasText: 'Loading' }), s).toHaveCount(0);
    await expect(page.getByTestId('placeholder')).toHaveCount(0);
    if (process.env.SCREENS_DIR)
      await page.screenshot({
        path: `${process.env.SCREENS_DIR}/${s.replace('/', '--')}.png`,
        fullPage: true,
      });
    for (const v of await axe(page))
      issues.push(`${s}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  }
  expect(issues).toEqual([]);
  expect(problems).toEqual([]);
});

test('Security: create an API key (shown once), then revoke it', async () => {
  await page.goto('/en/security/api-keys');
  await page.locator('#org-name').fill('Website contact form');
  await page.getByLabel('post:view').check();
  await page.getByRole('button', { name: 'Create API key' }).click();
  const secret = page.locator('#secret-once');
  await expect(secret).toHaveValue(/^mdk_[A-Za-z0-9]{12}_[A-Za-z0-9_-]{43}$/);
  await page.getByRole('button', { name: 'I have saved it' }).click();
  await expect(page.locator('#secret-once')).toHaveCount(0);
  await expect(page.getByRole('cell', { name: 'Website contact form', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Revoke Website contact form' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Revoked.')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Website contact form', exact: true })).toHaveCount(0);
});

test('Settings: add a signed webhook endpoint, see its secret once, delete it', async () => {
  await page.goto('/en/settings/webhooks');
  await page.locator('#wh-url').fill('https://1.1.1.1/mediadispatch-hooks');
  await page.locator('#wh-desc').fill('Sample endpoint');
  await page.getByLabel(/^post\.published/).check();
  await page.getByRole('button', { name: 'Add endpoint' }).last().click();
  await expect(page.locator('#secret-once')).toHaveValue(/^whsec_/);
  await page.getByRole('button', { name: 'I have saved it' }).click();
  await expect(page.getByText('Sample endpoint')).toBeVisible();
  await page.getByRole('button', { name: 'Deliveries https://1.1.1.1/mediadispatch-hooks' }).click();
  await expect(page.getByText('Nothing sent to this endpoint yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Delete https://1.1.1.1/mediadispatch-hooks' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('No endpoints yet.')).toBeVisible();
});

test('Security: request a data export; the worker builds it and a download is offered', async () => {
  test.setTimeout(60_000);
  await page.goto('/en/security/data-export-deletion');
  await page.getByRole('button', { name: 'Request export' }).click();
  await expect(page.getByText('Export requested.')).toBeVisible();
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole('button', { name: /^Download DigiSol Group/ })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 45_000 });
  // The platform organisation can never be deleted.
  await pick(page.locator('#dr-kind'), 'deletion');
  await expect(page.getByText('The DigiSol platform organisation cannot be deleted.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Request deletion' })).toBeDisabled();
});

test('Settings: open a support ticket and close it', async () => {
  await page.goto('/en/settings/workspace');
  await expect(page.getByText('Sample: how do we add a second WhatsApp number?')).toBeVisible();
  await page.locator('#tk-subject').fill('Invoice copy for November');
  await pick(page.locator('#tk-cat'), 'billing');
  await page.locator('#tk-body').fill('Please send a copy of the November invoice.');
  await page.getByRole('button', { name: 'Open ticket' }).click();
  await expect(page.getByText('Ticket opened.')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Invoice copy for November/ })).toBeVisible();
  await page.getByRole('button', { name: 'Close ticket' }).click();
  await expect(page.getByText('Ticket closed.')).toBeVisible();
});

test('no serious or critical accessibility issues: one screen per module, light and dark', async () => {
  test.setTimeout(240_000);
  for (const theme of ['light', 'dark'] as const) {
    await ctx.addCookies([{ name: 'md_theme', value: theme, url: 'http://localhost:3100' }]);
    for (const m of owner) {
      await page.goto(`/en/${m.id}/${m.tabs[0]!.slug}`);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.waitForLoadState('networkidle');
      const v = await axe(page);
      expect(
        v.map((x) => `${theme} ${m.id}: ${x.id} ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([]);
    }
  }
  await ctx.addCookies([{ name: 'md_theme', value: 'light', url: 'http://localhost:3100' }]);
});

test('French: module names, tabs and screens are translated', async () => {
  await page.goto('/fr/team/users');
  await expect(page.locator('h1')).toHaveText('Utilisateurs');
  await expect(page.getByRole('button', { name: 'Équipe et accès' })).toBeVisible();
  await expect(sectionLinks(page).getByText('Utilisateurs')).toBeVisible();
  await expect(sectionLinks(page).getByText('Sessions et appareils')).toBeVisible();
  await page.goto('/fr/settings/webhooks');
  await expect(page.getByRole('heading', { name: "Ajouter un point d'accès" })).toBeVisible();
  await page.goto('/fr/billing/plan-usage');
  await expect(page.getByText('Choisir un pack')).toBeVisible();
  await expect(page.getByText('Mode test', { exact: true })).toBeVisible();
  await page.goto('/fr/campaigns/campaign-list');
  await expect(page.getByText('Nouvelle campagne').first()).toBeVisible();
  await openUserMenu(page);
  await page.getByRole('menuitem', { name: 'Switch to English' }).click();
  await expect(page).toHaveURL(/\/en\/campaigns\/campaign-list/);
});

test('dark theme and low-bandwidth mode persist across reloads; low-bandwidth loads no web fonts', async () => {
  await page.goto('/en/dashboard/overview');
  await openUserMenu(page);
  await page.getByRole('menuitem', { name: 'Switch to dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await openUserMenu(page);
  await page.getByRole('menuitemcheckbox', { name: 'Low-bandwidth mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-lb', '1');
  const fonts: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'font') fonts.push(r.url());
  });
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-lb', '1');
  expect(fonts).toEqual([]);
  await openUserMenu(page);
  await page.getByRole('menuitemcheckbox', { name: 'Low-bandwidth mode' }).click();
  await page.getByRole('menuitem', { name: 'Switch to light theme' }).click();
});

test('page search: Ctrl+K finds a page and opens it; the breadcrumb shows where it is', async () => {
  await page.goto('/en/dashboard/overview');
  await page.waitForLoadState('networkidle');
  await page.keyboard.press('Control+k');
  const box = page.getByRole('combobox', { name: 'Search pages' });
  await expect(box).toBeFocused();
  await box.fill('zzzz');
  await expect(page.getByText('No page matches “zzzz”.')).toBeVisible();
  await box.fill('contracts');
  await expect(page.getByRole('option').first()).toContainText('Contracts & Billing');
  await box.press('Enter');
  await expect(page).toHaveURL(/\/en\/clients\/contracts-billing/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const crumbs = page.getByRole('navigation', { name: 'You are here' });
  await expect(crumbs.locator('[aria-current=page]')).toHaveText('Contracts & Billing');
});

test('workspace switcher: the page follows the Internal or Client workspace chosen', async () => {
  await page.goto('/en/dashboard/overview');
  const sw = page.getByTestId('workspace-switcher');
  await sw.click();
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(12);
  await page.keyboard.press('Escape');
  await pick(sw, { label: 'Mboa Foods SARL' });
  await expect(page.locator('main#main')).toHaveAttribute('data-workspace-type', 'client');
  await expect(page.getByText('CLIENT', { exact: true })).toBeVisible();
  await pick(sw, { label: 'DigiSol Group' });
  await expect(page.locator('main#main')).toHaveAttribute('data-workspace-type', 'internal');
});

test('Team: people list, invite and revoke an invitation, audit log records it', async () => {
  await page.goto('/en/team/users');
  await expect(page.getByRole('cell', { name: 'owner@demo.example.com' })).toBeVisible();
  await page.goto('/en/team/invitations');
  await page.locator('#inv-email').fill('new.creator@demo.example.com');
  await pick(page.locator('#inv-role'), 'content_creator');
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByTestId('toast')).toContainText('Invitation sent to new.creator@demo.example.com');
  await expect(page.getByRole('cell', { name: 'new.creator@demo.example.com' })).toBeVisible();
  await page
    .getByRole('row', { name: /new\.creator/ })
    .getByRole('button', { name: 'Revoke' })
    .click();
  await expect(page.getByRole('cell', { name: 'new.creator@demo.example.com' })).toHaveCount(0);
  await page.goto('/en/security/audit-log');
  await page.locator('#audit-filter').fill('member.');
  await page.getByRole('button', { name: 'Filter' }).click();
  await expect(page.getByRole('cell', { name: 'member.invited' }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: 'member.invitation_revoked' }).first()).toBeVisible();
});

test('Team: create a Client workspace; the switcher offers it', async () => {
  await page.goto('/en/team/workspaces');
  await page.locator('#ws-name').fill('Bafut Coffee Co');
  await pick(page.locator('#ws-type'), 'client');
  await page.locator('#ws-client').fill('Bafut Coffee Co (fictional)');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByTestId('toast')).toContainText('Bafut Coffee Co is ready.');
  await page.getByTestId('workspace-switcher').click();
  await expect(page.getByRole('option', { name: 'Bafut Coffee Co' })).toHaveCount(1);
  await page.keyboard.press('Escape');
});

test('Sessions: this device is listed and marked', async () => {
  await page.goto('/en/team/sessions-devices');
  await expect(page.getByText('This device')).toBeVisible();
});

test('an expired access token is renewed silently and you stay on the page', async () => {
  const keep = (await ctx.cookies()).filter((c) => c.name !== 'md_at');
  await ctx.clearCookies();
  await ctx.addCookies(keep);
  await page.goto('/en/team/users');
  await expect(page).toHaveURL(/\/en\/team\/users$/);
  await expect(page.locator('h1')).toHaveText('Users');
});

test('a client cannot choose its own IP through the web gateway (rate limits stay per real client)', async ({
  playwright,
}) => {
  const anon = await playwright.request.newContext({ baseURL: 'http://localhost:3100' });
  const r = await anon.post('/api/auth/login', {
    headers: { origin: 'http://localhost:3100', 'x-forwarded-for': '6.6.6.6', 'x-real-ip': '6.6.6.6' },
    data: { email: 'analyst@demo.example.com', password: 'Mboa-Foods-e2e-2026!' },
  });
  expect(r.status()).toBe(200);
  await anon.dispose();
  await page.goto('/en/security/audit-log');
  await page.locator('#audit-filter').fill('auth.login');
  await page.getByRole('button', { name: 'Filter' }).click();
  await expect(page.getByRole('cell', { name: 'auth.login', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: '6.6.6.6' })).toHaveCount(0);
});

test('phone width (390 px): no sideways scrolling, menu opens and closes', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    '/en/team/users',
    '/en/team/invitations',
    '/fr/settings/profile',
    '/en/security/audit-log',
    '/en/dashboard/overview',
  ]) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await page.getByRole('button', { name: 'Open menu' }).click();
  const nav = page.getByRole('navigation', { name: 'Modules' });
  await nav.getByRole('button', { name: 'Team & Access' }).click();
  await nav.getByRole('link', { name: 'Users', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/team\/users/);
  await page.setViewportSize({ width: 1280, height: 720 });
});

test('the Super Admin console is not reachable for a Tenant Owner', async () => {
  const r = await page.goto('/en/admin/tenants');
  expect(r?.status()).toBe(404);
});

// ── 3.2 Publishing core: connect channels, compose, Preflight, publish through the worker, live status ──────────
test('Channels: connect Facebook and LinkedIn through consent and account choice (sandbox platforms)', async () => {
  test.setTimeout(90_000);
  const problems = collectProblems(page);
  await page.goto('/en/dashboard/overview');
  await switchWorkspace(page, 'Mboa Foods SARL');
  await expect(page.locator('main#main')).toHaveAttribute('data-workspace-type', 'client');
  for (const p of ['Facebook', 'LinkedIn']) {
    await page.goto('/en/channels/add-channel');
    await page.getByRole('button', { name: `Connect ${p}` }).click();
    await page.waitForURL(/\/channels\/add-channel\?pick=/);
    await expect(page.getByRole('heading', { name: `Choose the ${p} accounts to connect` })).toBeVisible();
    await page.getByRole('button', { name: 'Connect the chosen accounts' }).click();
    await expect(page.getByTestId('toast').filter({ hasText: /connected\./ })).toBeVisible();
  }
  await page.goto('/en/channels/connected-accounts');
  await expect(page.getByRole('cell', { name: 'Facebook' }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: 'LinkedIn' }).first()).toBeVisible();
  await page.goto('/en/channels/platform-limits');
  await expect(page.getByRole('row')).toHaveCount(12);
  expect(problems).toEqual([]);
});

test('Compose: write, add media, pass Preflight, publish now; live status shows Published', async () => {
  test.setTimeout(120_000);
  const problems = collectProblems(page);
  await page.goto('/en/compose/master-post');
  // a fresh session has no open post; otherwise start a new one
  await expect(page.getByRole('heading', { name: /^(New post|Edit post)$/ })).toBeVisible();
  const startNew = page.getByRole('button', { name: 'Start a new post' });
  if (await startNew.isVisible()) await startNew.click();
  await expect(page.getByRole('heading', { name: 'New post' })).toBeVisible();
  await page.locator('#mp-title').fill('Ndolé Friday at Mboa Foods');
  await page
    .locator('#mp-body')
    .fill('Ndolé Friday is back at Mboa Foods, Buea. Order before noon for delivery.');
  await page.locator('#mp-tags').fill('#Buea #Ndole');
  const boxes = page.getByRole('group', { name: 'Publish to' }).getByRole('checkbox');
  const n = await boxes.count();
  for (let i = 0; i < Math.min(n, 3); i++) await boxes.nth(i).check();
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByText('Saved. Preflight ran on every channel.')).toBeVisible();

  await page.goto('/en/compose/media');
  await page.getByRole('checkbox', { name: /new Mboa Foods menu/ }).check();
  // upload without leaving Compose: scanned, then ticked next to what was already chosen
  await page.getByTestId('media-upload').setInputFiles({
    name: 'compose-upload.png',
    mimeType: 'image/png',
    buffer: await page.screenshot({ clip: { x: 0, y: 0, width: 600, height: 600 } }),
  });
  await expect(page.getByText('File checked and selected.')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(2);
  await page.getByRole('button', { name: 'Save media' }).click();
  await expect(page.getByText('Media saved. Preflight ran again.')).toBeVisible();

  await page.goto('/en/compose/preflight-check');
  await expect(page.getByText('Ready to publish: no blockers.')).toBeVisible();
  await page.goto('/en/compose/preview');
  await expect(page.locator('[data-testid^=preview-]')).toHaveCount(Math.min(n, 3));

  await page.goto('/en/compose/schedule-publish');
  await page.getByRole('button', { name: 'Publish now' }).click();
  await expect(page.getByText('Publishing now. Status updates below.')).toBeVisible();
  // the worker publishes; live status (or the 30 s refresh) updates the page without a reload
  await expect(page.locator('[data-testid^=delivery-]').filter({ hasText: 'Published' })).toHaveCount(
    Math.min(n, 3),
    { timeout: 60_000 },
  );
  await expect(page.getByTestId('post-header')).toContainText('Published');
  expect(problems).toEqual([]);
});

test('Compose: a platform refusal shows Failed with the reason and Fix & retry; Dashboard lists it', async () => {
  test.setTimeout(120_000);
  await page.goto('/en/compose/master-post');
  await page.getByRole('button', { name: 'Start a new post' }).click();
  await expect(page.getByRole('heading', { name: 'New post' })).toBeVisible();
  await page.locator('#mp-body').fill('Refusal drill [fail:validation]');
  await page.getByRole('group', { name: 'Publish to' }).getByRole('checkbox').first().check();
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByText('Saved. Preflight ran on every channel.')).toBeVisible();
  await page.goto('/en/compose/schedule-publish');
  await page.getByRole('button', { name: 'Publish now' }).click();
  const row = page.locator('[data-testid^=delivery-]').first();
  await expect(row).toContainText('Failed', { timeout: 60_000 });
  await expect(row).toContainText('The platform refused this post');
  await row.getByText('Technical detail').click();
  await expect(row).toContainText('sandbox validation');
  await expect(row.getByRole('button', { name: 'Retry now' })).toBeVisible();
  await page.goto('/en/dashboard/overview');
  await expect(page.getByRole('heading', { name: 'Needs action' })).toBeVisible();
  await expect(page.getByText('The platform refused this post').first()).toBeVisible();
});

test('Compose: a retry that needs approval offers Send for approval', async () => {
  // The rule itself is covered by the API integration tests; the answers are stubbed to check the screen.
  let gate = 'required';
  await page.route('**/api/posts/*/versions/*/retry', (r) =>
    r.fulfill({
      status: 409,
      json: { error: { code: 'conflict', message: 'x', fields: { approval: gate } } },
    }),
  );
  await page.route('**/api/posts/*/approval', (r) => {
    gate = 'pending';
    return r.fulfill({ status: 201, json: { id: 'stub' } });
  });
  await page.goto('/en/compose/schedule-publish');
  await page.getByRole('button', { name: 'Retry now' }).click();
  await expect(page.getByText('This post needs approval before it can go out.')).toBeVisible();
  await page.getByRole('button', { name: 'Send for approval' }).click();
  await expect(page.getByText('Sent for approval.')).toBeVisible();
  await page.getByRole('button', { name: 'Retry now' }).click();
  await expect(page.getByText('This post is waiting for approval.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send for approval' })).toHaveCount(0);
  await page.unrouteAll();
});

test('Publishing screens: no serious accessibility issues, French labels', async () => {
  test.setTimeout(180_000);
  const screens = [
    'dashboard/overview',
    'dashboard/today-s-schedule',
    'dashboard/channel-health',
    'dashboard/quick-create',
    'compose/master-post',
    'compose/per-platform-versions',
    'compose/media',
    'compose/preflight-check',
    'compose/preview',
    'compose/schedule-publish',
    'channels/connected-accounts',
    'channels/add-channel',
    'channels/channel-health',
    'channels/platform-limits',
    'channels/posting-rules',
  ];
  for (const s of screens) {
    await page.goto(`/en/${s}`);
    await page.waitForLoadState('networkidle');
    // Verification evidence: SCREENS_DIR=... saves each publishing screen (used for the 3.2 report).
    if (process.env.SCREENS_DIR)
      await page.screenshot({
        path: `${process.env.SCREENS_DIR}/${s.replace('/', '--')}.png`,
        fullPage: true,
      });
    const v = await axe(page);
    expect(v.map((x) => `${s}: ${x.id} ${x.nodes.map((nd) => nd.target.join(' ')).join(', ')}`)).toEqual([]);
  }
  await page.goto('/fr/compose/schedule-publish');
  await expect(page.getByRole('heading', { name: 'Diffusion par canal' })).toBeVisible();
  if (process.env.SCREENS_DIR)
    await page.screenshot({
      path: `${process.env.SCREENS_DIR}/fr--compose--schedule-publish.png`,
      fullPage: true,
    });
  await page.goto('/fr/channels/channel-health');
  await expect(page.getByRole('button', { name: 'Vérifier' }).first()).toBeVisible();
  await page.goto('/en/dashboard/overview');
  await switchWorkspace(page, 'DigiSol Group');
  await expect(page.locator('main#main')).toHaveAttribute('data-workspace-type', 'internal');
});

test('sign out ends the session; the old cookies no longer work', async () => {
  const before = await ctx.cookies();
  await page.goto('/en/dashboard/overview');
  await openUserMenu(page);
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/en\/login\?signedOut=1/);
  await expect(page.getByRole('status')).toContainText('You are signed out.');
  const at = before.find((c) => c.name === 'md_at')!;
  const r = await page.request.get('/api/me', { headers: { cookie: `md_at=${at.value}` } });
  expect(r.status()).toBe(401);
});

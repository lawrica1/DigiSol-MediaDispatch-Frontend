import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { axe, collectProblems, passwordSignIn, switchWorkspace, pick } from './helpers';

/**
 * 3.4 Plan, engage and measure, as a Marketing Manager in the fictional client workspace "Mboa Foods SARL · sample data".
 * Covers a two-step approval that ends with the client approving from a link (no account), the two-person rule on
 * boosts, a new campaign, the calendar, analytics with a table view, a CSV report built by the worker, and the
 * notification that the client decided. Every screen is checked with axe.
 */
test.describe.configure({ mode: 'serial' });

let ctx: BrowserContext;
let page: Page;
let problems: string[];
let reviewUrl = '';

async function noA11yIssues(where: string) {
  await page.waitForLoadState('networkidle');
  if (process.env.SCREENS_DIR)
    await page.screenshot({
      path: `${process.env.SCREENS_DIR}/engage-${where.replace(/\W+/g, '-')}.png`,
      fullPage: true,
    });
  const v = await axe(page);
  expect
    .soft(v.map((x) => `${where}: ${x.id} ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`))
    .toEqual([]);
}

test.beforeAll(async ({ browser }) => {
  ctx = await browser.newContext();
  page = await ctx.newPage();
  problems = collectProblems(page);
  await passwordSignIn(page, 'manager@demo.example.com');
  await page.waitForURL(/\/dashboard\/overview/);
  await switchWorkspace(page, 'Mboa Foods SARL · sample data');
  await expect(page.locator('main#main')).toHaveAttribute('data-workspace-type', 'client');
});
test.afterAll(async () => ctx.close());

test('Approvals: the manager approves the first step, then makes a one-time client review link', async () => {
  await page.goto('/en/approvals/my-approvals');
  await expect(page.getByRole('link', { name: 'Ndolé Friday: family size' })).toBeVisible();
  await noA11yIssues('my approvals');
  await page.getByRole('button', { name: 'Approve', exact: true }).first().click();
  await expect(page.getByText('Approved.', { exact: true })).toBeVisible();

  await page.goto('/en/approvals/client-review-links');
  await noA11yIssues('client review links');
  await pick(page.locator('#rl-ap'), { label: 'Ndolé Friday: family size' });
  await page.locator('#rl-email').fill('reviewer@demo.example.com');
  await page.locator('#rl-name').fill('Mme Ngo Biyong');
  await page.getByRole('button', { name: 'Create link and email it' }).click();
  const code = page.locator('code', { hasText: '/review/' });
  await expect(code).toBeVisible();
  reviewUrl = (await code.textContent())!.trim();
  expect(reviewUrl).toMatch(/\/review\/[A-Za-z0-9_-]{43}$/);
});

test('Client review page: no account, French, approve once; the link then stops working', async ({
  browser,
}) => {
  const guestCtx = await browser.newContext();
  const guest = await guestCtx.newPage();
  const guestProblems = collectProblems(guest);
  const frUrl = reviewUrl.replace('/review/', '/fr/review/');
  await guest.goto(frUrl);
  await expect(guest.getByRole('heading', { name: 'Relire une publication' })).toBeVisible();
  await expect(guest.getByText('New family size ndolé for 6 people.')).toBeVisible();
  const v = await axe(guest);
  expect.soft(v.map((x) => x.id)).toEqual([]);
  // A reason is needed to reject or ask for changes.
  await expect(guest.getByRole('button', { name: 'Rejeter' })).toBeDisabled();
  await guest.locator('#gr-name').fill('Mme Ngo Biyong');
  // Wait for the decision to be saved before reading the page: headless Firefox under the test driver crashed when
  // the driver searched the page while it was being replaced (3.7 verification report, browser notes).
  const saved = guest.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().includes('/api/review/'),
  );
  await guest.getByRole('button', { name: 'Approuver' }).click();
  expect((await saved).status()).toBe(200);
  await expect(guest.getByText('Merci. Votre décision a été enregistrée : Approuvé.')).toBeVisible();
  await guest.reload();
  await expect(guest.getByText('Ce lien de relecture n’est pas valide ou a déjà été utilisé.')).toBeVisible();
  expect(guestProblems.filter((p) => !/40[49]/.test(p))).toEqual([]);
  await guestCtx.close();
});

test('the approval is finished; the writer who asked is notified that the client decided', async ({
  browser,
}) => {
  await page.goto('/en/approvals/my-approvals');
  await page.getByLabel('Only mine').uncheck();
  await pick(page.locator('#ap-status'), 'approved');
  await expect(page.getByRole('link', { name: 'Ndolé Friday: family size' })).toBeVisible();
  await page.goto('/en/notifications/channels');
  await noA11yIssues('notification channels');

  const writerCtx = await browser.newContext();
  const writer = await writerCtx.newPage();
  await passwordSignIn(writer, 'creator@demo.example.com');
  await writer.waitForURL(/\/dashboard\/overview/);
  await switchWorkspace(writer, 'Mboa Foods SARL · sample data');
  await expect(writer.locator('main#main')).toHaveAttribute('data-workspace-type', 'client');
  await writer.goto('/en/notifications/notification-center');
  await expect(writer.getByText(/Approval decided/).first()).toBeVisible();
  const v = await axe(writer);
  expect.soft(v.map((x) => x.id)).toEqual([]);
  await writer.getByRole('button', { name: 'Mark all read' }).click();
  await expect(writer.getByText('0 unread')).toBeVisible();
  await writerCtx.close();
});

test('Boost & Paid Ads: simulation banner; the person who asked cannot approve their own boost', async () => {
  await page.goto('/en/campaigns/boost-paid-ads');
  await expect(page.getByText('Simulation mode')).toBeVisible();
  await expect(page.getByText('Waiting for approval').first()).toBeVisible();
  // Seeded boost was requested by this manager: only Cancel is offered, never Approve.
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cancel', exact: true }).first()).toBeVisible();
  await noA11yIssues('boost');
});

test('Campaigns: create a campaign; it appears in the list and in Campaign Pulse', async () => {
  await page.goto('/en/campaigns/campaign-list');
  await expect(page.getByText('Ndolé Fridays').first()).toBeVisible();
  await noA11yIssues('campaign list');
  await page.goto('/en/campaigns/campaign-builder');
  await noA11yIssues('campaign builder');
  await page.locator('#cb-name').fill('Koki Corner launch');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByText('Campaign “Koki Corner launch” created.')).toBeVisible();
  await page.goto('/en/campaigns/campaign-list');
  await expect(page.getByRole('cell', { name: /Koki Corner launch/ })).toBeVisible();
  await page.goto('/en/dashboard/campaign-pulse');
  await noA11yIssues('campaign pulse');
});

test('Inbox reply journey: a community manager replies; the worker reports a plain reason and offers retry', async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const cmCtx = await browser.newContext();
  const cm = await cmCtx.newPage();
  const cmProblems = collectProblems(cm);
  await passwordSignIn(cm, 'community@demo.example.com');
  await cm.waitForURL(/\/dashboard\/overview/);
  await switchWorkspace(cm, 'Mboa Foods SARL · sample data');
  await expect(cm.locator('main#main')).toHaveAttribute('data-workspace-type', 'client');
  await cm.goto('/en/inbox/comments');
  const first = cm.getByRole('list', { name: 'Conversations' }).getByRole('button').first();
  const subject = (await first.locator('b').textContent())!.trim();
  await first.click();
  await cm.locator('#rp-text').fill('Merci ! Nous livrons à Buea samedi.');
  await cm.getByRole('button', { name: 'Send reply' }).click();
  await expect(cm.getByText('Reply on its way.')).toBeVisible();
  await expect(cm.getByText('Merci ! Nous livrons à Buea samedi.')).toBeVisible();
  // The seeded channels are samples with no account behind them: the worker refuses honestly, in plain words.
  // After a reply the conversation waits on the customer, so look for it under every status.
  await expect(async () => {
    await cm.reload();
    await pick(cm.locator('#ib-status'), '');
    await cm
      .getByRole('list', { name: 'Conversations' })
      .getByRole('button', { name: subject })
      .first()
      .click();
    await expect(cm.getByText(/This is a sample channel with no real account/)).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 45_000 });
  await expect(cm.getByText('Not sent').first()).toBeVisible();
  await expect(cm.getByRole('button', { name: /Check on the platform first/ }).first()).toBeVisible();
  const v = await axe(cm);
  expect.soft(v.map((x) => x.id)).toEqual([]);
  // The sender is told too.
  await cm.goto('/en/notifications/notification-center');
  await expect(cm.getByText('A reply was not sent').first()).toBeVisible();
  expect(cmProblems).toEqual([]);
  await cmCtx.close();
});

test('Calendar and Inbox open with seeded posts, holidays and conversations', async () => {
  await page.goto('/en/calendar/month-week-day');
  await expect(page.getByText('Drag a post to another day to move it.', { exact: false })).toBeVisible();
  await noA11yIssues('calendar month');
  await page.goto('/en/calendar/holidays-events');
  await expect(page.getByText(/National Day|Fête nationale/).first()).toBeVisible();
  await page.goto('/en/inbox/all-messages');
  await noA11yIssues('inbox');
  await page.goto('/en/inbox/assignments-sla');
  await noA11yIssues('inbox sla');
});

test('Analytics: daily chart with a table view; a CSV report is built by the worker and can be downloaded', async () => {
  test.setTimeout(120_000);
  await page.goto('/en/analytics/overview');
  await expect(page.getByRole('img', { name: /Views: .* in total/ })).toBeVisible();
  await page.getByText('Show table').first().click();
  await expect(page.getByRole('columnheader', { name: 'Date' }).first()).toBeVisible();
  await noA11yIssues('analytics overview');
  await page.goto('/en/analytics/report-builder-scheduled-reports');
  await noA11yIssues('report builder');
  await page.getByRole('button', { name: 'Build now' }).click();
  await expect(page.getByText('Report is being built.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download' }).first()).toBeVisible({ timeout: 90_000 });
  expect(problems).toEqual([]);
});

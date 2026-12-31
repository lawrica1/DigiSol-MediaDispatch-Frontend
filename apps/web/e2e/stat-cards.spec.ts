import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';
import { collectProblems, pageReady, passwordSignIn, signInWithTotpSetup, switchWorkspace } from './helpers';

/** Every screen with stat cards that needs nothing opened first (no design, video or campaign). */
const SCREENS = [
  'dashboard/overview',
  'analytics/overview',
  'inbox/assignments-sla',
  'notifications/delivery-log',
  'clients/portfolio-overview',
  'clients/internal-work',
  'ai/provider-keys-usage',
  'billing/plan-usage',
  'billing/credits',
  'geo/location-tagging',
  'seo/seo-overview',
  'seo/site-audit',
  'seo/seo-reports',
  'media/usage-rights-expiry',
];
const cards = (page: Page) => page.locator('main [data-slot=kpi]');

/** Opens the screen; false when the role can't. */
async function open(page: Page, screen: string) {
  if ((await page.goto(`/en/${screen}`))?.status() === 404) return false;
  await pageReady(page);
  await page.waitForLoadState('networkidle');
  return true;
}

/** Uses every card of every screen the role can open and returns the ones that lead nowhere. */
async function deadCards(page: Page) {
  const dead: string[] = [];
  let used = 0;
  for (const screen of SCREENS) {
    if (!(await open(page, screen))) continue;
    const n = await cards(page).count();
    const links = new Set<string>();
    for (let i = 0; i < n; i++) {
      const card = cards(page).nth(i);
      const where = `${screen}: ${(await card.innerText()).split('\n')[0]}`;
      const href = await card.getAttribute('href');
      const tag = await card.evaluate((e) => e.tagName);
      used++;
      if (tag === 'BUTTON') {
        const was = await card.getAttribute('aria-pressed');
        await card.click();
        // The card for "everything" stays pressed; the others switch their list on, and off again.
        if (was === 'false') await expect(card, where).toHaveAttribute('aria-pressed', 'true');
      } else if (href?.startsWith('#')) {
        await card.click();
        await expect(page.locator(href), where).toBeInViewport();
      } else if (href) links.add(href);
      else dead.push(where);
    }
    for (const href of links) {
      const r = await page.request.get(href);
      if (r.status() !== 200) dead.push(`${screen} → ${href}: ${r.status()}`);
    }
  }
  return { dead, used };
}

/** Another spec may have set up the owner's two-step sign-in already: start it afresh. */
test.beforeAll(async () => {
  const admin = process.env.E2E_PG_ADMIN_URL ?? 'postgresql://postgres:devpass@localhost:5432/postgres';
  const db = new pg.Client({ connectionString: admin.replace(/\/[^/?]+(\?|$)/, '/mediadispatch_e2e$1') });
  await db.connect();
  await db.query(
    "UPDATE users SET totp_secret_enc = NULL, totp_enabled_at = NULL, totp_last_counter = NULL WHERE email = 'owner@demo.example.com'",
  );
  await db.end();
});

test('every stat card opens the data behind its figure', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = collectProblems(page);
  await signInWithTotpSetup(page, 'owner@demo.example.com');
  await switchWorkspace(page, 'Mboa Foods SARL · sample data');
  const { dead, used } = await deadCards(page);
  expect(dead).toEqual([]);
  expect(used).toBeGreaterThan(40);

  // A link opens the list with the filter that matches the card.
  await open(page, 'analytics/overview');
  await cards(page).filter({ hasText: 'Clicks' }).click();
  await expect(page).toHaveURL(/post-performance\?sort=clicks&days=28/);
  await expect(page.locator('#pp-sort')).toHaveText('Clicks');
  await expect(page.getByRole('table')).toBeVisible();

  // Campaign results: a card sorts the posts by its figure.
  await open(page, 'campaigns/results');
  await page.locator('#pick-campaign').click();
  await page.getByRole('listbox').getByRole('option').nth(1).click();
  await expect(cards(page)).toHaveCount(4);
  await expect(cards(page).last()).toHaveAttribute('href', '/en/campaigns/boost-paid-ads');

  // On the same page the card filters the list, by keyboard too, and a second press shows everything again.
  await open(page, 'billing/credits');
  const ai = cards(page).first();
  await ai.focus();
  await page.keyboard.press('Enter');
  await expect(ai).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#ledger-kind')).not.toHaveText('All');
  await page.keyboard.press('Enter');
  await expect(page.locator('#ledger-kind')).toHaveText('All');
  expect(problems.filter((p) => !p.includes('404'))).toEqual([]);
});

test('a card never leads to a page the role cannot open', async ({ page }) => {
  test.setTimeout(120_000);
  await passwordSignIn(page, 'analyst@demo.example.com');
  await page.waitForURL(/\/dashboard\/overview/);
  const { dead } = await deadCards(page);
  // A card without a link is right here; a link that answers "not found" is not.
  expect(dead.filter((d) => d.includes('→'))).toEqual([]);
});

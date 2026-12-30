import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MODULES } from '@md/core';
import { overlaySvg, type Meta, type OverlayNode } from '@md/creative-library/shared';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { BACKEND_DIR } from '../playwright.config';
import { axe, collectProblems, passwordSignIn } from './helpers';

// Library metadata (formats) from the backend checkout, which owns the library data.
const LIBRARY_META = JSON.parse(
  readFileSync(path.join(BACKEND_DIR, 'packages/creative-library/data/meta.json'), 'utf8'),
) as Meta;

/**
 * 3.3 Creative Studio, as a Content Creator of the Technology Division (one workspace only).
 * The wizard path must take a new user from a goal to a checked, exported WhatsApp file in under 5 minutes.
 */
test.describe.configure({ mode: 'serial' });

let ctx: BrowserContext;
let page: Page;
let problems: string[];
let designId = '';
const PHOTO = path.join(import.meta.dirname, 'fixtures/team-photo.jpg');

async function noA11yIssues(where: string) {
  await page.waitForLoadState('networkidle');
  // Verification evidence: SCREENS_DIR=... keeps a screenshot of each checked step (3.3 report).
  if (process.env.SCREENS_DIR)
    await page.screenshot({
      path: `${process.env.SCREENS_DIR}/studio-${where.replace(/\W+/g, '-')}.png`,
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
  await passwordSignIn(page, 'creator@demo.example.com');
  await page.waitForURL(/\/dashboard\/overview/);
});
test.afterAll(async () => ctx.close());

test('Start Wizard to a checked WhatsApp export in under 5 minutes (Brand Check, consent, Lite), accessible at every step', async () => {
  test.setTimeout(300_000);
  const t0 = Date.now();

  // 1-4: goal, unit and activity, platforms and language, template
  await page.goto('/en/studio/start-wizard');
  await noA11yIssues('wizard goal');
  await page.getByRole('button', { name: /Teach a quick tip/ }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next: choose a template' }).click();
  await page.locator('#wiz-campaign').fill('Tips week');
  await noA11yIssues('wizard template');
  await page.getByRole('button', { name: 'Use template TPL-TEC-A3-001' }).click();

  // 5: personalise in the editor; the placeholder photo is flagged until a real one is placed
  await page.waitForURL(/\/studio\/canvas-editor\?design=/);
  designId = new URL(page.url()).searchParams.get('design')!;
  await expect(page.getByText('Placeholder still in place')).toBeVisible();
  await expect(page.getByRole('img').first()).toBeVisible();
  await noA11yIssues('editor');
  await page.getByLabel('Headline').fill('How DigiSol Connect works: 3 steps');
  await expect(page.getByText('Not saved yet')).toBeVisible();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 15_000 }); // autosave after 5 s
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByLabel('Headline')).toHaveValue('How DigiSol Connect works, in 3 steps');
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(page.getByLabel('Headline')).toHaveValue('How DigiSol Connect works: 3 steps');

  // real photo: uploaded, virus-scanned, placed; consent recorded
  await page.getByRole('button', { name: 'Choose photo' }).click();
  await page.getByTestId('photo-upload').setInputFiles(PHOTO);
  await expect(page.getByRole('button', { name: 'Consent is on file' })).toBeVisible({ timeout: 60_000 });
  await page.locator('[id^=holder-]').fill('Mboa Foods SARL (fictional)');
  await page.getByRole('button', { name: 'Consent is on file' }).click();
  await expect(page.getByText('Consent recorded.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Consent is on file' })).toBeHidden();

  // 6: Brand Check passes, then Export & Resize
  await page.getByRole('button', { name: 'Next: Brand Check' }).click();
  await page.waitForURL(/\/studio\/brand-check/);
  await expect(page.getByText('No blocking items: this design can be exported for publishing.')).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(/^0 failures$/)).toBeVisible({ timeout: 30_000 });
  await noA11yIssues('brand check');
  await page.getByRole('link', { name: 'Go to Export & Resize' }).click();
  await page.waitForURL(/\/studio\/export-resize/);

  // WhatsApp Status only: a messaging format, so Lite is chosen by default
  const sizes = page.getByRole('group', { name: 'Sizes' });
  await sizes.getByRole('button', { name: /^wa-status/ }).click();
  await sizes.getByRole('button', { name: /^feed-4x5/ }).click();
  const presets = page.getByRole('group', { name: 'Quality presets' });
  await expect(presets.getByRole('button', { name: 'Lite', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(presets.getByRole('button', { name: 'Standard', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await noA11yIssues('export');
  await page.getByRole('button', { name: /^Export \d+ files?$/ }).click();
  await expect(page.getByText('Done', { exact: true }).first()).toBeVisible({ timeout: 120_000 });
  const link = page.getByRole('link', { name: 'Download' }).first();
  await expect(link).toBeVisible();
  await expect(page.getByText(/_wa-status_en_lite/).first()).toBeVisible();
  const href = await link.getAttribute('href');
  const file = await page.request.get(href!);
  expect(file.status()).toBe(200);
  expect(file.headers()['content-type']).toMatch(/^image\/(jpeg|webp|png)$/);
  expect((await file.body()).length).toBeLessThanOrEqual(5 * 1024 * 1024); // WhatsApp image limit

  // saves only happen when something changed: Brand Check and export do not bump the version
  const saved = await page.evaluate(async (id) => {
    const ws = document.cookie.match(/md_ws=([^;]+)/)?.[1] ?? '';
    return (await (
      await fetch(`/api/studio/designs/${id}`, { headers: { 'x-workspace-id': ws } })
    ).json()) as { version: number };
  }, designId);
  expect(saved.version).toBeLessThanOrEqual(6);

  // earlier exports list now shows it
  await expect(page.getByText(/1 file/).last()).toBeVisible();
  await noA11yIssues('export done');
  const elapsed = Date.now() - t0;
  test.info().annotations.push({ type: 'wizard-ms', description: String(elapsed) });
  expect(elapsed).toBeLessThan(5 * 60_000);
});

test('Media Library: the uploaded photo is listed as clean with consent; brand kit and video wizard show their rules', async () => {
  await page.goto('/en/media/all-assets');
  await expect(page.getByText('team-photo.jpg').first()).toBeVisible();
  await noA11yIssues('media');

  // Internal workspaces start with the DigiSol Brand Atlas kit; colour pairs below WCAG AA are flagged
  await page.goto('/en/brand/colours');
  await expect(page.locator('#bk-sel option:checked')).toHaveText('DigiSol Brand Atlas v1.0 (default)');
  await expect(page.getByText('Contrast pairs')).toBeVisible();
  await expect(
    page
      .getByRole('row')
      .filter({ hasText: /Blue.*White|White.*Blue/ })
      .first(),
  ).toContainText('Fails · not for text');
  await noA11yIssues('brand colours');

  await page.goto('/en/video/video-wizard');
  await expect(page.getByText(/Cost is shown before anything is generated/)).toBeVisible();
  await noA11yIssues('video wizard');
});

async function savedDoc() {
  return page.evaluate(async (id) => {
    const ws = document.cookie.match(/md_ws=([^;]+)/)?.[1] ?? '';
    const r = (await (
      await fetch(`/api/studio/designs/${id}`, { headers: { 'x-workspace-id': ws } })
    ).json()) as { document: { format: string; overlay: Record<string, OverlayNode[]> } };
    return r.document;
  }, designId);
}

let parity = '';
test('Doodle Tools on Konva: draw, move, resize keys, erase and notes; the exported SVG matches the editor', async () => {
  await page.goto('/en/studio/doodle-tools');
  const surface = page.getByTestId('doodle-surface');
  await expect(surface.locator('canvas').first()).toBeVisible();
  // On a desktop the drawing area starts above the fold. On a phone the header and template details come first, so
  // the page is scrolled to it (below).
  if (!test.info().project.use.isMobile) {
    await page.evaluate(() => window.scrollTo(0, 0));
    const box = (await surface.boundingBox())!;
    expect(box.y + box.height * 0.4).toBeLessThan(page.viewportSize()!.height);
  }
  // On a phone the tools sit below the design and pressing one scrolls the page, so the surface is scrolled back
  // under the sticky header and measured again before each move.
  const bringSurfaceIntoView = () =>
    surface.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 200));
  await bringSurfaceIntoView();
  let cur = (await surface.boundingBox())!;
  const at = (fx: number, fy: number) => [cur.x + cur.width * fx, cur.y + cur.height * fy] as const;
  const drag = async (from: readonly [number, number], to: readonly [number, number], shift = false) => {
    await bringSurfaceIntoView();
    const now = (await surface.boundingBox())!;
    const dx = now.x - cur.x;
    const dy = now.y - cur.y;
    from = [from[0] + dx, from[1] + dy];
    to = [to[0] + dx, to[1] + dy];
    if (shift) await page.keyboard.down('Shift');
    await page.mouse.move(...from);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++)
      await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8);
    await page.mouse.up();
    if (shift) await page.keyboard.up('Shift');
  };
  const tools = page.getByRole('group', { name: 'Tools' });

  await tools.getByRole('button', { name: 'Pen', exact: true }).click();
  await drag(at(0.2, 0.12), at(0.5, 0.18));
  await tools.getByRole('button', { name: 'Sketch box' }).click();
  await drag(at(0.55, 0.22), at(0.8, 0.32));
  await tools.getByRole('button', { name: 'Arrow' }).click();
  await drag(at(0.1, 0.38), at(0.4, 0.385), true);
  await expect(surface).toHaveAttribute('data-doodles', '3');

  // select and move the box by dragging its corner, then nudge it with the keyboard
  await tools.getByRole('button', { name: 'Select and move' }).click();
  await bringSurfaceIntoView();
  cur = (await surface.boundingBox())!;
  await page.mouse.click(...at(0.55, 0.22));
  await expect(surface).not.toHaveAttribute('data-selected', '');
  await drag(at(0.55, 0.22), at(0.6, 0.25));
  await surface.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(surface).toHaveAttribute('data-selected', '');
  await expect.poll(async () => (await savedDoc()).overlay['0']?.length ?? 0, { timeout: 15_000 }).toBe(3);

  // the saved doodles, drawn by the export's SVG code, match the Konva canvas pixel for pixel (anti-aliasing aside)
  await expect
    .poll(
      async () => {
        const doc = await savedDoc();
        const fm = LIBRARY_META.fm[doc.format]!;
        const fr = fm.frames[0] as { W?: number; H?: number } | undefined;
        const svg = overlaySvg(doc.overlay['0'] ?? [], fr?.W ?? fm.W, fr?.H ?? fm.H);
        const rect = doc.overlay['0']!.find((n) => n.kind === 'rect') as { x: number } | undefined;
        const r = await page.evaluate(async (s) => {
          const c = document.querySelector<HTMLCanvasElement>('[data-testid=doodle-surface] canvas')!;
          const { width: w, height: h } = c;
          const a = c.getContext('2d')!.getImageData(0, 0, w, h).data;
          const img = new Image();
          img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
          await img.decode();
          const o = document.createElement('canvas');
          o.width = w;
          o.height = h;
          const ctx = o.getContext('2d')!;
          ctx.drawImage(img, 0, 0, w, h);
          const b = ctx.getImageData(0, 0, w, h).data;
          let painted = 0;
          let diff = 0;
          for (let i = 3; i < a.length; i += 4) {
            const pa = a[i]! > 60;
            const pb = b[i]! > 60;
            if (pa || pb) {
              painted++;
              if (pa !== pb) diff++;
            }
          }
          return { painted, diff };
        }, svg);
        parity = `${r.diff} of ${r.painted} painted pixels differ`;
        return { moved: (rect?.x ?? 0) > 0, ok: r.painted > 500 && r.diff / r.painted < 0.03, ...r };
      },
      { timeout: 15_000 },
    )
    .toMatchObject({ moved: true, ok: true });

  test.info().annotations.push({ type: 'doodle-parity', description: parity });
  console.log(`doodle parity: ${parity}`);

  // eraser removes the pen stroke; a note is placed with the typed text
  await tools.getByRole('button', { name: 'Eraser' }).click();
  await bringSurfaceIntoView();
  cur = (await surface.boundingBox())!;
  await page.mouse.click(...at(0.2, 0.12));
  await expect(surface).toHaveAttribute('data-doodles', '2');
  await tools.getByRole('button', { name: 'Note' }).click();
  await page.locator('#dd-note').fill('Free setup this week');
  await bringSurfaceIntoView();
  cur = (await surface.boundingBox())!;
  await page.mouse.click(...at(0.15, 0.05));
  await expect(surface).toHaveAttribute('data-doodles', '3');
  await expect(page.getByText('“Free setup this week”')).toBeVisible();
  await noA11yIssues('doodle tools konva');
});

test('all 28 Creative Studio, Media Library, Brand Kits and Video Studio screens open with no accessibility issues', async () => {
  test.setTimeout(240_000);
  const mods = MODULES.filter((m) => ['studio', 'media', 'brand', 'video'].includes(m.id));
  expect(mods.reduce((n, m) => n + m.tabs.length, 0)).toBe(28);
  for (const m of mods)
    for (const t of m.tabs) {
      await page.goto(`/en/${m.id}/${t.slug}`);
      await expect(page.locator('h1')).toHaveText(t.label);
      await expect(page.getByTestId('placeholder')).toHaveCount(0);
      await noA11yIssues(`${m.id} ${t.slug}`);
    }
});

test('French: the Studio screens are translated', async () => {
  await page.goto('/fr/studio/start-wizard');
  await expect(page.getByText('Que voulez-vous faire ?').first()).toBeVisible();
  await page.goto('/fr/media/all-assets');
  await expect(page.locator('h1')).toHaveText('Tous les fichiers');
  await expect(page.getByRole('link', { name: 'Tous les fichiers' })).toBeVisible();
});

test('no console errors or failed page loads across the Studio run', () => {
  expect(problems).toEqual([]);
});

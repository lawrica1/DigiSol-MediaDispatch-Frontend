import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  applyDocument,
  blocked,
  dataChecks,
  dataFields,
  DesignDocument,
  downloadPanel,
  estimate,
  exportPageHtml,
  fileName,
  filterMasters,
  imageGroup,
  lexiconHits,
  library,
  newDocument,
  overlaySvg,
  overlayDrawables,
  moveNode,
  resizeNode,
  renderChecks,
  scaledSize,
  shapeParts,
  strokePath,
  summary,
  templateCues,
  thumbFormat,
  toSrt,
  toVtt,
  validateAgainst,
  variantFor,
  videoArgs,
  visibleTo,
  wrapNote,
  type CheckContext,
  type PhotoFacts,
} from './index.js';

const { masters, meta, byId } = library();
const sha = (f: string) =>
  createHash('sha256')
    .update(readFileSync(new URL(`../${f}`, import.meta.url)))
    .digest('hex');

describe('released library data', () => {
  it('holds the 220 released masters and 40 formats of library v1.0', () => {
    expect(masters).toHaveLength(220);
    expect(Object.keys(meta.fm)).toHaveLength(40);
    expect(meta.kits).toHaveLength(8);
    expect(masters.every((m) => m.version === '1.0.0' && m.status.startsWith('approved'))).toBe(true);
    for (const m of masters) for (const f of m.formats) expect(meta.fm[f], `${m.id} ${f}`).toBeTruthy();
  });

  it('renderer and logo are byte for byte the approved files (provenance checksums)', () => {
    const p = JSON.parse(readFileSync(new URL('../data/provenance.json', import.meta.url), 'utf8')) as {
      sha256: Record<string, string>;
    };
    for (const [f, s] of Object.entries(p.sha256)) expect(sha(`assets/${f}`)).toBe(s);
    const gen = readFileSync(new URL('./browser/generated/r4.ts', import.meta.url), 'utf8');
    expect(gen).toContain(p.sha256['r4.js']);
    expect(gen).toContain(readFileSync(new URL('../assets/r4.js', import.meta.url), 'utf8'));
  });

  it('keeps the CVO language decisions: 50 masters without Pidgin, Pidgin only where approved', () => {
    expect(masters.filter((m) => m.pcm_dropped)).toHaveLength(50);
    expect(masters.filter((m) => m.langs.includes('pcm')).every((m) => m.content.pcm)).toBe(true);
    expect(masters.filter((m) => m.unit === 'stayloria').some((m) => m.langs.includes('pcm'))).toBe(false);
  });

  it('shows DigiSol masters to internal workspaces and Ad Studio masters to client workspaces', () => {
    const internal = masters.filter((m) => visibleTo(m, 'internal'));
    const client = masters.filter((m) => visibleTo(m, 'client'));
    expect(internal).toHaveLength(190);
    expect(client).toHaveLength(30);
    expect(client.every((m) => m.kit && m.id.startsWith('TPL-ADS'))).toBe(true);
  });

  it('filters by unit, activity, family, language, offer and text', () => {
    expect(
      filterMasters(masters, meta, 'internal', { unit: 'renewable', act: 'A11' }).map((m) => m.id),
    ).toContain('TPL-REN-A11-001');
    expect(filterMasters(masters, meta, 'internal', { family: 'print' }).length).toBeGreaterThan(0);
    expect(
      filterMasters(masters, meta, 'internal', { lang: 'pcm' }).every((m) => m.langs.includes('pcm')),
    ).toBe(true);
    const offer = byId.get('TPL-TEC-A9-001')!.oname;
    expect(filterMasters(masters, meta, 'internal', { offer }).every((m) => m.oname === offer)).toBe(true);
    expect(filterMasters(masters, meta, 'internal', { q: 'power care' }).length).toBeGreaterThan(0);
    expect(filterMasters(masters, meta, 'client', { q: 'TPL-REN' })).toHaveLength(0);
    expect(
      filterMasters(masters, meta, 'internal', { funnel: 'awareness' }).every(
        (m) => m.funnel === 'awareness',
      ),
    ).toBe(true);
    const s = summary(byId.get('TPL-REN-A11-001')!, meta);
    expect(s.thumbFormat).toBe(thumbFormat(byId.get('TPL-REN-A11-001')!, meta));
  });
});

describe('design documents', () => {
  const m = byId.get('TPL-TEC-A9-001')!;

  it('starts a valid document and applies A/B headlines and edits', () => {
    const doc = newDocument(m, meta, { lang: 'fr', ab: 'B' });
    expect(DesignDocument.parse(doc)).toEqual(doc);
    expect(validateAgainst(doc, m)).toEqual([]);
    const r = applyDocument(m, doc);
    expect(r.content.fr!.headline).toBe(m.content.fr!.variants!.find((v) => v.key === 'B')!.headline);
    const edited = applyDocument(m, { ...doc, fields: { cta: 'Réservez', steps: ['Un', 'Deux'] } });
    expect(edited.content.fr!.cta).toBe('Réservez');
    expect(edited.content.fr!.steps).toEqual(['Un', 'Deux']);
    expect(m.content.fr!.cta).not.toBe('Réservez');
  });

  it('refuses locked parts, unknown formats, unapproved languages and over-long slots', () => {
    const doc = newDocument(m, meta);
    const bad = validateAgainst(
      {
        ...doc,
        format: 'nope',
        lang: m.langs.includes('pcm') ? doc.lang : 'pcm',
        ab: 'Z',
        variant: 'kit-dark',
        fields: { meta: 'WhatsApp 000', oname: 'x', headline: 'x'.repeat(200), steps: 'not a list' },
        photos: { other: '0190e1c8-6f3a-7000-8000-000000000001' },
      },
      m,
    ).map((p) => p.field);
    expect(bad).toEqual(
      expect.arrayContaining([
        'format',
        'ab',
        'variant',
        'fields.meta',
        'fields.oname',
        'fields.headline',
        'fields.steps',
        'photos.other',
      ]),
    );
    expect(variantFor({ kit: true }, 'navy')).toBe('kit-dark');
    expect(variantFor({ kit: false }, 'kit-light')).toBe('light');
  });

  it('schema refuses colours outside the brand palette and oversized overlays', () => {
    const doc = newDocument(m, meta);
    expect(
      DesignDocument.safeParse({
        ...doc,
        overlay: {
          '0': [{ id: 'a', kind: 'note', x: 1, y: 1, w: 100, text: 'hi', color: 'pink', size: 20 }],
        },
      }).success,
    ).toBe(false);
    expect(DesignDocument.safeParse({ ...doc, template: '../etc' }).success).toBe(false);
  });
});

describe('Brand Check (data level)', () => {
  const m = byId.get('TPL-TEC-A9-001')!;
  const photo = (o: Partial<PhotoFacts> = {}): PhotoFacts => ({
    id: '0190e1c8-6f3a-7000-8000-000000000001',
    isPlaceholder: false,
    aiGenerated: false,
    scanStatus: 'clean',
    consent: true,
    rightsExpireAt: null,
    deleted: false,
    ...o,
  });
  const ctx = (p?: PhotoFacts, extra: Partial<CheckContext> = {}): CheckContext => ({
    photos: new Map(p ? [[p.id, p]] : []),
    bannedWords: [],
    now: new Date('2026-12-09T00:00:00Z'),
    ...extra,
  });
  const status = (checks: ReturnType<typeof dataChecks>, rule: string) =>
    checks.find((c) => c.rule === rule)?.status;

  it('blocks the untouched master: placeholder photo, data fields, consent', () => {
    const doc = newDocument(m, meta);
    const c = dataChecks(applyDocument(m, doc), doc, ctx());
    expect(status(c, 'placeholder_block')).toBe('blocking');
    expect(status(c, 'verify_block')).toBe('blocking');
    expect(status(c, 'consent')).toBe('blocking');
    expect(blocked(c)).toBe(true);
  });

  it('passes once fields are filled and a scanned real photo with consent is placed', () => {
    const p = photo();
    const fields = Object.fromEntries(
      Object.entries(m.content.en)
        .filter(([, v]) => typeof v === 'string' && /\[/.test(v as string))
        .map(([k, v]) => [k, (v as string).replace(/\[[^\]]+\]/g, '30%')]),
    );
    const doc = {
      ...newDocument(m, meta),
      fields: { ...fields, steps: m.content.en.steps! },
      photos: { photo_main: p.id },
    };
    const c = dataChecks(applyDocument(m, doc), doc, ctx(p));
    expect(c.filter((x) => x.blocks)).toEqual([]);
  });

  it('catches avoid-list words, banned words, emoji, spelling, expired rights, unscanned and AI media', () => {
    expect(lexiconHits(['A cutting-edge offer', 'Digisol rocks 😀'], ['promo'])).toEqual(
      expect.arrayContaining(['cutting-edge', 'DigiSol spelling', 'emoji']),
    );
    expect(lexiconHits(['Big PROMO'], ['promo'])).toEqual(['promo']);
    expect(dataFields(['Until [date] for [n]', '[n] left'])).toEqual(['[date]', '[n]']);
    const doc = { ...newDocument(m, meta), photos: { photo_main: photo().id } };
    const r = applyDocument(m, doc);
    expect(status(dataChecks(r, doc, ctx(photo({ rightsExpireAt: new Date('2026-01-01') }))), 'rights')).toBe(
      'blocking',
    );
    expect(
      dataChecks(r, doc, ctx(photo({ scanStatus: 'pending' }))).some((x) => x.rule === 'virus_scan'),
    ).toBe(true);
    expect(status(dataChecks(r, doc, ctx(photo({ aiGenerated: true }))), 'ai_label')).toBe('pass');
    expect(status(dataChecks(r, doc, ctx(photo({ consent: null }))), 'consent')).toBe('blocking');
    expect(status(dataChecks(r, doc, ctx(photo({ isPlaceholder: true }))), 'placeholder_block')).toBe(
      'blocking',
    );
    const noted = {
      ...doc,
      overlay: {
        '0': [
          {
            id: 'n',
            kind: 'note' as const,
            x: 0,
            y: 0,
            w: 200,
            text: 'world class',
            color: 'navy' as const,
            size: 20,
          },
        ],
      },
    };
    expect(status(dataChecks(r, noted, ctx(photo())), 'lexicon')).toBe('fail');
  });

  it('requires the client logo for Ad Studio designs', () => {
    const k = byId.get(masters.find((x) => x.kit)!.id)!;
    const doc = newDocument(k, meta);
    expect(status(dataChecks(applyDocument(k, doc), doc, ctx()), 'logo_source')).toBe('blocking');
    expect(
      status(dataChecks(applyDocument(k, doc), doc, ctx(undefined, { clientLogo: true })), 'logo_source'),
    ).toBe('pass');
    const t = masters.find((x) => !x.slots.some((s) => s.type === 'photo'));
    if (t) {
      const d = newDocument(t, meta);
      expect(status(dataChecks(applyDocument(t, d), d, ctx()), 'placeholder_block')).toBe('not applicable');
    }
  });

  it('turns the in-page audit into render checks', () => {
    const ok = {
      texts: 10,
      contrast_fail: 0,
      size_fail: 0,
      arc_fail: 0,
      safe_fail: 0,
      overflow_fail: 0,
      min_ratio: 5.1,
      issues: [],
    };
    expect(blocked(renderChecks([ok]))).toBe(false);
    const bad = renderChecks([
      {
        ...ok,
        safe_fail: 1,
        contrast_fail: 1,
        size_fail: 1,
        arc_fail: 1,
        overflow_fail: 1,
        issues: ['outside safe zone: Hi'],
      },
    ]);
    expect(bad.every((c) => c.status === 'fail')).toBe(true);
    expect(bad[0]!.detail.en).toContain('outside safe zone');
  });
});

describe('low-bandwidth export', () => {
  it('estimates sizes per preset with WhatsApp caps', () => {
    expect(estimate('feed-4x5', meta.fm['feed-4x5']!, 'lite')).toEqual({
      kind: 'image',
      ext: 'webp',
      maxKb: 250,
    });
    expect(estimate('feed-4x5', meta.fm['feed-4x5']!, 'standard').maxKb).toBeNull();
    const wa = estimate('wa-status', meta.fm['wa-status']!, 'standard');
    expect(wa.ext).toBe('jpg');
    expect(wa.maxKb).toBeLessThanOrEqual(5 * 1024);
    const vid = Object.keys(meta.fm).find((k) => meta.fm[k]!.video)!;
    const v = estimate(vid, meta.fm[vid]!, 'ultra', 2);
    expect(v.kind).toBe('video');
    expect(v.maxKb).toBeLessThanOrEqual(2048);
    const print = Object.keys(meta.fm).find((k) => meta.fm[k]!.fam === 'print')!;
    expect(estimate(print, meta.fm[print]!, 'ultra')).toMatchObject({ kind: 'pdf', maxKb: 800 });
    expect(imageGroup('x', { ...meta.fm['feed-4x5']!, fam: 'display', W: 728, H: 90 })).toBe('banner');
  });

  it('names files and reports download time and data cost', () => {
    expect(
      fileName({
        campaign: 'Power Care!',
        templateId: 'TPL-REN-A11-001',
        act: 'A11',
        format: 'wa-status',
        lang: 'fr',
        preset: 'lite',
        ext: 'jpg',
      }),
    ).toBe('power-care_ren_a11_wa-status_fr_lite.jpg');
    const d = downloadPanel(1024);
    expect(d.sizeMb).toBe(1);
    expect(d.seconds['3']).toBeCloseTo(2.8, 1);
    expect(d.costXaf).toBeCloseTo(0.47, 2);
  });

  it('builds FFmpeg argument arrays for capped CRF and two-pass target size', () => {
    expect(scaledSize(1080, 1920, 480)).toEqual([480, 854]);
    expect(scaledSize(640, 360, 720)).toEqual([640, 360]);
    const crf = videoArgs({
      src: 'in.mp4',
      out: 'o.mp4',
      preset: 'ultra',
      width: 1080,
      height: 1920,
      durationS: 30,
      hasAudio: true,
    });
    expect(crf.args).toEqual(
      expect.arrayContaining([
        '-profile:v',
        'main',
        '-bf',
        '0',
        '-crf',
        '27',
        '-maxrate',
        '450k',
        '-ac',
        '1',
      ]),
    );
    expect(crf.pass1).toBeUndefined();
    const two = videoArgs({
      src: 'in.mp4',
      out: 'o.mp4',
      preset: 'lite',
      width: 1920,
      height: 1080,
      durationS: 30,
      targetMb: 0.5,
      hasAudio: false,
    });
    expect(two.pass1).toContain('/dev/null');
    expect(two.args).toContain('-an');
    expect(two.warning).toMatch(/floor/);
    expect(two.args.join(' ')).not.toMatch(/[;&|`$]/);
  });
});

describe('captions and overlay', () => {
  it('writes SRT and WebVTT cues of at most two 32-character lines', () => {
    const m = byId.get('TPL-GRP-A1-001')!;
    const cues = templateCues(m.content.en, 30);
    expect(cues.length).toBeGreaterThan(3);
    for (const c of cues) for (const line of c.text.split('\n')) expect(line.length).toBeLessThanOrEqual(32);
    expect(toSrt(cues)).toMatch(/^1\n00:00:00,300 --> /);
    expect(toVtt(cues)).toMatch(/^WEBVTT\n\n00:00:00\.300 --> /);
    expect(toSrt([])).toBe('');
  });

  it('draws strokes, rough and clean shapes, arrows and escaped notes as SVG', () => {
    expect(
      strokePath(
        [
          [0, 0, 0.5],
          [10, 10, 0.5],
          [30, 5, 0.5],
        ],
        8,
      ),
    ).toMatch(/^M .* Z$/);
    expect(strokePath([], 8)).toBe('');
    const arrow = shapeParts({
      id: 'a',
      kind: 'arrow',
      x: 0,
      y: 0,
      w: 100,
      h: 0,
      color: 'navy',
      size: 4,
      rough: false,
      seed: 7,
    });
    expect(arrow.length).toBeGreaterThanOrEqual(3);
    const svg = overlaySvg(
      [
        {
          id: 's',
          kind: 'stroke',
          points: [
            [0, 0, 0.5],
            [5, 5, 0.5],
          ],
          color: 'blue',
          size: 6,
        },
        { id: 'r', kind: 'rect', x: 1, y: 1, w: 50, h: 20, color: 'green', size: 3, rough: true, seed: 3 },
        {
          id: 'e',
          kind: 'ellipse',
          x: 1,
          y: 1,
          w: 50,
          h: 20,
          color: 'amber',
          size: 3,
          rough: false,
          seed: 3,
        },
        { id: 'l', kind: 'line', x: 1, y: 1, w: 50, h: 20, color: 'ink', size: 3, rough: true, seed: 3 },
        { id: 'n', kind: 'note', x: 10, y: 10, w: 120, text: 'Look <here> & "now"', color: 'navy', size: 20 },
      ],
      400,
      300,
    );
    expect(svg).toContain('viewBox="0 0 400 300"');
    expect(svg).toContain('&lt;here&gt; &amp;');
    expect(svg).toContain('&quot;now&quot;');
    expect(svg).not.toContain('<here>');
    expect(svg).toContain('#276b43');
    expect(wrapNote('one two three four five six', 60, 20)).toHaveLength(6);
  });

  it('export page is self-contained: no external URLs, renderer and audit inline', () => {
    const html = exportPageHtml();
    expect(html).toContain('window.CS4 =');
    expect(html).toContain('window.CS4Audit = auditOne');
    expect(html).not.toMatch(/(src|href)=["']https?:/);
    expect(exportPageHtml()).toBe(html);
  });
});

describe('doodle geometry shared by the Konva editor and the SVG export', () => {
  const nodes = [
    {
      id: 's',
      kind: 'stroke' as const,
      points: [
        [10, 10, 0.5],
        [40, 30, 0.5],
        [80, 20, 0.5],
      ] as [number, number, number][],
      color: 'navy' as const,
      size: 8,
    },
    {
      id: 'a',
      kind: 'arrow' as const,
      x: 5,
      y: 5,
      w: 90,
      h: 0,
      color: 'green' as const,
      size: 4,
      rough: true,
      seed: 9,
    },
    {
      id: 'n',
      kind: 'note' as const,
      x: 20,
      y: 40,
      w: 120,
      text: 'Launch day & <offer>',
      color: 'navy' as const,
      size: 20,
    },
  ];

  it('describes every node once as paths or text, deterministically', () => {
    const a = overlayDrawables(nodes);
    expect(overlayDrawables(nodes)).toEqual(a);
    expect(new Set(a.map((g) => g.id))).toEqual(new Set(['s', 'a', 'n']));
    const text = a.find((g) => g.type === 'text');
    expect(text).toMatchObject({ x: 20, size: 20 });
    if (text?.type === 'text') expect(text.lines[0]!.y).toBe(60);
    expect(a.filter((g) => g.id === 'a').length).toBeGreaterThanOrEqual(3);
  });

  it('writes exactly the drawable values into the SVG', () => {
    const svg = overlaySvg(nodes, 200, 100);
    for (const g of overlayDrawables(nodes)) {
      if (g.type === 'path') expect(svg).toContain(`d="${g.d}"`);
      else
        for (const l of g.lines)
          expect(svg).toContain(l.text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;'));
    }
  });

  it('moves strokes point by point and shapes by origin', () => {
    const s = moveNode(nodes[0]!, 5, -2.25);
    expect(s.points[0]).toEqual([15, 7.8, 0.5]);
    expect(moveNode(nodes[1]!, -5, 10)).toMatchObject({ x: 0, y: 15, w: 90 });
  });

  it('resizes shapes, widens notes without changing font size, and leaves strokes alone', () => {
    expect(resizeNode(nodes[1]!, 1, 2, 2, 1)).toMatchObject({ x: 1, y: 2, w: 180, h: 0 });
    expect(resizeNode(nodes[2]!, 0, 0, 0.5, 3)).toMatchObject({ w: 60, size: 20 });
    expect(resizeNode(nodes[2]!, 0, 0, 0.01, 1).w).toBe(20);
    expect(resizeNode(nodes[0]!, 9, 9, 2, 2)).toBe(nodes[0]);
  });
});

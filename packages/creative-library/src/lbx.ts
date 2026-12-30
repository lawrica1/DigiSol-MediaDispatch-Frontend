import type { Format, Preset } from './types.js';

/**
 * Low-Bandwidth Export presets: the Phase 0 revised targets approved by the CVO (8 Dec 2026) and the Phase 5 engine
 * (lbx.py). Ultra-lite uses Main profile, no B-frames, preset "slower", CRF 27. Heavy-motion quality misses warn,
 * never block (CVO Option A, 8 Dec 2026).
 */
export const VIDEO = {
  standard: {
    short: 1080,
    profile: 'high',
    bf: 2,
    crf: 21,
    maxrate: 4000,
    abr: 128,
    ach: 2,
    level: '4.1',
    floor: 0.98,
    minKbps: 1500,
    x264: 'slow',
  },
  lite: {
    short: 720,
    profile: 'main',
    bf: 0,
    crf: 26,
    maxrate: 1000,
    abr: 96,
    ach: 2,
    level: '3.1',
    floor: 0.95,
    minKbps: 600,
    x264: 'slow',
  },
  ultra: {
    short: 480,
    profile: 'main',
    bf: 0,
    crf: 27,
    maxrate: 450,
    abr: 48,
    ach: 1,
    level: '3.0',
    floor: 0.93,
    minKbps: 250,
    x264: 'slower',
  },
} as const satisfies Record<Preset, unknown>;

/** Image budgets in KB per format group (null = full quality). */
export const IMAGE_BUDGET_KB: Record<
  Preset,
  Record<'feed' | 'story' | 'display' | 'banner', number | null>
> = {
  standard: { feed: null, story: null, display: 150, banner: 150 },
  lite: { feed: 250, story: 300, display: 80, banner: 50 },
  ultra: { feed: 120, story: 150, display: 40, banner: 30 },
};
export const IMAGE_FLOOR: Record<Preset, number> = { standard: 0.95, lite: 0.92, ultra: 0.88 };
export const PDF: Record<Preset, { dpi: number; quality: number; budgetKb: number | null }> = {
  standard: { dpi: 300, quality: 95, budgetKb: null },
  lite: { dpi: 150, quality: 80, budgetKb: 2048 },
  ultra: { dpi: 110, quality: 70, budgetKb: 800 },
};
export const WHATSAPP = { videoMb: 16, imageMb: 5 };
export const XAF_PER_GB = 480;
export const LINKS_MBPS = [1, 3, 10] as const;

export type OutputKind = 'image' | 'video' | 'pdf';

export function outputKind(f: Format): OutputKind {
  if (f.video) return 'video';
  if (f.fam === 'print' || f.fam === 'document') return 'pdf';
  return 'image';
}

export function imageGroup(id: string, f: Format): 'feed' | 'story' | 'display' | 'banner' {
  if (f.fam === 'display') return f.H <= 100 || f.W / f.H >= 4 ? 'banner' : 'display';
  return f.H > f.W * 1.4 || id.startsWith('wa-') ? 'story' : 'feed';
}

/** File type per format: WhatsApp and display ads get JPEG (WhatsApp takes JPEG/PNG only); feeds WebP; print PDF. */
export function extension(id: string, f: Format): 'mp4' | 'pdf' | 'jpg' | 'webp' | 'png' {
  const k = outputKind(f);
  if (k === 'video') return 'mp4';
  if (k === 'pdf') return 'pdf';
  if (id.startsWith('wa-') || f.fam === 'display' || f.fam === 'email') return 'jpg';
  return 'webp';
}

export interface Estimate {
  kind: OutputKind;
  ext: string;
  /** upper bound in KB, null = full quality (no cap) */
  maxKb: number | null;
}

export function estimate(id: string, f: Format, preset: Preset, targetMb?: number | null): Estimate {
  const kind = outputKind(f);
  const ext = extension(id, f);
  if (kind === 'video') {
    const P = VIDEO[preset];
    let kb = ((P.maxrate + P.abr) * (f.video?.seconds ?? 30)) / 8;
    if (targetMb) kb = Math.min(kb, targetMb * 1024);
    if (id.startsWith('wa-')) kb = Math.min(kb, WHATSAPP.videoMb * 1024);
    return { kind, ext, maxKb: Math.round(kb) };
  }
  if (kind === 'pdf') return { kind, ext, maxKb: PDF[preset].budgetKb };
  let kb = IMAGE_BUDGET_KB[preset][imageGroup(id, f)];
  if (id.startsWith('wa-')) kb = Math.min(kb ?? WHATSAPP.imageMb * 1024, WHATSAPP.imageMb * 1024);
  return { kind, ext, maxKb: kb };
}

export function downloadPanel(kb: number) {
  const bytes = kb * 1024;
  return {
    sizeMb: Math.round((bytes / 1048576) * 100) / 100,
    costXaf: Math.round((bytes / 1073741824) * XAF_PER_GB * 100) / 100,
    seconds: Object.fromEntries(
      LINKS_MBPS.map((m) => [`${m}`, Math.round(((bytes * 8) / (m * 1e6)) * 10) / 10]),
    ),
  };
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'x';

/** Storage file name: <campaign>_<unit>_<activity>_<format>_<lang>_<preset>.<ext> (Phase 5 naming). */
export function fileName(p: {
  campaign: string;
  templateId: string;
  act: string;
  format: string;
  lang: string;
  preset: Preset;
  ext: string;
}): string {
  const unit = p.templateId.split('-')[1] ?? 'x';
  return `${[p.campaign, unit, p.act, p.format, p.lang, p.preset].map(slug).join('_')}.${p.ext}`;
}

/** Even output size scaled so the short side is at most `short`. */
export function scaledSize(w: number, h: number, short: number): [number, number] {
  const k = short / Math.min(w, h);
  if (k >= 1) return [w - (w % 2), h - (h % 2)];
  return [Math.round((w * k) / 2) * 2, Math.round((h * k) / 2) * 2];
}

export interface VideoEncodePlan {
  args: string[];
  /** two-pass target mode needs a first pass with these args (output to null) */
  pass1?: string[];
  width: number;
  height: number;
  mode: string;
  warning: string | null;
}

/**
 * FFmpeg arguments (argument array, never a shell string) for one preset. Capped CRF by default; two-pass target
 * size when `targetMb` is given. `src` is probed beforehand for size and duration.
 */
export function videoArgs(p: {
  src: string;
  out: string;
  preset: Preset;
  width: number;
  height: number;
  durationS: number;
  targetMb?: number | null;
  passlog?: string;
  hasAudio: boolean;
}): VideoEncodePlan {
  const P = VIDEO[p.preset];
  const [W, H] = scaledSize(p.width, p.height, P.short);
  const common = [
    '-vf',
    `scale=${W}:${H}:flags=lanczos,format=yuv420p`,
    '-c:v',
    'libx264',
    '-preset',
    P.x264,
    '-profile:v',
    P.profile,
    '-level:v',
    P.level,
    '-bf',
    String(P.bf),
    '-g',
    '60',
    '-keyint_min',
    '60',
    '-sc_threshold',
    '0',
    '-map_metadata',
    '-1',
  ];
  const audio = p.hasAudio
    ? ['-c:a', 'aac', '-b:a', `${P.abr}k`, '-ac', String(P.ach), '-ar', '48000']
    : ['-an'];
  const head = ['-v', 'error', '-y', '-i', p.src];
  if (p.targetMb) {
    const raw = Math.floor(
      ((p.targetMb * 1048576 * 8) / p.durationS / 1000 - (p.hasAudio ? P.abr : 0)) * 0.97,
    );
    const warning =
      raw < P.minKbps
        ? `Target needs ${raw} kbps, below the ${P.minKbps} kbps floor for ${P.short}p: text may soften. Choose a lighter preset or a larger target.`
        : null;
    const vk = Math.max(80, Math.min(raw, P.maxrate * 4));
    const rate = ['-b:v', `${vk}k`, '-maxrate', `${Math.floor(vk * 1.5)}k`, '-bufsize', `${vk * 2}k`];
    const log = p.passlog ?? `${p.out}.2pass`;
    return {
      pass1: [
        ...head,
        ...common,
        ...rate,
        '-pass',
        '1',
        '-passlogfile',
        log,
        '-an',
        // FFmpeg's null muxer: pass 1 only writes the stats log, on every OS (no /dev/null on Windows)
        '-f',
        'null',
        '-',
      ],
      args: [
        ...head,
        ...common,
        ...rate,
        '-pass',
        '2',
        '-passlogfile',
        log,
        ...audio,
        '-movflags',
        '+faststart',
        p.out,
      ],
      width: W,
      height: H,
      mode: `two-pass target ${p.targetMb} MB (${vk} kbps video)`,
      warning,
    };
  }
  return {
    args: [
      ...head,
      ...common,
      '-crf',
      String(P.crf),
      '-maxrate',
      `${P.maxrate}k`,
      '-bufsize',
      `${P.maxrate * 2}k`,
      ...audio,
      '-movflags',
      '+faststart',
      p.out,
    ],
    width: W,
    height: H,
    mode: `capped CRF ${P.crf}, max ${P.maxrate} kbps`,
    warning: null,
  };
}

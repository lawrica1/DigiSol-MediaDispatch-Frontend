import type { Content } from './types.js';

export interface Cue {
  start: number;
  end: number;
  text: string;
}

/** Splits text into caption lines of at most 32 characters, two lines per cue (Phase 4 caption rule). */
export function cueTexts(lines: string[]): string[] {
  const cues: string[] = [];
  for (const s of lines) {
    const chunks: string[] = [];
    let cur = '';
    for (const w of s.split(/\s+/).filter(Boolean)) {
      if (`${cur} ${w}`.trim().length > 32 && cur) {
        chunks.push(cur);
        cur = w;
      } else cur = `${cur} ${w}`.trim();
    }
    if (cur) chunks.push(cur);
    for (let i = 0; i < chunks.length; i += 2) cues.push(chunks.slice(i, i + 2).join('\n'));
  }
  return cues;
}

/** Caption cues for a template video: hook, headline, plan steps, success line and CTA, spread over `seconds`. */
export function templateCues(c: Content, seconds: number): Cue[] {
  const lines = [
    (c.pq_line as string | undefined) ?? c.headline,
    c.headline,
    ...(c.steps ?? []),
    (c.win_line as string | undefined) ?? '',
    c.cta ?? '',
  ].filter((x): x is string => !!x);
  return spread(cueTexts(lines), seconds);
}

export function spread(texts: string[], seconds: number, startAt = 0.3): Cue[] {
  if (!texts.length) return [];
  const d = Math.max(1.2, Math.min(6, (seconds - 0.5) / texts.length));
  const out: Cue[] = [];
  let t = startAt;
  for (const text of texts) {
    if (t + d > seconds) break;
    out.push({ start: t, end: t + d - 0.1, text });
    t += d;
  }
  return out;
}

function ts(x: number): string {
  const ms = Math.round(x * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`;
}

export function toSrt(cues: Cue[]): string {
  return (
    cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}`).join('\n\n') +
    (cues.length ? '\n' : '')
  );
}

/** WebVTT for the browser player (same cues). */
export function toVtt(cues: Cue[]): string {
  return `WEBVTT\n\n${cues.map((c) => `${ts(c.start).replace(',', '.')} --> ${ts(c.end).replace(',', '.')}\n${c.text}`).join('\n\n')}\n`;
}

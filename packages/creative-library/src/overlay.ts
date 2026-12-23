import { getStroke } from 'perfect-freehand';
import rough from 'roughjs';
import type { RoughGenerator } from 'roughjs/bin/generator.js';
import { PALETTE, type OverlayNode } from './document.js';

/**
 * The free layer (Doodle Tools) as SVG. The same geometry (`overlayDrawables`) feeds the editor (Konva) and the export
 * worker (SVG), so what a person draws is exactly what is exported. Freehand strokes use perfect-freehand; shapes can be
 * drawn "rough" (hand-drawn look) with Rough.js or clean.
 */

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function strokePath(points: [number, number, number][], size: number): string {
  const outline = getStroke(points, {
    size,
    thinning: 0.55,
    smoothing: 0.5,
    streamline: 0.45,
    simulatePressure: points.every((p) => p[2] === 0.5),
  });
  if (!outline.length) return '';
  const d = outline.reduce<string[]>((acc, [x0, y0], i, arr) => {
    const [x1, y1] = arr[(i + 1) % arr.length]!;
    acc.push(
      `${x0!.toFixed(2)},${y0!.toFixed(2)} ${((x0! + x1!) / 2).toFixed(2)},${((y0! + y1!) / 2).toFixed(2)}`,
    );
    return acc;
  }, []);
  return `M ${d[0]} Q ${d.slice(1).join(' ')} Z`;
}

export interface PathPart {
  d: string;
  stroke: string | null;
  fill: string | null;
  width: number;
}

// roughjs ships a bundled entry for Node and bundlers; its typings describe the unbundled files.
const gen = (rough as unknown as { generator(): RoughGenerator }).generator();

/** Shape outlines as SVG path parts (rough or clean). Arrows add a two-segment head at the end point. */
export function shapeParts(
  n: Extract<OverlayNode, { kind: 'rect' | 'ellipse' | 'line' | 'arrow' }>,
): PathPart[] {
  const colour = PALETTE[n.color];
  const opts = {
    seed: n.seed,
    stroke: colour,
    strokeWidth: n.size,
    roughness: n.rough ? 1.4 : 0,
    bowing: n.rough ? 1 : 0,
  };
  const x2 = n.x + n.w;
  const y2 = n.y + n.h;
  const drawables = [];
  if (n.kind === 'rect') drawables.push(gen.rectangle(n.x, n.y, n.w, n.h, opts));
  else if (n.kind === 'ellipse')
    drawables.push(gen.ellipse(n.x + n.w / 2, n.y + n.h / 2, Math.abs(n.w), Math.abs(n.h), opts));
  else {
    drawables.push(gen.line(n.x, n.y, x2, y2, opts));
    if (n.kind === 'arrow') {
      const a = Math.atan2(n.h, n.w);
      const L = Math.max(14, n.size * 4);
      for (const s of [-1, 1]) {
        const ang = a + Math.PI - s * (Math.PI / 7);
        drawables.push(gen.line(x2, y2, x2 + L * Math.cos(ang), y2 + L * Math.sin(ang), opts));
      }
    }
  }
  return drawables.flatMap((d) =>
    gen.toPaths(d).map((p: { d: string; stroke: string; strokeWidth: number; fill?: string }) => ({
      d: p.d,
      stroke: p.stroke === 'none' ? null : p.stroke,
      fill: p.fill && p.fill !== 'none' ? p.fill : null,
      width: p.strokeWidth,
    })),
  );
}

/** Wraps note text to a box width using an average glyph width (0.55 em, IBM Plex Sans). */
export function wrapNote(text: string, width: number, size: number): string[] {
  const max = Math.max(4, Math.floor(width / (size * 0.55)));
  const lines: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (`${cur} ${w}`.trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = `${cur} ${w}`.trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Font used for notes, in the editor (Konva) and in the export (SVG). */
export const NOTE_FONT = { family: 'IBM Plex Sans, sans-serif', weight: 600, lineHeight: 1.2 } as const;

/**
 * One drawable of the free layer, in frame pixels. This is the single geometry source: the editor draws these with
 * Konva (`Konva.Path` and a text shape with an alphabetic baseline) and the export writes the same values as SVG, so
 * the two cannot drift apart. A parity test renders both in Chromium and compares pixels.
 */
export type Drawable =
  | { type: 'path'; id: string; d: string; fill: string | null; stroke: string | null; width: number }
  | { type: 'text'; id: string; x: number; size: number; fill: string; lines: { text: string; y: number }[] };

export function overlayDrawables(nodes: OverlayNode[]): Drawable[] {
  return nodes.flatMap((n): Drawable[] => {
    if (n.kind === 'stroke') {
      const d = strokePath(n.points, n.size);
      return d ? [{ type: 'path', id: n.id, d, fill: PALETTE[n.color], stroke: null, width: 0 }] : [];
    }
    if (n.kind === 'note')
      return [
        {
          type: 'text',
          id: n.id,
          x: n.x,
          size: n.size,
          fill: PALETTE[n.color],
          lines: wrapNote(n.text, n.w, n.size).map((text, i) => ({
            text,
            y: n.y + n.size + i * n.size * NOTE_FONT.lineHeight,
          })),
        },
      ];
    return shapeParts(n).map((p) => ({
      type: 'path',
      id: n.id,
      d: p.d,
      fill: p.fill,
      stroke: p.stroke,
      width: p.width,
    }));
  });
}

/** Moves a node by (dx, dy) frame pixels (used when a doodle is dragged in the editor). */
export function moveNode<T extends OverlayNode>(n: T, dx: number, dy: number): T {
  const r = (v: number) => Math.round(v * 10) / 10;
  if (n.kind === 'stroke')
    return {
      ...n,
      points: n.points.map(([x, y, p]) => [r(x + dx), r(y + dy), p] as [number, number, number]),
    };
  return { ...n, x: r(n.x + dx), y: r(n.y + dy) };
}

/**
 * Resizes a shape or note from the editor's transform handles: scale (sx, sy) about its top-left corner, then move it
 * to (x, y). Notes keep their font size and only change their wrap width; strokes are not resized.
 */
export function resizeNode<T extends OverlayNode>(n: T, x: number, y: number, sx: number, sy: number): T {
  const r = (v: number) => Math.round(v * 10) / 10;
  if (n.kind === 'stroke') return n;
  if (n.kind === 'note') return { ...n, x: r(x), y: r(y), w: r(Math.min(20_000, Math.max(20, n.w * sx))) };
  return { ...n, x: r(x), y: r(y), w: r(n.w * sx), h: r(n.h * sy) };
}

export function overlaySvg(nodes: OverlayNode[], W: number, H: number): string {
  const body = overlayDrawables(nodes)
    .map((g) =>
      g.type === 'text'
        ? `<text x="${g.x}" y="${g.lines[0]?.y ?? 0}" font-family="${NOTE_FONT.family}" font-weight="${NOTE_FONT.weight}" font-size="${g.size}" fill="${g.fill}">${g.lines
            .map(
              (l, i) =>
                `<tspan x="${g.x}" dy="${i ? g.size * NOTE_FONT.lineHeight : 0}">${esc(l.text)}</tspan>`,
            )
            .join('')}</text>`
        : g.stroke
          ? `<path d="${g.d}" fill="${g.fill ?? 'none'}" stroke="${g.stroke}" stroke-width="${g.width}" stroke-linecap="round" stroke-linejoin="round"/>`
          : `<path d="${g.d}" fill="${g.fill ?? 'none'}"${g.width ? ` stroke="none" stroke-width="${g.width}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" class="md-overlay" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${body}</svg>`;
}

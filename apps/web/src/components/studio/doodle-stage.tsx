'use client';

import type Konva from 'konva';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Group, Layer, Path, Shape, Stage, Transformer } from 'react-konva';
import {
  NOTE_FONT,
  moveNode,
  overlayDrawables,
  resizeNode,
  type Drawable,
  type OverlayNode,
  type PaletteKey,
} from '@md/creative-library/shared';

export type DoodleTool =
  'select' | 'pen' | 'marker' | 'rect' | 'ellipse' | 'line' | 'arrow' | 'note' | 'eraser';

export interface DoodleStageProps {
  /** Frame size in design pixels. */
  W: number;
  H: number;
  /** Display width in CSS pixels. */
  width: number;
  nodes: OverlayNode[];
  tool: DoodleTool;
  color: PaletteKey;
  noteColor: PaletteKey;
  size: number;
  rough: boolean;
  noteText: string;
  noteWidth: number;
  canEdit: boolean;
  onChange: (next: OverlayNode[]) => void;
  label: string;
}

let seq = 0;
const nid = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`;
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Notes are drawn with the same font, size and alphabetic baseline the SVG export writes. */
function NoteShape({ g }: { g: Extract<Drawable, { type: 'text' }> }) {
  const font = `${NOTE_FONT.weight} ${g.size}px ${NOTE_FONT.family}`;
  return (
    <Shape
      sceneFunc={(ctx) => {
        ctx.setAttr('font', font);
        ctx.setAttr('fillStyle', g.fill);
        ctx.setAttr('textBaseline', 'alphabetic');
        for (const l of g.lines) ctx.fillText(l.text, g.x, l.y);
      }}
      hitFunc={(ctx, shape) => {
        ctx.setAttr('font', font);
        const w = Math.max(...g.lines.map((l) => ctx.measureText(l.text).width), g.size);
        const top = (g.lines[0]?.y ?? 0) - g.size;
        const h = g.lines.length * g.size * NOTE_FONT.lineHeight;
        ctx.beginPath();
        ctx.rect(g.x, top, w, h);
        ctx.closePath();
        ctx.fillStrokeShape(shape);
      }}
    />
  );
}

function Drawables({ list, hit }: { list: Drawable[]; hit: number }) {
  return (
    <>
      {list.map((g, i) =>
        g.type === 'text' ? (
          <NoteShape key={i} g={g} />
        ) : (
          <Path
            key={i}
            data={g.d}
            fill={g.fill ?? undefined}
            fillEnabled={!!g.fill}
            stroke={g.stroke ?? undefined}
            strokeEnabled={!!g.stroke}
            strokeWidth={g.width}
            lineCap="round"
            lineJoin="round"
            hitStrokeWidth={g.stroke ? Math.max(hit, g.width) : 0}
          />
        ),
      )}
    </>
  );
}

/**
 * Doodle Tools drawing surface on Konva. Every node is drawn from `overlayDrawables`, the same geometry the export
 * writes as SVG, so the editor and the exported file match. The select tool moves doodles and resizes shapes and
 * notes with handles; Delete removes the selected doodle.
 */
export default function DoodleStage(p: DoodleStageProps) {
  const scale = p.width / p.W;
  const height = Math.round(p.H * scale);
  const [draft, setDraft] = useState<OverlayNode | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [, setFontsReady] = useState(0);
  const groups = useRef(new Map<string, Konva.Group>());
  const tr = useRef<Konva.Transformer>(null);
  const layer = useRef<Konva.Layer>(null);

  // Canvas text needs the font loaded; redraw once fonts are ready so notes match the export.
  useEffect(() => {
    let live = true;
    void document.fonts?.ready.then(() => live && setFontsReady((n) => n + 1));
    return () => {
      live = false;
    };
  }, []);

  const sel = p.tool === 'select' && p.canEdit ? p.nodes.find((n) => n.id === selected) : undefined;
  useEffect(() => {
    const t = tr.current;
    if (!t) return;
    const g = sel && sel.kind !== 'stroke' ? groups.current.get(sel.id) : undefined;
    t.nodes(g ? [g] : []);
    t.getLayer()?.batchDraw();
  }, [sel, p.nodes]);

  const drawn = useMemo(() => p.nodes.map((n) => ({ n, list: overlayDrawables([n]) })), [p.nodes]);
  const draftList = useMemo(() => (draft ? overlayDrawables([draft]) : []), [draft]);

  const at = (e: Konva.KonvaEventObject<PointerEvent>): [number, number, number] => {
    const pos = e.target.getStage()!.getPointerPosition()!;
    const ev = e.evt;
    return [r1(pos.x / scale), r1(pos.y / scale), ev.pointerType === 'pen' ? ev.pressure : 0.5];
  };
  const drawing = p.canEdit && p.tool !== 'select' && p.tool !== 'eraser';

  const down = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (p.tool === 'select' && e.target === e.target.getStage()) setSelected(null);
    if (!drawing) return;
    const [x, y, pr] = at(e);
    if (p.tool === 'note') {
      if (!p.noteText.trim()) return;
      p.onChange([
        ...p.nodes,
        {
          id: nid(),
          kind: 'note',
          x,
          y,
          w: p.noteWidth,
          text: p.noteText.trim().slice(0, 160),
          color: p.noteColor,
          size: p.size,
        },
      ]);
      return;
    }
    if (p.tool === 'pen' || p.tool === 'marker')
      setDraft({ id: nid(), kind: 'stroke', points: [[x, y, pr]], color: p.color, size: p.size });
    else
      setDraft({
        id: nid(),
        kind: p.tool as 'rect' | 'ellipse' | 'line' | 'arrow',
        x,
        y,
        w: 0,
        h: 0,
        color: p.color,
        size: p.size,
        rough: p.rough,
        seed: 1 + Math.floor(Math.random() * 2 ** 30),
      });
  };
  const move = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (!draft) return;
    const [x, y, pr] = at(e);
    if (draft.kind === 'stroke') {
      if (draft.points.length < 2000) setDraft({ ...draft, points: [...draft.points, [x, y, pr]] });
    } else if (draft.kind !== 'note') {
      let w = r1(x - draft.x);
      let h = r1(y - draft.y);
      if (e.evt.shiftKey && (draft.kind === 'line' || draft.kind === 'arrow')) {
        if (Math.abs(w) > Math.abs(h)) h = 0;
        else w = 0;
      }
      setDraft({ ...draft, w, h });
    }
  };
  const up = () => {
    if (!draft) return;
    const keep =
      draft.kind === 'stroke'
        ? draft.points.length > 1
        : draft.kind !== 'note' && (Math.abs(draft.w) > 3 || Math.abs(draft.h) > 3);
    if (keep) {
      // Rectangles and ellipses are stored with a positive size; lines and arrows keep their direction.
      const n =
        draft.kind === 'rect' || draft.kind === 'ellipse'
          ? {
              ...draft,
              x: Math.min(draft.x, draft.x + draft.w),
              y: Math.min(draft.y, draft.y + draft.h),
              w: Math.abs(draft.w),
              h: Math.abs(draft.h),
            }
          : draft;
      p.onChange([...p.nodes, n]);
    }
    setDraft(null);
  };

  const replace = (id: string, f: (n: OverlayNode) => OverlayNode) =>
    p.onChange(p.nodes.map((n) => (n.id === id ? f(n) : n)));
  const remove = (id: string) => {
    p.onChange(p.nodes.filter((n) => n.id !== id));
    if (selected === id) setSelected(null);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!sel) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      remove(sel.id);
    } else if (e.key === 'Escape') setSelected(null);
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      replace(sel.id, (n) => moveNode(n, dx, dy));
    }
  };

  const cursor = !p.canEdit
    ? 'default'
    : p.tool === 'eraser'
      ? 'not-allowed'
      : p.tool === 'select'
        ? 'default'
        : 'crosshair';

  return (
    <div
      className="absolute inset-0 touch-none outline-none focus-visible:ring-2 focus-visible:ring-navy"
      role="application"
      aria-label={p.label}
      tabIndex={0}
      onKeyDown={onKey}
      data-testid="doodle-surface"
      data-doodles={p.nodes.length}
      data-selected={sel?.id ?? ''}
      style={{ cursor }}
    >
      <Stage
        width={p.width}
        height={height}
        scaleX={scale}
        scaleY={scale}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
      >
        <Layer ref={layer}>
          {drawn.map(({ n, list }) => (
            <Group
              key={n.id}
              name={`doodle-${n.id}`}
              ref={(g) => {
                if (g) groups.current.set(n.id, g);
                else groups.current.delete(n.id);
              }}
              draggable={p.canEdit && p.tool === 'select'}
              listening={p.canEdit && (p.tool === 'select' || p.tool === 'eraser')}
              onPointerDown={(e) => {
                if (p.tool === 'eraser') {
                  e.cancelBubble = true;
                  remove(n.id);
                } else if (p.tool === 'select') setSelected(n.id);
              }}
              onDragEnd={(e) => {
                const g = e.currentTarget as unknown as Konva.Group;
                const dx = g.x();
                const dy = g.y();
                g.position({ x: 0, y: 0 });
                if (dx || dy) replace(n.id, (x) => moveNode(x, r1(dx), r1(dy)));
              }}
              onTransformEnd={(e) => {
                const g = e.currentTarget as unknown as Konva.Group;
                const sx = g.scaleX();
                const sy = g.scaleY();
                const gx = g.x();
                const gy = g.y();
                g.setAttrs({ x: 0, y: 0, scaleX: 1, scaleY: 1 });
                if (n.kind === 'stroke') return;
                replace(n.id, (x) => resizeNode(x, gx + n.x * sx, gy + n.y * sy, sx, sy));
              }}
            >
              <Drawables list={list} hit={16 / scale} />
            </Group>
          ))}
          {draftList.length ? (
            <Group listening={false}>
              <Drawables list={draftList} hit={0} />
            </Group>
          ) : null}
          <Transformer
            ref={tr}
            rotateEnabled={false}
            keepRatio={false}
            ignoreStroke
            borderStroke="#3d3d7b"
            anchorStroke="#3d3d7b"
            anchorSize={10}
            boundBoxFunc={(oldBox, box) =>
              Math.abs(box.width) < 6 && Math.abs(box.height) < 6 ? oldBox : box
            }
          />
        </Layer>
      </Stage>
    </div>
  );
}

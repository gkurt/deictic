/**
 * An area dragged out on the page: a press with a shortcut's keys held that moves `DRAG` pixels is no click, but a
 * box from where it started to where it is, which the overlay opens the popup on the element that holds it with.
 */
import type { Point } from '#src/index.ts';

import { ATTRIBUTE, div, place } from './dom.ts';

/** How far a press with the keys held moves, in pixels, before it's an area dragged out and not a click. */
const DRAG = 8;
/** How much of its element an area covers, at least, to be about the element as a whole. */
const WHOLE = 0.9;

export interface AreaDrags {
  /** The area being dragged out, in the window, while one is. */
  area: () => DOMRect | undefined;
  /** Ends the drag going, where one is, as nothing: `done` hears it without an area. */
  drop: () => void;
}

export interface AreaDragOptions<By> {
  /** The overlay's root, which the box is drawn in. */
  root: ShadowRoot;
  /** What a press is a drag of, where it may be one: the shortcut whose keys and button it has. */
  by: (e: PointerEvent) => By | undefined;
  /** The area changed. */
  moved: () => void;
  /** The drag ended: let go with its area, or dropped without one. Not for a press that never moved enough. */
  done: (area: DOMRect | undefined, by: By) => void;
}

export function areaDrags<By>({ root, by, moved, done }: AreaDragOptions<By>): AreaDrags {
  let down: { x: number; y: number; by: By } | undefined;
  let going: { from: Point; to: Point; by: By; box: HTMLElement } | undefined;
  const areaOf = ({ from, to }: { from: Point; to: Point }) =>
    new DOMRect(Math.min(from.x, to.x), Math.min(from.y, to.y), Math.abs(to.x - from.x), Math.abs(to.y - from.y));
  const end = () => {
    const was = going;
    down = undefined;
    going?.box.remove();
    going = undefined;
    return was;
  };
  const drop = () => {
    const was = end();
    if (was !== undefined) done(undefined, was.by);
  };

  window.addEventListener(
    'pointerdown',
    (e) => {
      drop();
      const of = e.composedPath().includes(root.host) ? undefined : by(e);
      if (of !== undefined) down = { x: e.clientX, y: e.clientY, by: of };
    },
    true,
  );
  window.addEventListener(
    'pointermove',
    (e) => {
      if (down === undefined) return;
      if (going === undefined) {
        if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < DRAG) return;
        going = { from: { x: down.x, y: down.y }, to: { x: e.clientX, y: e.clientY }, by: down.by, box: div('dragged-area') };
        root.append(going.box);
      }
      going.to = { x: e.clientX, y: e.clientY };
      place(going.box, areaOf(going));
      // The page's own handlers don't hear a drag that's ours.
      e.stopPropagation();
      moved();
    },
    true,
  );
  window.addEventListener(
    'pointerup',
    (e) => {
      if (going === undefined) {
        down = undefined;
        return;
      }
      going.to = { x: e.clientX, y: e.clientY };
      const area = areaOf(going);
      const was = end()!;
      e.stopPropagation();
      done(area, was.by);
    },
    true,
  );

  return { area: () => (going === undefined ? undefined : areaOf(going)), drop };
}

/**
 * The marked element that holds an area: of those `around` its middle (front to back, as the overlay's `stackAt`
 * answers), the smallest whose box has all of it, the inner of two alike; else, where none does, the one with the most
 * of it. Every marked element of the document, where none is around its middle.
 */
export function holding(area: DOMRect, around: Element[]): Element | undefined {
  const candidates = around.length > 0 ? around : [...document.querySelectorAll(`[${ATTRIBUTE}]`)];
  let best: { el: Element; size: number } | undefined;
  let most: { el: Element; shared: number } | undefined;
  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const holds = r.left <= area.left + 1 && r.top <= area.top + 1 && r.right >= area.right - 1 && r.bottom >= area.bottom - 1;
    if (holds && (best === undefined || r.width * r.height < best.size)) best = { el, size: r.width * r.height };
    const shared =
      Math.max(0, Math.min(r.right, area.right) - Math.max(r.left, area.left)) *
      Math.max(0, Math.min(r.bottom, area.bottom) - Math.max(r.top, area.top));
    if (shared > 0 && (most === undefined || shared > most.shared)) most = { el, shared };
  }
  return best?.el ?? most?.el;
}

/** An area as the `at` of the element that holds it: none where it's most of the element, which is then what's meant. */
export function areaIn(element: Element, area: DOMRect): Point | undefined {
  const r = element.getBoundingClientRect();
  if (area.width * area.height >= WHOLE * r.width * r.height) return undefined;
  return {
    x: Math.round(area.left - r.left),
    y: Math.round(area.top - r.top),
    width: Math.round(area.width),
    height: Math.round(area.height),
  };
}

/**
 * The page's tasks, each pinned where its element is: what's shown of them on the page itself, beside the Task
 * tab's list of one element's. A pin is the element's outline, faint, and a badge on its corner with how many
 * tasks are still to do there, in the colour of the furthest along, and a dot where one has something unread. They
 * show while a shortcut's keys are held, while the Task tab is open and while the pointer is on the drawer's tasks (a
 * row's pin with its card): a pin under the pointer reads its tasks, and
 * a click opens them in the drawer.
 *
 * In a layer of the overlay's root, which the tab's own styles don't reach once it's closed: so its styles are its own.
 */
import { named, tell } from '#src/client/component.ts';
import { div, place, reduced, sameAs } from '#src/client/dom.ts';
import type { ClientContext, Point } from '#src/index.ts';

import { drawerOf } from './drawer.ts';
import type { Placed } from './index.ts';
import { OVER, storeOf } from './store.ts';
import { elementOf } from './which.ts';

const STYLE = `
/* No box of its own, which its pins would stack in: each is under the popup, and the one pointed at over it, with its card. */
.pins { display: contents; font: 12px/1.4 system-ui, sans-serif; color: var(--deictic-fg); }
.pin { --pin: var(--deictic-accent); position: fixed; z-index: 2147483646; box-sizing: border-box; pointer-events: none; border: 1px solid color-mix(in srgb, var(--pin) 45%, transparent); border-radius: 6px; transition: border-color 0.15s, box-shadow 0.15s; }
.pin.claimed { --pin: #60a5fa; }
.pin.blocked { --pin: #fbbf24; }
.pin[hidden] { display: none; }
.pin.spot, .pin.spot:has(.pin-badge:hover, .pin-badge:focus-visible) { border: 0; box-shadow: none; }
.pin:has(.pin-badge:hover, .pin-badge:focus-visible), .pin.hot { z-index: 2147483647; border-color: var(--pin); box-shadow: 0 0 0 3px color-mix(in srgb, var(--pin) 18%, transparent); }
/* Their glows only with deictic's glow option, as the light's own. */
.pins.glow .pin:has(.pin-badge:hover, .pin-badge:focus-visible), .pins.glow .pin.hot { box-shadow: 0 0 0 3px color-mix(in srgb, var(--pin) 18%, transparent), 0 0 28px color-mix(in srgb, var(--pin) 45%, transparent); }
.pins.glow .pin-badge { box-shadow: 0 0 0 3px color-mix(in srgb, var(--pin) 22%, transparent), 0 0 18px color-mix(in srgb, var(--pin) 60%, transparent), 0 4px 12px rgb(0 0 0 / 0.4); }
/* A drop, its point on the element's corner. */
.pin-badge {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border: 0;
  border-radius: 11px 11px 11px 3px;
  font: 700 12px/22px system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
  color: #09090b;
  background: var(--pin);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--pin) 22%, transparent), 0 4px 12px rgb(0 0 0 / 0.4);
  pointer-events: auto;
  cursor: pointer;
}
.pin-badge:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
/* Something unread there: a dot on the badge's corner. */
.pin.unread .pin-badge::after { content: ''; position: absolute; top: -3px; right: -3px; width: 8px; height: 8px; border: 2px solid #09090b; border-radius: 50%; background: #fff; }
.pin-card {
  position: absolute;
  left: 0;
  top: calc(100% + 8px);
  display: none;
  flex-direction: column;
  gap: 4px;
  width: max-content;
  max-width: 300px;
  padding: 8px 10px;
  border: 1px solid rgb(255 255 255 / 0.12);
  border-radius: 10px;
  font: 12px/1.4 system-ui, sans-serif;
  text-align: left;
  color: var(--deictic-fg);
  background: rgb(24 24 27 / 0.9);
  backdrop-filter: blur(16px) saturate(1.6);
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
  cursor: pointer;
}
.pin.left .pin-card { left: auto; right: 0; }
.pin.up .pin-card { top: auto; bottom: calc(100% + 8px); }
.pin-badge:hover .pin-card, .pin-badge:focus-visible .pin-card, .pin.hot .pin-card { display: flex; }
.pin-where { font: 11px ui-monospace, monospace; color: var(--deictic-muted); }
.pin-where b { color: var(--pin); }
.pin-task { display: flex; gap: 6px; align-items: baseline; min-width: 0; }
.pin-task span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pin-task i { flex: none; align-self: center; box-sizing: border-box; width: 8px; height: 8px; border-radius: 50%; border: 1.5px solid var(--deictic-muted); }
.pin-task i.claimed { border-color: #60a5fa; background: #60a5fa; }
.pin-task i.blocked { border-color: #fbbf24; background: #fbbf24; }
.pin-task i.waiting { border-style: dotted; }
.pin-task em { flex: none; font-style: normal; color: var(--deictic-muted); }
.pin-more { color: var(--deictic-muted); }
@media (prefers-reduced-motion: no-preference) {
  .pin { animation: deictic-pin-area 0.3s ease-out backwards; }
  .pin-badge { animation: deictic-pin 0.34s cubic-bezier(0.2, 0.9, 0.25, 1.4) backwards; animation-delay: inherit; transform-origin: 0 100%; }
}
@keyframes deictic-pin-area {
  from { opacity: 0; }
}
@keyframes deictic-pin {
  from { opacity: 0; scale: 0.2; }
}
`;

/** How long the pins outlast what showed them, in ms: the popup opens a moment after the pointing that led to it ends. */
const LINGER = 200;
/** A badge's size, and how far out of the element's corner it sits, in pixels. */
const BADGE = 22;
const OUT = 10;
const EDGE = 4;
/** The tasks a pin's card names, before it only counts them. */
const NAMED = 4;
/** The states by how far along, the furthest first: a pin is the colour of its furthest. */
const ALONG = ['blocked', 'claimed', 'ready', 'waiting'];

export interface Pins {
  /** Shows them: every place's, to read under the pointer and open with a click. Answers what takes them away. */
  glance: () => () => void;
  /** Shows the card of the pin a task is on, as though the pointer were on its badge (its row's in the drawer is); none for no card. */
  hot: (task: string | undefined) => void;
}

interface Pin {
  place: string;
  /** The spot in the element it's on, for a task about one: the pin is there, and has no outline; or the area, outlined. */
  at?: Point;
  el: Element;
  box: HTMLElement;
  badge: HTMLButtonElement;
  count: HTMLElement;
  card: HTMLElement;
  /** The tasks its badge counts, as last drawn: what a click opens. */
  tasks: Placed[];
}

const made = new WeakMap<ShadowRoot, Pins>();

/** The pins of the overlay `context` is of: one set, whoever shows it. */
export function pinsIn(context: ClientContext): Pins {
  const kept = made.get(context.root);
  if (kept !== undefined) return kept;

  const store = storeOf(context);
  let glances = 0;
  let layer: HTMLElement | undefined;
  let frame = 0;
  let leaving: ReturnType<typeof setTimeout> | undefined;
  const pins = new Map<string, Pin>();
  let frames = 0;
  let hot: string | undefined;

  const pinOf = (at: string, el: Element, spot: Point | undefined): Pin => {
    const box = div('pin');
    const badge = Object.assign(document.createElement('button'), { type: 'button', className: 'pin-badge' });
    const count = document.createElement('span');
    const card = Object.assign(document.createElement('span'), { className: 'pin-card' });
    badge.append(count, card);
    box.append(badge);
    // One after another, as they come: where motion is reduced there's no animation to delay.
    if (!reduced()) box.style.animationDelay = `${Math.min(pins.size, 12) * 30}ms`;
    const pin: Pin = { place: at, ...(spot === undefined ? {} : { at: spot }), el, box, badge, count, card, tasks: [] };
    // In the drawer, where a task is read and changed: the popup is for a new one.
    badge.addEventListener('click', () => drawerOf(context).open(pin.tasks));
    return pin;
  };

  /** A pin as its tasks are now: how many, the colour of the furthest along, and its card. */
  const fill = (pin: Pin, list: Placed[]) => {
    const state = ALONG.find((s) => list.some((t) => t.state === s)) ?? 'ready';
    pin.tasks = list;
    pin.box.className = `pin ${state}${pin.at === undefined || pin.at.width !== undefined ? '' : ' spot'}${list.some(store.unread) ? ' unread' : ''}`;
    pin.count.textContent = String(list.length);
    const [, file = '', line = ''] = /^(.*):(\d+):\d+$/.exec(pin.place) ?? [];
    const tag = tell(named(pin.el));
    pin.badge.setAttribute('aria-label', `${list.length} ${list.length === 1 ? 'task' : 'tasks'} on ${tag}, line ${line}: open`);
    const where = Object.assign(document.createElement('span'), { className: 'pin-where' });
    where.append(Object.assign(document.createElement('b'), { textContent: tag }), ` ${file.split('/').at(-1)}:${line}`);
    const rows = list.slice(0, NAMED).map((t) => {
      const row = Object.assign(document.createElement('span'), { className: 'pin-task' });
      const dot = Object.assign(document.createElement('i'), { className: t.state });
      const by = t.by === undefined ? [] : [Object.assign(document.createElement('em'), { textContent: t.by })];
      row.append(dot, Object.assign(document.createElement('span'), { textContent: t.title }), ...by);
      return row;
    });
    const rest = list.length - rows.length;
    const more = rest === 0 ? [] : [Object.assign(document.createElement('span'), { className: 'pin-more', textContent: `+${rest} more` })];
    pin.card.replaceChildren(where, ...rows, ...more);
  };

  /** The pins as the tasks read last have them: one per place with an element on the page, for those still to do. */
  const draw = () => {
    if (layer === undefined) return;
    const tasks = store.tasks().filter((t): t is Placed => t.place !== undefined && !OVER.has(t.state));
    // One for an element's tasks, and one of its own for each spot a task is about.
    // And one for each of several elements from one place, as the page has them now.
    const keyOf = (t: Placed) => {
      const el = elementOf(t);
      const of = el === null ? t.place : `${t.place}#${sameAs(el).indexOf(el)}`;
      return t.point === undefined
        ? of
        : `${of}@${[t.point.x, t.point.y, t.point.width, t.point.height].filter((n) => n !== undefined).join()}`;
    };
    const byPlace = new Map<string, Placed[]>();
    for (const t of tasks) byPlace.set(keyOf(t), [...(byPlace.get(keyOf(t)) ?? []), t]);
    for (const [at, pin] of pins) {
      if (byPlace.has(at)) continue;
      pin.box.remove();
      pins.delete(at);
    }
    for (const [at, list] of byPlace) {
      let pin = pins.get(at);
      if (pin === undefined) {
        const [first] = list as [Placed, ...Placed[]];
        const { place: where, point } = first;
        const el = elementOf(first);
        if (el === null) continue;
        pin = pinOf(where, el, point);
        pins.set(at, pin);
        layer.append(pin.box);
      }
      fill(pin, list);
    }
    follow();
  };

  /** Each pin over its element as the page has it now: read each frame, as nothing tells of an element moving. */
  const follow = () => {
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    // An element rendered again is another: looked for now and then, not every frame.
    const look = frames++ % 20 === 0;
    for (const pin of pins.values()) {
      pin.box.classList.toggle('hot', hot !== undefined && pin.tasks.some((t) => t.id === hot));
      if (!pin.el.isConnected && look && pin.tasks[0] !== undefined) pin.el = elementOf(pin.tasks[0]) ?? pin.el;
      const whole = pin.el.getBoundingClientRect();
      // A spot's is a box of no size at the spot: nothing to outline, and the badge's point is on it. An area's is
      // the area, outlined as an element is.
      const spot = pin.at !== undefined && pin.at.width === undefined;
      const r =
        pin.at === undefined ? whole : new DOMRect(whole.left + pin.at.x, whole.top + pin.at.y, pin.at.width ?? 0, pin.at.height ?? 0);
      const seen =
        pin.el.isConnected && whole.width > 0 && whole.height > 0 && r.bottom > 0 && r.top < height && r.right > 0 && r.left < width;
      pin.box.hidden = !seen;
      if (!seen) continue;
      place(pin.box, r);
      // On the top right corner, or the badge's point on the spot, and in the window where that isn't.
      const out = spot ? 0 : OUT;
      const x = Math.max(EDGE, Math.min(r.right - out, width - EDGE - pin.badge.offsetWidth));
      const y = Math.max(EDGE, Math.min(r.top - BADGE + out, height - EDGE - BADGE));
      // From the box's padding edge, which is inside its border, where it has one.
      const edge = spot ? 0 : 1;
      Object.assign(pin.badge.style, { left: `${x - r.left - edge}px`, top: `${y - r.top - edge}px` });
      // Its card opens toward the middle of the window.
      pin.box.classList.toggle('left', x > width / 2);
      pin.box.classList.toggle('up', y > height / 2);
    }
  };

  store.subscribe(draw);

  const sync = () => {
    clearTimeout(leaving);
    if (glances === 0) {
      leaving = setTimeout(() => {
        cancelAnimationFrame(frame);
        layer?.remove();
        layer = undefined;
        pins.clear();
      }, LINGER);
      return;
    }
    if (layer === undefined) {
      layer = div(context.glow ? 'pins glow' : 'pins');
      layer.append(Object.assign(document.createElement('style'), { textContent: STYLE }));
      frame = requestAnimationFrame(function each() {
        frame = requestAnimationFrame(each);
        follow();
      });
    }
    // After a popup that opened since: at the same height, the later is the upper, and a pin's card is over it.
    context.root.append(layer);
    draw();
    store.load();
  };

  const shown: Pins = {
    hot: (task) => {
      hot = task;
      follow();
    },
    glance: () => {
      glances++;
      sync();
      return () => {
        glances--;
        sync();
      };
    },
  };
  made.set(context.root, shown);
  return shown;
}

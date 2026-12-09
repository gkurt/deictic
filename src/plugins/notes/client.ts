/**
 * The notes' page half. While a shortcut's keys are held, each element with a note in the source has a badge on its top
 * left corner (the tasks' pins are on the right), in its kind's colour, saying the kind; the pointer on it shows what
 * they say, and a click opens the Notes tab on the element. The tab lists them: each with its place, which opens in the
 * editor, a task to make of it (the Task tab, the note in the tray for it to attach) and Delete, pressed twice.
 *
 * The drawer lists the page's notes too, each opening the tab on its element; the badges show while the pointer is on
 * them, the row's with its card.
 *
 * In a layer of the overlay's root, which the popup's styles don't reach: so its styles are its own.
 */
import { named, tell } from '#src/client/component.ts';
import { ATTRIBUTE, div, place, placed, reduced } from '#src/client/dom.ts';
import { type ClientContext, defineClientPlugin, type Loc } from '#src/index.ts';

import type { ClientOptions, Model, Note, Op } from './index.ts';

const PIN_STYLE = `
.note-pins { display: contents; }
.note-pin { position: fixed; z-index: 2147483646; display: flex; flex-direction: column; align-items: flex-start; pointer-events: none; font: 12px/1.4 system-ui, sans-serif; }
.note-pin[hidden] { display: none; }
.note-pin:has(.note-badge:hover, .note-badge:focus-visible), .note-pin.hot { z-index: 2147483647; }
/* A tag, its point on the element's corner. */
.note-badge {
  --note: var(--deictic-info);
  position: relative;
  box-sizing: border-box;
  height: 20px;
  padding: 0 7px;
  border: 0;
  border-radius: 6px 6px 2px 6px;
  font: 700 10px/20px ui-monospace, monospace;
  letter-spacing: 0.04em;
  color: #181b1f;
  background: var(--note);
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.4);
  pointer-events: auto;
  cursor: pointer;
}
.note-badge:focus-visible { outline: 2px solid var(--deictic-fg); outline-offset: 2px; }
.note-card {
  position: absolute;
  left: 0;
  top: calc(100% + 8px);
  display: none;
  flex-direction: column;
  gap: 6px;
  width: max-content;
  max-width: 360px;
  /* The whole note, as notes are short: a long one is cut by the window, not by lines. */
  max-height: 70vh;
  overflow: hidden;
  padding: 8px 10px;
  border: 1px solid var(--deictic-line);
  border-radius: 6px;
  font: 12px/1.4 system-ui, sans-serif;
  letter-spacing: normal;
  text-align: left;
  color: var(--deictic-fg);
  background: var(--deictic-bg);
  box-shadow: var(--deictic-shadow);
}
.note-pin.left .note-card { left: auto; right: 0; }
.note-pin.up .note-card { top: auto; bottom: calc(100% + 8px); }
.note-badge:hover .note-card, .note-badge:focus-visible .note-card, .note-pin.hot .note-card { display: flex; }
.note-card .where { font: 11px ui-monospace, monospace; color: var(--deictic-muted); }
.note-card .one { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 6px; align-items: baseline; }
.note-card .one b { font: 700 10px ui-monospace, monospace; color: var(--kind); }
.note-card .one .by { font-weight: 400; color: var(--deictic-muted); }
.note-card .one .says { white-space: pre-wrap; overflow-wrap: anywhere; }
.note-card .one dl { grid-column: 2; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1px 8px; margin: 2px 0 0; }
.note-card .one dt { font: 11px ui-monospace, monospace; color: var(--deictic-muted); }
.note-card .one dd { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
`;

const TAB_STYLE = `
.notes { display: flex; flex-direction: column; gap: 8px; }
.note { --kind: var(--deictic-info); padding: 8px 10px; border: 1px solid var(--deictic-line); border-radius: 6px; background: var(--deictic-raised); }
.note .top { display: flex; gap: 8px; align-items: center; }
/* Its kind's colour is the pill's: the card's border is one all round. */
.note .kind { padding: 1px 6px; border-radius: 4px; font: 700 10px/16px ui-monospace, monospace; letter-spacing: 0.04em; color: var(--kind); background: color-mix(in srgb, var(--kind) 16%, transparent); }
.note .by { font-size: 12px; color: var(--deictic-muted); }
.note .at { margin-left: auto; padding: 0; border: 0; background: none; font: 11px ui-monospace, monospace; color: var(--deictic-muted); cursor: pointer; }
.note .at:hover { color: var(--deictic-fg); text-decoration: underline; }
.note .said { margin: 4px 0 0; font-size: 13px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
.note dl { display: grid; grid-template-columns: max-content 1fr; gap: 2px 8px; margin: 6px 0 0; font-size: 12px; }
.note dt { font-family: ui-monospace, monospace; color: var(--deictic-muted); }
.note dd { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.note .actions { display: flex; gap: 6px; margin-top: 8px; }
.note .actions .delete { margin-left: auto; }
.note .actions .delete.sure { color: #181b1f; border-color: var(--deictic-problem); background: var(--deictic-problem); }
.notes .none { margin: 0; font-size: 13px; color: var(--deictic-muted); }
.notes .none code { font: 12px ui-monospace, monospace; color: var(--deictic-fg); }
.notes .problem { margin: 0; font-size: 12px; color: var(--deictic-problem); }
`;

/** How long the badges outlast the pointing that showed them, in ms: a click on one comes as the keys are let go. */
const LINGER = 200;
/** How long a page's notes are fresh, in ms: pointing again within it reads none. */
const FRESH = 2000;
/** How long Delete waits for its second press, in ms. */
const SURE = 3000;
/** A badge's height, and how far out of the element's corner it sits, in pixels. */
const BADGE = 20;
const OUT = 8;
const EDGE = 4;
/** The notes a badge's card says, before it only counts them. */
const SAID = 4;

interface Store {
  notes: () => Note[];
  /** Reads the notes of the files the page's marks name, unless that was just done (or with `force`). */
  load: (force?: boolean) => void;
  subscribe: (listener: () => void) => () => void;
}

const stores = new WeakMap<ShadowRoot, Store>();

/** The page's notes, one store per overlay. */
function storeOf(context: ClientContext): Store {
  const kept = stores.get(context.root);
  if (kept !== undefined) return kept;
  let notes: Note[] = [];
  let read = 0;
  let asked = '';
  const listeners = new Set<() => void>();
  const store: Store = {
    notes: () => notes,
    load: (force = false) => {
      // Every file a mark on the page names: the marks are attributes, and a place a placer said is in one of those.
      const files = [...new Set([...document.querySelectorAll(`[${ATTRIBUTE}]`)].map((el) => fileOf(el.getAttribute(ATTRIBUTE)!)))].sort();
      const key = files.join('\n');
      if (!force && key === asked && Date.now() - read < FRESH) return;
      asked = key;
      read = Date.now();
      void context
        .request('page', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ files }) })
        .then(async (res) => {
          if (!res.ok) return;
          notes = ((await res.json()) as { notes: Note[] }).notes;
          for (const listener of listeners) listener();
        })
        .catch(() => {
          // Not now: the next pointing asks again.
          read = 0;
        });
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  stores.set(context.root, store);
  return store;
}

const fileOf = (mark: string) => mark.replace(/:\d+:\d+$/, '');

/** A note's place, as the editor opens it. */
function locOf(id: string): Loc {
  const [, file = id, line = '1', column = '1'] = /^(.*):(\d+):(\d+)$/.exec(id) ?? [];
  return { file, line: Number(line), column: Number(column) };
}

const short = (id: string) => {
  const { file, line } = locOf(id);
  return `${file.split('/').at(-1)}:${line}`;
};

const colorOf = (context: ClientContext, kind: string) => (context.options as ClientOptions | undefined)?.kinds[kind] ?? '#a1a5ab';

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) =>
  Object.assign(document.createElement(tag), props);

interface Pin {
  el: Element;
  box: HTMLElement;
  badge: HTMLButtonElement;
}

interface Badges {
  /** Shows them, while pointing or while the pointer is on the drawer's notes. Answers what takes them away. */
  glance: () => () => void;
  /** Shows one place's card, as though the pointer were on its badge (its row's in the drawer is); none for no card. */
  hot: (place: string | undefined) => void;
}

const shown = new WeakMap<ShadowRoot, Badges>();

/** The badges of the overlay `context` is of: one set, whoever shows them, which goes `LINGER` after the last lets go. */
function badgesIn(context: ClientContext): Badges {
  const kept = shown.get(context.root);
  if (kept !== undefined) return kept;
  let glances = 0;
  let drawn: ReturnType<typeof badges> | undefined;
  let leaving: ReturnType<typeof setTimeout> | undefined;
  let hot: string | undefined;
  const them: Badges = {
    glance: () => {
      glances++;
      clearTimeout(leaving);
      drawn ??= badges(context, () => hot);
      return () => {
        glances--;
        if (glances > 0) return;
        leaving = setTimeout(() => {
          drawn?.end();
          drawn = undefined;
        }, LINGER);
      };
    },
    hot: (place) => {
      hot = place;
      drawn?.follow();
    },
  };
  shown.set(context.root, them);
  return them;
}

/** The badges, drawn: one on each element with notes, the first of its place the page shows. */
function badges(context: ClientContext, hot: () => string | undefined): { end: () => void; follow: () => void } {
  const store = storeOf(context);
  const layer = div('note-pins');
  layer.append(element('style', { textContent: PIN_STYLE }));
  context.root.append(layer);
  const pins = new Map<string, Pin>();

  const draw = () => {
    const byPlace = Map.groupBy(store.notes(), (n) => n.place);
    for (const [at, pin] of pins) {
      if (byPlace.has(at)) continue;
      pin.box.remove();
      pins.delete(at);
    }
    for (const [at, list] of byPlace) {
      const el = placed(at).find((it) => it.isConnected);
      if (el === undefined) continue;
      let pin = pins.get(at);
      if (pin === undefined) {
        const box = div('note-pin');
        const badge = element('button', { type: 'button', className: 'note-badge' });
        box.append(badge);
        const made: Pin = { el, box, badge };
        badge.addEventListener('click', () => context.open('notes', made.el));
        pin = made;
        pins.set(at, pin);
        layer.append(box);
      }
      pin.el = el;
      fill(pin, list);
    }
    follow();
  };

  const fill = (pin: Pin, list: Note[]) => {
    const [first] = list as [Note, ...Note[]];
    pin.badge.style.setProperty('--note', colorOf(context, first.kind));
    const kinds = [...new Set(list.map((n) => n.kind))];
    const label = list.length === 1 ? first.kind : `${kinds.length === 1 ? first.kind : 'NOTES'} ${list.length}`;
    const tag = tell(named(pin.el));
    pin.badge.setAttribute('aria-label', `${list.length} ${list.length === 1 ? 'note' : 'notes'} on ${tag}: open`);
    const card = element('span', { className: 'note-card' });
    card.append(element('span', { className: 'where', textContent: `${tag} ${short(first.place)}` }));
    for (const note of list.slice(0, SAID)) {
      const one = element('span', { className: 'one' });
      one.style.setProperty('--kind', colorOf(context, note.kind));
      // The whole note: who it's for, all it says, and its fields, as the Notes tab has them.
      const kind = element('b', { textContent: note.kind });
      if (note.by !== undefined) kind.append(element('span', { className: 'by', textContent: `(${note.by})` }));
      one.append(kind, element('span', { className: 'says', textContent: note.text || '(nothing said)' }));
      const fields = Object.entries(note.fields);
      if (fields.length > 0) {
        const dl = element('dl');
        for (const [key, value] of fields) dl.append(element('dt', { textContent: key }), element('dd', { textContent: value }));
        one.append(dl);
      }
      card.append(one);
    }
    if (list.length > SAID) card.append(element('span', { className: 'where', textContent: `+${list.length - SAID} more` }));
    pin.badge.replaceChildren(label, card);
  };

  /** Each badge on its element's top left corner as the page has it now: read each frame, as nothing tells of one moving. */
  const follow = () => {
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    for (const [at, pin] of pins) {
      pin.box.classList.toggle('hot', at === hot());
      const r = pin.el.getBoundingClientRect();
      const seen = pin.el.isConnected && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < height && r.right > 0 && r.left < width;
      pin.box.hidden = !seen;
      if (!seen) continue;
      const w = pin.badge.offsetWidth;
      const x = Math.max(EDGE, Math.min(r.left + OUT - w, width - EDGE - w));
      const y = Math.max(EDGE, Math.min(r.top - BADGE + OUT, height - EDGE - BADGE));
      place(pin.box, new DOMRect(x, y, w, BADGE));
      pin.box.classList.toggle('left', x > width / 2);
      pin.box.classList.toggle('up', y > height / 2);
    }
  };

  let frame = requestAnimationFrame(function each() {
    frame = requestAnimationFrame(each);
    follow();
  });
  const unsubscribe = store.subscribe(draw);
  draw();
  store.load();
  return {
    end: () => {
      unsubscribe();
      cancelAnimationFrame(frame);
      layer.remove();
    },
    follow,
  };
}

const SECTION_STYLE = `
.note-row b { flex: none; font: 700 10px ui-monospace, monospace; color: var(--kind); }
.note-row span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.note-row em { flex: none; margin-left: auto; font: 11px ui-monospace, monospace; font-style: normal; color: var(--deictic-muted); }
`;

/** How long after the page starts its notes are first read, in ms: for the drawer's count, once the page has settled. */
const SETTLE = 1500;

/** The drawer's section: a row for each note whose element the page shows, which lights it and opens the tab on it. */
function section(context: ClientContext): HTMLElement {
  const store = storeOf(context);
  const it = document.createElement('section');
  const list = div('drawer-rows');
  it.append(element('style', { textContent: SECTION_STYLE }), element('h3', { textContent: 'Notes' }), list);
  const draw = () => {
    const shown = store.notes().flatMap((note) => {
      const el = placed(note.place).find((one) => one.isConnected);
      return el === undefined ? [] : [{ note, el }];
    });
    it.hidden = shown.length === 0;
    it.dataset.count = String(shown.length);
    list.replaceChildren(
      ...shown.map(({ note, el }) => {
        const opener = element('button', { type: 'button', className: 'drawer-open note-row', title: `${note.id}: open the Notes tab` });
        opener.style.setProperty('--kind', colorOf(context, note.kind));
        opener.append(
          element('b', { textContent: note.kind }),
          element('span', { textContent: note.text.split('\n', 1)[0] || '(nothing said)' }),
          element('em', { textContent: tell(named(el)) }),
        );
        opener.addEventListener('click', () => {
          context.light();
          el.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
          context.open('notes', el);
        });
        opener.addEventListener('pointerenter', () => {
          context.light(el);
          badgesIn(context).hot(note.place);
        });
        opener.addEventListener('pointerleave', () => {
          context.light();
          badgesIn(context).hot(undefined);
        });
        const row = div('drawer-row');
        row.append(opener);
        return row;
      }),
    );
  };
  // The badges while the pointer is on the notes, as while pointing: what a row is about, where it is.
  let unglance: (() => void) | undefined;
  it.addEventListener('pointerenter', () => {
    unglance ??= badgesIn(context).glance();
  });
  it.addEventListener('pointerleave', () => {
    unglance?.();
    unglance = undefined;
  });
  store.subscribe(draw);
  draw();
  setTimeout(() => store.load(), SETTLE);
  return it;
}

export default defineClientPlugin<Model, Op>({
  name: 'notes',
  label: 'Notes',
  setup: (context) => {
    context.drawer.add(section(context));
  },
  pointing: (context) => badgesIn(context).glance(),
  mount: (panel, context) => {
    const list = element('div', { className: 'notes' });
    panel.append(element('style', { textContent: TAB_STYLE }), list);
    let notes = context.model.notes;
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const render = () => {
      if (notes.length === 0) {
        const none = element('p', { className: 'none' });
        none.append(
          'No notes on this element. Write one in the source, right before it: ',
          element('code', { textContent: '{/* TODO: … */}' }),
        );
        list.replaceChildren(
          ...(context.model.problem === undefined ? [] : [element('p', { className: 'problem', textContent: context.model.problem })]),
          none,
        );
        return;
      }
      list.replaceChildren(...notes.map(card));
    };

    const card = (note: Note) => {
      const it = element('div', { className: 'note' });
      it.style.setProperty('--kind', colorOf(context, note.kind));
      const top = element('div', { className: 'top' });
      const at = element('button', {
        type: 'button',
        className: 'at',
        textContent: short(note.id),
        title: `Open ${note.id} in the editor`,
      });
      at.addEventListener('click', () => void context.edit(locOf(note.id)).catch(() => {}));
      top.append(
        element('span', { className: 'kind', textContent: note.kind }),
        ...(note.by === undefined ? [] : [element('span', { className: 'by', textContent: note.by })]),
        at,
      );
      it.append(top, element('p', { className: 'said', textContent: note.text || '(nothing said)' }));
      const fields = Object.entries(note.fields);
      if (fields.length > 0) {
        const dl = element('dl');
        for (const [key, value] of fields) dl.append(element('dt', { textContent: key }), element('dd', { textContent: value }));
        it.append(dl);
      }
      const actions = element('div', { className: 'actions' });
      const task = element('button', {
        type: 'button',
        className: 'primary',
        textContent: 'Make a task',
        title: 'Open the Task tab with this note attached, to say more and send it',
      });
      task.addEventListener('click', () => {
        context.tray.add('notes', note.id, note);
        // The Task tab has it from the tray, as a chip; without one, it's no one's.
        if (!context.open('tasks', context.element)) context.tray.remove('notes', note.id);
      });
      const remove = element('button', {
        type: 'button',
        className: 'delete',
        textContent: 'Delete',
        title: 'Take the comment out of the file: Undo puts it back',
      });
      let sure: ReturnType<typeof setTimeout> | undefined;
      remove.addEventListener('click', () => {
        if (sure === undefined) {
          remove.classList.add('sure');
          remove.textContent = 'Delete? Press again';
          sure = setTimeout(() => {
            timers.delete(sure!);
            sure = undefined;
            remove.classList.remove('sure');
            remove.textContent = 'Delete';
          }, SURE);
          timers.add(sure);
          return;
        }
        clearTimeout(sure);
        remove.disabled = task.disabled = true;
        context.apply({ remove: { id: note.id, raw: note.raw } }).then(
          () => {
            // The others as they were: the model read again may be of a line that moved up with the comment's.
            notes = notes.filter((n) => n !== note);
            context.tray.remove('notes', note.id);
            render();
            // Once the bundler has the file, its marks are the page's again: the badges', whether the popup's open or not.
            setTimeout(() => storeOf(context).load(true), 800);
          },
          () => {
            // The status says why.
            remove.disabled = task.disabled = false;
          },
        );
      });
      actions.append(task, remove);
      it.append(actions);
      return it;
    };

    render();
    return () => {
      for (const t of timers) clearTimeout(t);
    };
  },
});

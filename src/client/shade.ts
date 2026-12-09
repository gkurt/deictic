/**
 * The lit element's own glow, with the `glow` option (without it, the overlay draws an edge on its box, as a shadow on
 * text is a glow on every letter): a drop shadow of deictic's colour on the element itself, so it follows what the
 * element draws (its corners, a clip, a picture's shape, the text of one with no background, a child that hangs out
 * of its box), which no box drawn over it does.
 *
 * It's an animation on the element (the Web Animations API), not a style: nothing of the DOM changes for it, so the
 * page's own observers, a snapshot of the page (a shot, a recording) and the element's HTML never have it.
 */
import { reduced } from './dom.ts';

/** A crisp line around what the element draws, twice over as one alone is faint, and the glow after it. */
// On the page's element, where the overlay's custom properties aren't: the accent, written out.
const SHADOW = 'drop-shadow(0 0 1px #82d2a8) drop-shadow(0 0 1px #82d2a8) drop-shadow(0 0 5px rgb(130 210 168 / 0.8))';
/** How many elements inside one are looked at before it's taken as too big to tell what a filter would move. */
const LOOKED = 300;
/** How long the shadow takes to come, in milliseconds. */
const FADE = 120;

/**
 * Whether a filter leaves the element's layout as it is. A filtered element is what its fixed descendants are placed
 * in, and its absolute ones where it isn't positioned itself: one inside it that's placed in something outside it
 * would move. Then it gets no shadow, and the overlay draws an edge on its box instead.
 */
function shadeable(el: Element): boolean {
  if (typeof el.animate !== 'function') return false;
  const inside = el.getElementsByTagName('*');
  if (inside.length > LOOKED) return false;
  for (const each of inside) {
    if (!(each instanceof HTMLElement)) continue;
    const { position } = getComputedStyle(each);
    if (position === 'fixed') return false;
    // Placed in its nearest positioned element, which `offsetParent` is: outside this one, it's what would move.
    if (position === 'absolute' && each.offsetParent !== null && !el.contains(each.offsetParent)) return false;
  }
  return true;
}

const shaded = new Map<Element, { held: number; on: (fade: boolean) => void; off: () => void; end: () => void }>();

/**
 * Shadows an element until what it answers is called, or answers nothing where it can't (`shadeable`). Counted: an
 * element shadowed twice, as pointed at and as the popup's, keeps its shadow until both let go.
 */
export function shade(el: Element): (() => void) | undefined {
  let entry = shaded.get(el);
  if (entry === undefined) {
    if (!shadeable(el)) return undefined;
    let animation: Animation | undefined;
    const off = () => {
      animation?.cancel();
      animation = undefined;
    };
    const on = (fade: boolean) => {
      off();
      // After the element's own filter, which an animation of `filter` would otherwise take the place of.
      const own = getComputedStyle(el).filter;
      const from = own === '' ? 'none' : own;
      const to = from === 'none' ? SHADOW : `${from} ${SHADOW}`;
      animation = el.animate([{ filter: from }, { filter: to }], { duration: fade && !reduced() ? FADE : 0, fill: 'both' });
    };
    // Its classes or styles changed (a class tried in the Tailwind tab, which may be a filter): its own filter is
    // read again, a frame on, as the styles for a new class may come after it.
    let frame = 0;
    const changed = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => on(false));
    });
    changed.observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
    entry = {
      held: 0,
      on,
      off,
      end: () => {
        cancelAnimationFrame(frame);
        changed.disconnect();
        off();
      },
    };
    shaded.set(el, entry);
    on(true);
  }
  entry.held++;
  const mine = entry;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (--mine.held > 0) return;
    mine.end();
    shaded.delete(el);
  };
}

/** Runs a task with no element shadowed: for what draws the page from its computed styles, which have the shadow. */
export async function unshaded<T>(task: () => Promise<T>): Promise<T> {
  for (const entry of shaded.values()) entry.off();
  try {
    return await task();
  } finally {
    for (const entry of shaded.values()) entry.on(false);
  }
}

/**
 * Marks each host element in a JSX module with where its opening tag starts:
 * `<div data-deictic="src/App.tsx:12:5">`. The page reads it back to know what was clicked.
 *
 * At build time and not from React's fibers at runtime: it works for any framework that compiles JSX,
 * for server components (which have no fiber in the browser), and it names the element's own tag
 * rather than the component that rendered it.
 *
 * A component's tag (`<Search />`, `<motion.div>`) is marked too, with a prop of another name,
 * `data-deictic-at`: a component may not pass an attribute on, but React keeps its props on its fiber, where the
 * page reads the place of an element that a library wrote and no file of the project's did (`markOf`, in
 * `client/dom.ts`). Another name, so one that spreads its props onto its own element leaves that element's mark be.
 *
 * The transform must run on the source as written (`enforce: 'pre'` under Vite), so lines and columns
 * are the file's. It runs alike on the server and in the browser, so a hydrated page matches its HTML.
 */
import MagicString from 'magic-string';
import { type JSXOpeningElement, parseSync, type Program, Visitor } from 'oxc-parser';

export const ATTRIBUTE = 'data-deictic';
/** The prop a component's tag is marked with. */
export const AT = 'data-deictic-at';
/** Modules that may hold JSX: `.jsx` and `.tsx`, and plain `.js`, as many React projects write theirs. */
export const JSX = /\.[cm]?(?:[jt]sx|js)$/;

/** A module parsed, with JSX read in a `.js` file too, which the parser reads there only when told. */
export const parse = (file: string, code: string) => parseSync(file, code, /\.[cm]?js$/.test(file) ? { lang: 'jsx' } : undefined);

export interface Located {
  code: string;
  map: ReturnType<MagicString['generateMap']>;
}

/** Whether an opening tag is a host element's, `<div>` or `<svg>`, not a component's or a namespaced one. */
export const isHost = (el: JSXOpeningElement) => el.name.type === 'JSXIdentifier' && /^[a-z]/.test(el.name.name);

/**
 * Whether an opening tag is a component's, `<Search>` or `<motion.div>`: not a fragment's, which React lets have no
 * prop but `key` and `children`.
 */
export function isComponent(el: JSXOpeningElement): boolean {
  if (el.name.type === 'JSXIdentifier') return /^[^a-z]/.test(el.name.name) && el.name.name !== 'Fragment';
  return el.name.type === 'JSXMemberExpression' && el.name.property.name !== 'Fragment';
}

/**
 * `code` with every host element marked, `file` being its path from the project's root, and `append`
 * after it (the client's import, in the browser); nothing when there is nothing to mark, or the module
 * doesn't parse, which the framework's own transform reports better.
 */
export function locate(code: string, file: string, append = ''): Located | undefined {
  // No tag, no parse: most `.js` modules have none, and every one of the project's comes through here.
  if (!/<[a-zA-Z_$]/.test(code)) return undefined;
  const { program, errors } = parse(file, code);
  if (errors.length > 0) return undefined;
  return marked(code, file, openingsIn(program), append, true);
}

/** Every opening tag in a module, in its order. */
export function openingsIn(program: Program): JSXOpeningElement[] {
  const elements: JSXOpeningElement[] = [];
  new Visitor({ JSXOpeningElement: (el) => void elements.push(el) }).visit(program);
  return elements;
}

/**
 * `code` with a mark in each of `elements` that is a host element's and has none yet, and `append` after
 * it; nothing with none to mark. With `components`, a component's tag is marked too, with `AT`.
 */
export function marked(code: string, file: string, elements: JSXOpeningElement[], append = '', components = false): Located | undefined {
  const lines = lineStarts(code);
  const s = new MagicString(code);
  const has = (el: JSXOpeningElement, name: string) => el.attributes.some((a) => a.type === 'JSXAttribute' && nameOf(a.name) === name);
  for (const el of elements) {
    const { line, column } = position(lines, el.start);
    if (isHost(el)) {
      if (!has(el, ATTRIBUTE)) s.appendLeft(el.name.end, ` ${ATTRIBUTE}="${file}:${line}:${column}"`);
      continue;
    }
    if (!components || !isComponent(el) || has(el, AT)) continue;
    // Last, after any props spread into it: a component that passes its own props on to another is known by where
    // it's written, as an element is, not by where it's used.
    let end = code[el.end - 2] === '/' ? el.end - 2 : el.end - 1;
    while (/\s/.test(code[end - 1]!)) end--;
    s.appendLeft(end, ` ${AT}="${file}:${line}:${column}"`);
  }
  if (!s.hasChanged()) return undefined;
  if (append !== '') s.append(append);
  // A map's source is read from the module's own folder, so it's the file's name, not its path from the root.
  return { code: s.toString(), map: s.generateMap({ source: file.slice(file.lastIndexOf('/') + 1), hires: 'boundary' }) };
}

const nameOf = (name: { type: string; name?: unknown }) => (name.type === 'JSXIdentifier' ? name.name : undefined);

/** Where each line starts, by offset. */
export function lineStarts(code: string): number[] {
  const starts = [0];
  for (let i = code.indexOf('\n'); i !== -1; i = code.indexOf('\n', i + 1)) starts.push(i + 1);
  return starts;
}

/** An offset's line and column, from 1. */
export function position(lines: number[], offset: number): { line: number; column: number } {
  let lo = 0;
  let hi = lines.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lines[mid]! <= offset) lo = mid;
    else hi = mid - 1;
  }
  return { line: lo + 1, column: offset - lines[lo]! + 1 };
}

/** A line and column's offset, or nothing past the file's end. */
export function offsetOf(lines: number[], line: number, column: number): number | undefined {
  const start = lines[line - 1];
  return start === undefined ? undefined : start + column - 1;
}

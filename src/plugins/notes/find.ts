/**
 * The notes in a module: comments that start with a kind (`TODO`, `FIXME: …`, `NOTE(ana): …`), each about the element
 * written right after it, or else the host element it's inside. What's written after the kind is the note; a line of
 * its own that reads `@key value` is a field of it, running on to the next field or a blank line. Line comments one under
 * another are one note, and comments one after another before an element are each a note about it.
 */
import { type JSXOpeningElement, Visitor } from 'oxc-parser';

import { isHost, lineStarts, openingsIn, parse, position } from '#src/tools/locate.ts';

import type { Note } from './index.ts';

/** A note, and where it is in the file: what removing it takes away, and the element it's about. */
export interface Found extends Note {
  /** What removing it takes away, by UTF-16 offsets: a JSX comment's braces too. */
  start: number;
  end: number;
  /** Where the element's opening tag starts. */
  element: number;
}

/** Every note in a module about a host element, in the file's order; none where it doesn't parse. */
export function notesIn(file: string, code: string, kinds: readonly string[]): Found[] {
  // No kind named anywhere, no parse: most modules have none.
  if (kinds.length === 0 || !kinds.some((kind) => code.includes(kind))) return [];
  const { program, comments, errors } = parse(file, code);
  if (errors.length > 0) return [];
  const openings = openingsIn(program);
  const elements: { start: number; end: number; opening: JSXOpeningElement }[] = [];
  new Visitor({ JSXElement: (el) => void elements.push({ start: el.start, end: el.end, opening: el.openingElement }) }).visit(program);
  const header = new RegExp(`^(${kinds.map(escape).join('|')})(?:\\(([^)]*)\\))?(?=[\\s:(]|$)\\s*:?\\s*(.*)$`, 's');
  const lines = lineStarts(code);
  const found: Found[] = [];
  const sorted = comments.toSorted((a, b) => a.start - b.start);
  for (let i = 0; i < sorted.length; i++) {
    const first = sorted[i]!;
    const said = linesOf(first.type, first.value);
    const head = header.exec(said[0] ?? '');
    if (head === null) continue;
    // Line comments right under it, that start no note of their own, go on with it.
    let last = first;
    while (first.type === 'Line') {
      const next = sorted[i + 1];
      if (next === undefined || next.type !== 'Line' || !/^[ \t]*\r?\n[ \t]*$/.test(code.slice(last.end, next.start))) break;
      const more = linesOf(next.type, next.value);
      if (header.test(more[0] ?? '')) break;
      said.push(...more);
      last = next;
      i++;
    }
    const [, kind = '', by, title = ''] = head;
    // A field runs on to the next field or a blank line, and one given twice says both, a line each.
    const fields: Record<string, string> = {};
    const body: string[] = [];
    let open: string | undefined;
    for (const line of said.slice(1)) {
      const field = /^@([\w-]+)\s*:?\s*(.*)$/.exec(line);
      if (field !== null) {
        open = field[1]!;
        fields[open] = fields[open] === undefined ? field[2]! : `${fields[open]}\n${field[2]!}`;
      } else if (open !== undefined && line.trim() !== '') {
        fields[open] += `\n${line.trim()}`;
      } else {
        open = undefined;
        body.push(line);
      }
    }
    for (const key of Object.keys(fields)) fields[key] = fields[key]!.trim();
    // `{/* TODO */}` in JSX: the braces are the note's too.
    const before = /\{\s*$/.exec(code.slice(0, first.start));
    const after = /^\s*\}/.exec(code.slice(last.end));
    const braced = before !== null && after !== null;
    const start = braced ? before.index : first.start;
    const end = braced ? last.end + after[0].length : last.end;
    const opening = elementOf(code, start, end, openings, elements);
    if (opening === undefined) continue;
    const at = position(lines, first.start);
    const of = position(lines, opening.start);
    found.push({
      id: `${file}:${at.line}:${at.column}`,
      place: `${file}:${of.line}:${of.column}`,
      tag: opening.name.type === 'JSXIdentifier' ? opening.name.name : '',
      kind,
      ...(by === undefined || by.trim() === '' ? {} : { by: by.trim() }),
      text: [title, ...body].join('\n').trim(),
      fields,
      raw: code.slice(first.start, last.end),
      start,
      end,
      element: opening.start,
    });
  }
  return found;
}

/**
 * The host element a note at `start`–`end` is about: the one written next, where only a `return`, a `(` or a fragment's
 * `<>` is between them, or else the innermost one it's inside. A component's tag written next is passed over for the
 * host element around it, as the page has no mark of a component's.
 */
function elementOf(
  code: string,
  start: number,
  end: number,
  openings: JSXOpeningElement[],
  elements: { start: number; end: number; opening: JSXOpeningElement }[],
): JSXOpeningElement | undefined {
  const next = openings.find((el) => el.start >= end);
  if (next !== undefined && isHost(next)) {
    const between = code
      .slice(end, next.start)
      .replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')
      .replace(/\s+/g, '')
      // What another JSX comment between them leaves: a note before it is about the same element.
      .replaceAll('{}', '');
    if (/^(?:return)?\(?(?:<>)?$/.test(between)) return next;
  }
  return elements.findLast((el) => el.start < start && el.end > end && isHost(el.opening))?.opening;
}

/** A comment's lines, as written: a block's `*` margin and the indent gone, and the blank lines it starts with. */
function linesOf(type: 'Line' | 'Block', value: string): string[] {
  const lines = (type === 'Line' ? [value] : value.split(/\r?\n/)).map((line) => line.replace(/^\s*\*?\s?/, '').trimEnd());
  while (lines[0] === '') lines.shift();
  while (lines.at(-1) === '') lines.pop();
  return lines;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * What removing a note takes away: its comment, and its line where nothing else is on it, or the space before it
 * where it ends one.
 */
export function removal(code: string, { start, end }: Pick<Found, 'start' | 'end'>): { start: number; end: number } {
  const lineStart = code.lastIndexOf('\n', start - 1) + 1;
  const newline = code.indexOf('\n', end);
  const lineEnd = newline === -1 ? code.length : newline;
  const alone = code.slice(lineStart, start).trim() === '' && code.slice(end, lineEnd).trim() === '';
  if (alone) return { start: lineStart, end: newline === -1 ? code.length : newline + 1 };
  if (code.slice(end, lineEnd).trim() === '') return { start: start - /[ \t]*$/.exec(code.slice(lineStart, start))![0].length, end };
  return { start, end };
}

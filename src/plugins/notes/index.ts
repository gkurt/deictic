/**
 * `deictic/notes`: notes in the source, shown on the page. A comment that starts with a kind (`// TODO: …`,
 * `{/* FIXME(ana): … *\/}`, `/* NOTE: … *\/`) is a note about the element written right after it, or else the host
 * element it's inside. What follows the kind is what it says; `(…)` after the kind is who or what it's for, and a
 * line of `@key value` under it a field. The kinds are `TODO`, `FIXME`, `BUG`, `HACK`, `XXX`, `NOTE` and `MOCK` (what stands in for the real thing), and the
 * project's own (`kinds`).
 *
 * While a shortcut's keys are held, each element with a note has a badge on its top left corner, in its kind's
 * colour, that opens the Notes tab: what each says, its place to open in the editor, a task to make of it (the Task
 * tab, with the note attached) and Delete, which takes the comment out of the file, into the history: Undo puts it
 * back. Only JSX modules' comments, as the page has their files' marks.
 */
import { statSync } from 'node:fs';

import { definePlugin, Refusal, type Source } from '#src/index.ts';
import { JSX } from '#src/tools/locate.ts';
import { readSource, resolveFile } from '#src/tools/source.ts';

import { type Found, notesIn, removal } from './find.ts';

/** A note, as the page has it. */
export interface Note {
  /** Where its comment starts, `src/App.tsx:11:7`: what tells it from the others. */
  id: string;
  /** The mark of the element it's about, `src/App.tsx:12:7`. */
  place: string;
  /** That element's tag. */
  tag: string;
  /** Its kind, as written: `TODO`. */
  kind: string;
  /** Who or what it's for, in brackets after the kind: `TODO(ana)`, `FIXME(#123)`. */
  by?: string;
  /** What it says: the rest of its first line, and the lines under it that aren't fields. */
  text: string;
  /** Its `@key value` lines. */
  fields: Record<string, string>;
  /** The comment as written, which a removal finds it by. */
  raw: string;
}

/** What the Notes tab shows for an element: its notes, or why they can't be read (the file changed since the page loaded). */
export interface Model {
  notes: Note[];
  problem?: string;
}

/** Takes a note out of the file: the one with that ID and comment, or the one nearest it with the same comment. */
export interface Op {
  remove: Pick<Note, 'id' | 'raw'>;
}

export interface NotesOptions {
  /**
   * The project's own kinds, each with its colour (a CSS colour), beside the well-known ones, or `false` to leave
   * one of those out: `{ PERF: '#f472b6', XXX: false }`. A kind is matched as written, at a comment's start.
   */
  kinds?: Record<string, string | false>;
}

/** The well-known kinds, and their colours. */
export const KINDS: Readonly<Record<string, string>> = {
  TODO: '#60a5fa',
  FIXME: '#f87171',
  BUG: '#f87171',
  HACK: '#fbbf24',
  XXX: '#fbbf24',
  NOTE: '#c084fc',
  MOCK: '#2dd4bf',
};

/** What the page half gets: each kind's colour. */
export interface ClientOptions {
  kinds: Record<string, string>;
}

/** How many files the page may ask about at once: a page's marks name a few dozen. */
const FILES = 500;

export function notes(options: NotesOptions = {}) {
  const kinds: Record<string, string> = {};
  for (const [kind, color] of Object.entries({ ...KINDS, ...options.kinds })) if (color !== false) kinds[kind] = color;
  const names = Object.keys(kinds);
  let root = process.cwd();
  // Each file's notes, while it's as it was read.
  const cache = new Map<string, { mtime: number; notes: Found[] }>();
  const fileNotes = (file: string): Found[] => {
    const path = resolveFile(root, file);
    const mtime = statSync(path).mtimeMs;
    const kept = cache.get(file);
    if (kept?.mtime === mtime) return kept.notes;
    const found = notesIn(file, readSource(root, file), names);
    cache.set(file, { mtime, notes: found });
    return found;
  };
  /** The element's notes, as the file is now. */
  const notesOf = (source: Source | Refusal): Found[] => {
    if (source instanceof Refusal) throw source;
    if (!JSX.test(source.file)) return [];
    return notesIn(source.file, source.code, names).filter((n) => n.element === source.element.start);
  };
  const shown = ({ start: _, end: __, element: ___, ...note }: Found): Note => note;

  return definePlugin<Model, Op>({
    name: 'notes',
    client: 'deictic/notes/client',
    clientOptions: { kinds } satisfies ClientOptions,
    setup: (context) => {
      root = context.root;
    },
    routes: {
      // The notes in the files the page's marks name: what its badges show.
      page: async (request) => {
        const body = (await request.json().catch(() => ({}))) as { files?: unknown };
        const files = Array.isArray(body.files) ? body.files.filter((f): f is string => typeof f === 'string' && JSX.test(f)) : [];
        const found = [...new Set(files)].slice(0, FILES).flatMap((file) => {
          try {
            return fileNotes(file).map(shown);
          } catch {
            // One moved, or outside the project: nothing to show of it.
            return [];
          }
        });
        return Response.json({ notes: found });
      },
    },
    // Not refused where the element isn't found: read again after a note above it went, it's a line up, and that's
    // no reason to fail the removal that was just made.
    read: (source) => (source instanceof Refusal ? { notes: [], problem: source.message } : { notes: notesOf(source).map(shown) }),
    apply: (source, target, op) => {
      if (source instanceof Refusal) throw source;
      if (typeof op.remove?.raw !== 'string') throw new Refusal('say which note to remove');
      const same = notesOf(source).filter((n) => n.raw === op.remove.raw);
      if (same.length === 0)
        throw new Refusal(`that note isn't on <${target.tag}> at ${target.loc.file}:${target.loc.line} any more: reload the page`);
      const note = same.find((n) => n.id === op.remove.id) ?? same[0]!;
      return [{ ...removal(source.code, note), text: '' }];
    },
    describe: (op, before) => {
      const note = before.notes.find((n) => n.id === op.remove.id) ?? before.notes.find((n) => n.raw === op.remove.raw);
      return note === undefined ? 'remove a note' : `remove ${note.kind} "${clip(note.text.split('\n', 1)[0]!, 60)}"`;
    },
  });
}

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);

export default notes;

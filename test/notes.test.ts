import { expect, test } from 'bun:test';

import { notesIn } from '#src/plugins/notes/find.ts';
import { notes } from '#src/plugins/notes/index.ts';
import { notedLine } from '#src/plugins/tasks/index.ts';
import { endpoints, redirect } from '#src/tools/endpoints.ts';

import { project } from './fixture.ts';

const ORIGIN = 'http://localhost:5173';
const KINDS = ['TODO', 'FIXME', 'NOTE'];

const APP = `export function App({ open }) {
  // TODO: this is about nothing on the page
  const x = 1;
  return (
    // FIXME(ana): the gap is too wide
    // on small screens
    // @issue #12
    <main>
      {/* TODO: say who it's for */}
      <h1>Hi</h1>
      <Card />
      {/* NOTE: about a component, so main's */}
      <Card />
      <p>
        text {/* TODO not a note of the next element's */}
      </p>
      {/**
        * TODO(#3): a block
        * of two lines
        */}
      <ul className="x" />
      <section>
        {/* TODO: inside it */}
      </section>
      {/* todo: lowercase isn't one */}
      <i />
    </main>
  );
}
`;

test('finds each note and the element it is about', () => {
  const found = notesIn('src/App.tsx', APP, KINDS);
  const said = found.map(({ kind, by, text, fields, tag, place }) => ({ kind, by, text, fields, tag, place }));
  expect(said).toEqual([
    {
      kind: 'FIXME',
      by: 'ana',
      text: 'the gap is too wide\non small screens',
      fields: { issue: '#12' },
      tag: 'main',
      place: 'src/App.tsx:8:5',
    },
    { kind: 'TODO', by: undefined, text: "say who it's for", fields: {}, tag: 'h1', place: 'src/App.tsx:10:7' },
    { kind: 'NOTE', by: undefined, text: "about a component, so main's", fields: {}, tag: 'main', place: 'src/App.tsx:8:5' },
    { kind: 'TODO', by: undefined, text: "not a note of the next element's", fields: {}, tag: 'p', place: 'src/App.tsx:14:7' },
    { kind: 'TODO', by: '#3', text: 'a block\nof two lines', fields: {}, tag: 'ul', place: 'src/App.tsx:21:7' },
    { kind: 'TODO', by: undefined, text: 'inside it', fields: {}, tag: 'section', place: 'src/App.tsx:22:7' },
  ]);
  expect(found[0]!.id).toBe('src/App.tsx:5:5');
  expect(notedLine(found[0]!)).toBe('FIXME(ana) src/App.tsx:5: the gap is too wide');
});

test('a field runs on to the next field or a blank line, and one given twice says both', () => {
  const code = `export const A = () => (
  <div>
    {/*
      TODO: wire the card up
      @needs the plans endpoint
        and the user's seat count
      @needs a loading state
      @rule prices are per month

      Then drop the mock.
    */}
    <article />
  </div>
);
`;
  const [note] = notesIn('src/A.tsx', code, KINDS);
  expect(note!.fields).toEqual({ needs: "the plans endpoint\nand the user's seat count\na loading state", rule: 'prices are per month' });
  expect(note!.text).toBe('wire the card up\n\nThen drop the mock.');
});

test('comments one after another before an element are each about it', () => {
  const code = `export const A = () => (
  <div>
    {/* TODO: the first */}
    {/* NOTE: the second */}
    <article />
  </div>
);
`;
  expect(notesIn('src/A.tsx', code, KINDS).map((n) => [n.kind, n.tag])).toEqual([
    ['TODO', 'article'],
    ['NOTE', 'article'],
  ]);
});

test('finds none in a module without a kind, or that does not parse', () => {
  expect(notesIn('src/A.tsx', 'export const A = () => <div />;', KINDS)).toEqual([]);
  expect(notesIn('src/A.tsx', '// TODO: x\n<div', KINDS)).toEqual([]);
});

function setup() {
  const p = project({ 'src/App.tsx': APP });
  const handle = endpoints({ root: p.root, plugins: [notes()], open: (path) => redirect(`/__open?${path}`) });
  const post = async (route: string, body: unknown) =>
    (await handle(
      new Request(`${ORIGIN}/__deictic/${route}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN },
        body: JSON.stringify(body),
      }),
    ))!.json() as Promise<Record<string, unknown>>;
  return { p, post };
}

test("reads an element's notes, and the page's by its files", async () => {
  const { p, post } = setup();
  const { model } = (await post('read', { plugin: 'notes', target: p.target('src/App.tsx', 'h1') })) as {
    model: { notes: { text: string }[] };
  };
  expect(model.notes.map((n) => n.text)).toEqual(["say who it's for"]);
  const page = (await post('plugins/notes/page', { files: ['src/App.tsx', '../outside.tsx', 'src/gone.tsx'] })) as { notes: unknown[] };
  expect(page.notes).toHaveLength(6);
});

test('removes a note, its line with it, and undo puts it back', async () => {
  const { p, post } = setup();
  const target = p.target('src/App.tsx', 'main');
  const { model } = (await post('read', { plugin: 'notes', target })) as { model: { notes: { id: string; raw: string }[] } };
  const fixme = model.notes[0]!;
  const applied = (await post('apply', { plugin: 'notes', target, op: { remove: { id: fixme.id, raw: fixme.raw } } })) as {
    model: { notes: unknown[] };
    change: { label: string };
  };
  expect(applied.change.label).toBe('notes src/App.tsx:8: remove FIXME "the gap is too wide"');
  expect(p.read('src/App.tsx')).toContain('  return (\n    <main>\n');
  // Read again where the element was, which is now a line of another's: the page's to read again, as it does once
  // the bundler has the file.
  expect(applied.model.notes).toEqual([]);

  // Gone now: said, not removed again.
  const again = await post('apply', {
    plugin: 'notes',
    target: p.target('src/App.tsx', 'main'),
    op: { remove: { id: fixme.id, raw: fixme.raw } },
  });
  expect(String(again.problem)).toContain("that note isn't on <main>");

  await post('undo', {});
  expect(p.read('src/App.tsx')).toBe(APP);
});

test('removes a JSX comment with its braces, and one at a line’s end with the space before it', async () => {
  const { p, post } = setup();
  const remove = async (tag: string) => {
    const target = p.target('src/App.tsx', tag);
    const { model } = (await post('read', { plugin: 'notes', target })) as { model: { notes: { id: string; raw: string }[] } };
    const [note] = model.notes;
    await post('apply', { plugin: 'notes', target, op: { remove: { id: note!.id, raw: note!.raw } } });
  };
  await remove('h1');
  expect(p.read('src/App.tsx')).toContain('    <main>\n      <h1>Hi</h1>');
  await remove('p');
  expect(p.read('src/App.tsx')).toContain('        text\n      </p>');
});

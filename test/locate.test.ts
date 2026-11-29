import { expect, test } from 'bun:test';

import { locate } from '#src/tools/locate.ts';

test('marks host elements with where their tag starts, and components with a prop of another name', () => {
  const code = [
    'export function App() {',
    '  return (',
    '    <main>',
    '      <Card title="x" />',
    '      <h1 className="a">Hi</h1>',
    '    </main>',
    '  );',
    '}',
  ].join('\n');
  expect(locate(code, 'src/App.tsx')?.code).toBe(
    [
      'export function App() {',
      '  return (',
      '    <main data-deictic="src/App.tsx:3:5">',
      '      <Card title="x" data-deictic-at="src/App.tsx:4:7" />',
      '      <h1 data-deictic="src/App.tsx:5:7" className="a">Hi</h1>',
      '    </main>',
      '  );',
      '}',
    ].join('\n'),
  );
});

test("maps back to the file, named from the module's own folder", () => {
  expect(locate('const a = <b />;', 'src/App.tsx')?.map.sources).toEqual(['App.tsx']);
});

test('appends after the code, and leaves a module with nothing to mark or that does not parse', () => {
  expect(locate('const a = <b />;', 'x.tsx', '\nimport "c";')?.code).toBe('const a = <b data-deictic="x.tsx:1:11" />;\nimport "c";');
  expect(locate('const a = <></>;', 'x.tsx')).toBeUndefined();
  expect(locate('const a = <b>;', 'x.tsx')).toBeUndefined();
});

test('keeps a mark the source already has, and skips fragments and namespaced tags', () => {
  expect(locate('<div data-deictic="kept" />', 'x.jsx')).toBeUndefined();
  expect(locate('<B data-deictic-at="kept" />', 'x.jsx')).toBeUndefined();
  expect(locate('<>{<Fragment key="a" />}{<React.Fragment />}{<svg:rect />}</>', 'x.jsx')).toBeUndefined();
});

test("marks a component's tag last, after what's spread into it, and a member's too", () => {
  expect(locate('<B {...props} />', 'x.jsx')?.code).toBe('<B {...props} data-deictic-at="x.jsx:1:1" />');
  expect(locate('<B a="1">x</B>', 'x.jsx')?.code).toBe('<B a="1" data-deictic-at="x.jsx:1:1">x</B>');
  expect(locate('<motion.div/>', 'x.jsx')?.code).toBe('<motion.div data-deictic-at="x.jsx:1:1"/>');
  expect(locate('<List<Item> items={a} />', 'x.tsx')?.code).toBe('<List<Item> items={a} data-deictic-at="x.tsx:1:1" />');
});

test('counts columns in UTF-16, as the browser and the parser do', () => {
  expect(locate('const s = "😀"; const a = <i />;', 'x.tsx')?.code).toContain('x.tsx:1:27');
});

test('reads JSX in a plain .js module, and never parses one with no tag in it', () => {
  expect(locate('export const a = <b />;', 'x.js')?.code).toBe('export const a = <b data-deictic="x.js:1:18" />;');
  expect(locate('export const a = 1 < 2;', 'x.js')).toBeUndefined();
  // A type parameter is JSX's opening tag in `.js`, which doesn't parse: left as it is.
  expect(locate('const a = <T,>(b: T) => b;', 'x.mjs')).toBeUndefined();
});

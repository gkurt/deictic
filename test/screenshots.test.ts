import { afterAll, expect, test } from 'bun:test';

import { board } from '@vercel/board';
import { local } from '@vercel/board/backend-local';

import { dom, screenshots } from '#src/plugins/screenshots/index.ts';
import { type Model, tasks, type Thread } from '#src/plugins/tasks/index.ts';
import { endpoints, redirect } from '#src/tools/endpoints.ts';
import { clientModule } from '#src/vite.ts';

import { project, quietTasks } from './fixture.ts';

const ORIGIN = 'http://localhost:5173';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
const backend = local({ memory: true });
const team = board({ backend });
afterAll(() => backend.close());
quietTasks();

function setup(options: Parameters<typeof screenshots>[0] = {}) {
  const p = project({ 'src/App.tsx': 'export const App = () => <h1>Pricing</h1>;\n' });
  const handle = endpoints({
    root: p.root,
    plugins: [screenshots(options), tasks({ board: team, channel: 'shots' })],
    open: () => redirect('/'),
  });
  const ask = (path: string, init: Omit<RequestInit, 'headers'> & { headers?: Record<string, string> } = {}) =>
    handle(new Request(`${ORIGIN}/__deictic/${path}`, { ...init, headers: { origin: ORIGIN, ...init.headers } })).then((r) => r!);
  const add = async (body: BodyInit = PNG, type = 'image/png') => {
    const res = await ask('plugins/screenshots/add', { method: 'POST', headers: { 'content-type': type }, body });
    return { status: res.status, ...((await res.json()) as { id?: string; problem?: string }) };
  };
  return { p, ask, add };
}

test('keeps a PNG the page sends, and serves it back', async () => {
  const { ask, add } = setup();
  const { id } = await add();
  expect(id).toMatch(/^[a-z0-9]+-[a-z0-9]+$/);
  const shot = await ask(`plugins/screenshots/shot/${id}`);
  expect(shot.headers.get('content-type')).toBe('image/png');
  expect(new Uint8Array(await shot.arrayBuffer())).toEqual(PNG);
  expect((await ask('plugins/screenshots/shot/nope')).status).toBe(404);
  expect((await ask('plugins/screenshots/shot/..%2f..%2fpackage')).status).toBe(404);
});

test('takes only PNGs, and keeps the latest few', async () => {
  const { add, ask } = setup({ keep: 2 });
  expect(await add('<svg/>', 'image/svg+xml')).toMatchObject({ status: 415, problem: 'send the shot as image/png' });
  const [first, second, third] = [await add(), await add(), await add()];
  expect((await ask(`plugins/screenshots/shot/${first.id}`)).status).toBe(404);
  expect((await ask(`plugins/screenshots/shot/${second.id}`)).status).toBe(200);
  expect((await ask(`plugins/screenshots/shot/${third.id}`)).status).toBe(200);
});

test('a task attaches the shot it names, and leaves out one no longer kept', async () => {
  const { p, ask, add } = setup();
  const { id } = await add();
  const post = (body: unknown) =>
    ask('apply', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(
      async (r) => (await r.json()) as { model: Model; problem?: string },
    );
  const op = { text: 'Too tight', page: `${ORIGIN}/`, viewport: { width: 800, height: 600 }, count: 1 };
  const target = p.target('src/App.tsx', 'h1');

  const { model } = await post({
    plugin: 'tasks',
    target,
    op: {
      ...op,
      screenshots: [{ id, box: { x: 10.4, y: 20, width: 300, height: 24 } }],
      annotations: { count: 2, notes: ['Make it red'] },
    },
  });
  const { message } = await team.thread(model.tasks[0]!.id);
  // What's attached and drawn is labels, numbered from 1; the text is what was typed.
  expect(message.labels).toMatchObject({
    'deictic.screenshot.1.position': '10,20',
    'deictic.screenshot.1.size': '300x24',
    'deictic.note.1': 'Make it red',
  });
  expect(message.text).toBe('Too tight');
  expect(message.attachments).toEqual([expect.objectContaining({ name: `${id}.png`, type: 'image/png', size: PNG.length })]);

  const box = { x: 0, y: 0, width: 1, height: 1 };
  // The outline is in the picture, not the words.
  const outlined = await post({ plugin: 'tasks', target, op: { ...op, screenshots: [{ id, box, outlined: true }] } });
  expect((await team.thread(outlined.model.tasks.at(-1)!.id)).message.text).toBe('Too tight');
  // With no words, the task is named by what's attached; with nothing attached either, it's refused.
  const wordless = await post({ plugin: 'tasks', target, op: { ...op, text: ' ', screenshots: [{ id, box }] } });
  expect(wordless.model.tasks.map((t) => t.title)).toContain('See the screenshot');
  expect((await post({ plugin: 'tasks', target, op: { ...op, text: ' ' } })).problem).toBe('say what should change first');
  // One no longer kept is left out, and the task says so, as the panel does.
  const shots = [
    { id, box },
    { id: 'gone-123', box },
  ];
  const partly = await post({ plugin: 'tasks', target, op: { ...op, screenshots: shots } });
  const sent = partly.model.tasks.at(-1)!;
  expect(sent.dropped).toBe('a screenshot');
  const kept = (await team.thread(sent.id)).message;
  expect(kept.labels['deictic.dropped.1']).toBe('screenshot');
  expect(kept.text).toBe('Too tight');
  expect(kept.attachments.filter((a) => a.type === 'image/png')).toHaveLength(1);
  // With nothing else to say what should change, it's refused.
  const none = [
    { id: 'gone-1', box },
    { id: 'gone-2', box },
  ];
  expect((await post({ plugin: 'tasks', target, op: { ...op, text: ' ', screenshots: none } })).problem).toBe(
    "2 screenshots aren't kept any more: attach again, or say what should change",
  );
});

test('a task goes without a shot too big for its board, and says which', async () => {
  const { p, ask, add } = setup();
  const big = new Uint8Array(4 * 1024 * 1024 + 1);
  big.set(PNG);
  const [small, large] = [await add(), await add(big)];
  const send = async (path: string, body: unknown) => {
    const res = await ask(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return (await res.json()) as { model: Model; problem?: string } & Thread;
  };
  const op = { page: `${ORIGIN}/`, viewport: { width: 800, height: 600 }, count: 1 };
  const box = { x: 5, y: 6, width: 7, height: 8 };
  const shots = [{ id: large.id }, { id: 'gone-123' }, { id: small.id, box }];
  const apply = (more: object) => send('apply', { plugin: 'tasks', target: p.target('src/App.tsx', 'h1'), op: { ...op, ...more } });

  const { model } = await apply({ text: 'Too tight', screenshots: shots });
  const task = model.tasks.at(-1)!;
  expect(task).toMatchObject({ large: 'a screenshot', dropped: 'a screenshot' });
  const { message } = await team.thread(task.id);
  expect(message.attachments.map((a) => a.name)).toEqual([`${small.id}.png`]);
  // Numbered by what's attached: the first PNG there is the small one.
  expect(message.labels).toMatchObject({
    'deictic.large.1': `screenshot ${large.id} (4.0 MB)`,
    'deictic.dropped.1': 'screenshot',
    'deictic.screenshot.1.position': '5,6',
  });

  // With no words it still goes, as the shot is kept here.
  const wordless = await apply({ text: '', screenshots: [{ id: large.id }] });
  expect(wordless.problem).toBeUndefined();
  expect(wordless.model.tasks.at(-1)).toMatchObject({ title: 'See the screenshot', large: 'a screenshot' });

  const thread = await send(`plugins/tasks/reply/${task.id}`, { text: 'Like this', screenshots: [{ id: large.id }] });
  expect(thread.replies.at(-1)).toMatchObject({ text: 'Like this', files: [], large: 'a screenshot' });
});

test('loads its renderer in the page, rrweb() by default, with the masking by rrweb’s names and defaults', () => {
  const code = clientModule([screenshots({ maskAllInputs: true, blockSelector: '[data-private]' })], '/');
  expect(code).toContain('import p0 from "deictic/screenshots/rrweb";');
  expect(code).toContain(
    `{ plugin: p0, ...{"options":{"masking":{"blockClass":"rr-block","blockSelector":"[data-private]","maskTextClass":"rr-mask","maskAllInputs":true}}} }`,
  );
  expect(clientModule([screenshots({ renderer: dom() })], '/')).toContain('import p0 from "deictic/screenshots/dom";');
});

test("hands what a renderer's page half sends to its render, and keeps the PNG it makes", async () => {
  const seen: unknown[] = [];
  const renderer = {
    client: 'my/renderer',
    clientOptions: { quality: 'high' },
    render: async (input: unknown) => (seen.push(input), PNG),
  };
  const { ask, add } = setup({ renderer });
  const { id } = await add(JSON.stringify({ snapshot: 1 }), 'application/json');
  expect(seen).toEqual([{ snapshot: 1 }]);
  expect(new Uint8Array(await (await ask(`plugins/screenshots/shot/${id}`)).arrayBuffer())).toEqual(PNG);
  // What it can't render, the page hears.
  renderer.render = async () => {
    throw new Error('no browser here');
  };
  expect(await add('{}', 'application/json')).toMatchObject({ status: 500, problem: 'no browser here' });
});

test('takes a PNG and nothing else from a renderer without render', async () => {
  const { add } = setup({ renderer: dom() });
  expect(await add('{}', 'application/json')).toMatchObject({ status: 415, problem: 'send the shot as image/png' });
});

test('a task attaches each shot, labelling where the element is in the one taken of it, the spot and the notes drawn', async () => {
  const { p, ask, add } = setup();
  const [one, two] = [await add(), await add()];
  const res = await ask('apply', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      plugin: 'tasks',
      target: p.target('src/App.tsx', 'h1'),
      op: {
        text: 'Too tight',
        page: `${ORIGIN}/`,
        viewport: { width: 800, height: 600 },
        point: { x: 12.4, y: -3 },
        count: 1,
        // The first is the window's, drawn on since: it says nothing of the element, and has notes of its own.
        screenshots: [
          { id: one.id, marks: { count: 2, notes: ['On the shot'] } },
          { id: two.id, box: { x: 0, y: 0, width: 300, height: 24 }, outlined: true },
        ],
        annotations: { count: 3, notes: ['Too close', 'Two\nlines'] },
      },
    }),
  });
  const { model } = (await res.json()) as { model: Model };
  const task = model.tasks.at(-1)!;
  // The spot it's about, as the page reads it back: a pin goes there.
  expect(task.point).toEqual({ x: 12, y: -3 });
  const { message } = await team.thread(task.id);
  expect(message.text).toBe('Too tight');
  // The Nth PNG attached is `deictic.screenshot.N`'s.
  expect(message.labels).toMatchObject({
    'deictic.point': '12,-3',
    'deictic.screenshot.1.note.1': 'On the shot',
    'deictic.screenshot.2.position': '0,0',
    'deictic.screenshot.2.size': '300x24',
    'deictic.note.1': 'Too close',
    // A board takes no control characters in a label.
    'deictic.note.2': 'Two lines',
  });
  expect(message.labels['deictic.screenshot.1.position']).toBeUndefined();
  expect(message.labels['deictic.screenshot.2.note.1']).toBeUndefined();
  expect(message.attachments?.map((a) => a.name)).toEqual([`${one.id}.png`, `${two.id}.png`]);
});

test("shows a task's files and a reply's, and attaches a shot to a reply", async () => {
  const { p, ask, add } = setup();
  const json = (path: string, body: unknown) =>
    ask(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(
      async (res) => (await res.json()) as Thread & { model: Model; problem?: string },
    );
  const shot = await add();
  const page = { page: `${ORIGIN}/`, viewport: { width: 800, height: 600 }, count: 1 };
  const { model } = await json('apply', {
    plugin: 'tasks',
    target: p.target('src/App.tsx', 'h1'),
    op: { text: 'Too tight', ...page, screenshots: [{ id: shot.id }], html: '<h1>Pricing</h1>' },
  });
  const id = model.tasks.at(-1)!.id;
  const reply = await add();
  const thread = await json(`plugins/tasks/reply/${id}`, {
    text: ' ',
    screenshots: [{ id: reply.id, marks: { count: 1, notes: ['Here'] } }],
  });
  expect(thread.files.map((f) => [f.name, f.type])).toEqual([
    [`${shot.id}.png`, 'image/png'],
    ['element.html', 'text/html'],
  ]);
  // Nothing typed: the reply says what's attached, and what the shot's notes say as labels, as a task does.
  expect(thread.replies.map((r) => [r.text, r.files.map((f) => f.name)])).toEqual([['See the screenshot', [`${reply.id}.png`]]]);
  expect((await team.thread(id)).replies[0]!.labels['deictic.screenshot.1.note.1']).toBe('Here');

  // A picture as it is; HTML as its text, escaped, so it's read on the dev server's origin, never run.
  const png = await ask(`plugins/tasks/file/${id}/${thread.replies[0]!.files[0]!.id}`);
  expect(png.headers.get('content-type')).toBe('image/png');
  expect(new Uint8Array(await png.arrayBuffer())).toEqual(PNG);
  const html = await ask(`plugins/tasks/file/${id}/${thread.files[1]!.id}`);
  expect(html.headers.get('content-security-policy')).toStartWith("sandbox; default-src 'none'");
  const text = await html.text();
  expect(text).toContain('<body>&lt;h1&gt;Pricing&lt;/h1&gt;');
  expect(text).not.toContain('<h1>');
  // Only a file of the task's own.
  const other = await json('apply', { plugin: 'tasks', target: p.target('src/App.tsx', 'h1'), op: { text: 'Another', ...page } });
  const res = await ask(`plugins/tasks/file/${other.model.tasks.at(-1)!.id}/${thread.files[0]!.id}`);
  expect(((await res.json()) as { problem: string }).problem).toMatch(/has no file/);
});

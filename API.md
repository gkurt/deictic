# API

Setup for each bundler, the options, and how to write a plugin. The [README](README.md) has the short version. The
types are the full reference: every option is documented where it's declared.

- [Bundlers](#bundlers)
- [Options](#options)
- [Tasks](#tasks)
- [Screenshots, recordings and voice](#screenshots-recordings-and-voice)
- [Notes](#notes)
- [Tailwind](#tailwind)
- [Standalone](#standalone)
- [Events](#events)
- [Writing a plugin](#writing-a-plugin)
- [How it works](#how-it-works)

## Bundlers

`npx deictic init` sets a project up: it installs deictic and what its plugins use with the project's package manager,
adds it to the bundler's config, and offers the agent skill (`--dry-run`, `--no-install`, `--skill`, `--no-skill`).
For Bun it writes `deictic.plugin.ts`, names it in `bunfig.toml` and spreads its routes into `Bun.serve`'s, where a
server of the project's has Bun bundle an HTML page (a Bun project that runs Vite or Next.js is theirs). This is what
it adds, and what to add by hand where it can't (a config it can't read). Every integration takes the same options
and runs in the dev server only. deictic goes first among the plugins: one before it that changes a module would have
the page point at that plugin's code, not the file.

`deictic/setup` is how `init` edits a config, for another tool's own setup: `addToConfig(file, code, entry)` adds
`entry.imports` after the config's and `entry.value` to its `list`, first or, with `last`, after the rest, or passes the
whole config to `wrap`. It answers nothing where it can't tell where, so the tool can print its snippet instead.

```ts
// Vite, and anything on it (React Router, TanStack Start…): vite.config.ts
import { deictic } from 'deictic/vite';
export default defineConfig({ plugins: [deictic({ plugins: deicticRecommended() }), react()] });

// Next.js (`next dev`, Turbopack or webpack): next.config.ts
import { withDeictic } from 'deictic/next';
export default withDeictic(nextConfig, { plugins: deicticRecommended() });

// webpack 5, Rspack (`launch-editor` opens files in your editor)
import { DeicticPlugin } from 'deictic/webpack';
export default { plugins: [new DeicticPlugin({ plugins: deicticRecommended() })] };

// Astro: astro.config.ts
import { deictic } from 'deictic/astro';
export default defineConfig({ integrations: [deictic({ plugins: deicticRecommended() })] });
```

Astro marks `.astro` components with Astro 7 or later, and JSX islands with any version.

Bun (`Bun.serve` with HTML imports) takes one module for both the bundler plugin and the routes:

```ts
// deictic.plugin.ts
import { deictic } from 'deictic/bun';
export default deictic({ plugins: deicticRecommended() });
```

```toml
# bunfig.toml
[serve.static]
plugins = ["./deictic.plugin.ts"]
```

```ts
// server.ts
import tools from './deictic.plugin.ts';
Bun.serve({ routes: { ...tools.routes, '/*': index } });
```

React Native isn't supported: there's no DOM to point at.

## Options

```ts
deictic({
  shortcut: { modifiers: ['Control', 'Shift'] }, // instead of Alt; `false` for none
  plugins: deicticRecommended({
    tasks: { channel: 'ui', project: 'storefront', labels: { team: 'web' } },
    screenshots: { maskAllInputs: true },
    voice: false,
  }),
});
```

| Option     | What it is                                                                                                                 |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| `plugins`  | The plugins to load. None by default.                                                                                      |
| `shortcut` | `{ modifiers, button }`: held to point, pressed to open. Alt and the left button by default.                               |
| `defaults` | For a package that adds deictic with its own plugin: these options give way to the app's.                                  |
| `webmcp`   | The plugins' tools for an agent driving the browser ([WebMCP](#webmcp)): `true`, or `{ write: true }`. Off by default.     |
| `glow`     | A glow around what's lit: the ring, the element's shadow, the line to the popup, the popup, the task pins. Off by default. |

A build may have deictic more than once: the app's, and one a package adds with its own plugin, as prosebook's
integrations add its copy inspector. They become one: every plugin, each name once, and every other option from the
first that sets it. One given with `defaults: true` comes after the app's, so the app's shortcut and its own plugin
of the same name win; two others that set an option two ways stop the dev server.

The button is `'left'`, `'middle'` or `'right'`: `shortcut: { modifiers: ['Alt'], button: 'right' }` opens on Alt
and a right-click, which the browser's own menu then doesn't answer. A plugin's own `shortcut` is the same, for its
tab: while its keys are held, the element's caption names that tab.

While the keys are held the page dims around the element pointed at, which stays lit. Its caption says what it is: with React in development, the component whose JSX has it, `<Plan>
<li>`, or the component alone, `<Badge>`, for the only element one writes; otherwise its tag. The popup opens beside it, tied to it by a line, and the page gets its light back once the
pointer has been out on it a moment. Nothing of it takes the pointer from the page. What's under the pointer, the element itself or
something inside it that none of the project's files wrote (a library's, which the caption names after `›`), has a green
drop shadow too, which follows what it draws (its corners, a picture's shape, the text of one with no background), so
it's plain which element it is where the light around it could as well be its parent's. It's an animation on the
element, not a style or an attribute, and is in no screenshot or recording; an element whose children a filter would
move (fixed ones, or absolute ones placed in something outside it) has an edge drawn on its box instead.

Turn the wheel while the keys are held to step through the elements at the pointer: up towards the back (what's
behind the frontmost one, and the elements around each), down towards the front again. The caption says where it is
(`↕ 2/5`), a press opens the popup on that one, and moving the pointer on goes back to what's under it. The page
doesn't scroll meanwhile.

Drag with the keys held to box part of the page: the nearest marked element that holds the whole box is lit as you
drag, and letting go opens the popup on it, lit around the box, which its tab gets as `context.at` with a `width` and
`height`. A box that's most of the element is the element. With deictic's own shortcut it opens at a tab that takes an
area (`areas: true` on the page half: the Task tab) where the one used last doesn't; let go of the keys first, or press
Esc, and it opens nothing.

The tasks are on the page, too. While the keys are held, and while the Task tab is open, every element with a task
still to do has a pin on its corner: how many, in the colour of the furthest along, with a dot where one has
something unread. A pin under the pointer reads its tasks, and a click opens them in the drawer.

### The drawer

While the keys are held, the drawer shows on the window's right (its left, with the tool panel docked on the right):
what there is for the page. It goes a moment after the keys are let go, unless the pointer is on it or a task is open
in it. The button in its corner folds it away to a pill that counts what's in it (what's unread, in green, where
there's some); press the pill to open it again. It stays folded until then, or until a task opens in it.

- **Tasks**: every task of the channel still to do, oldest first, each with its state, who holds it, the element
  it's about and how many replies it has; the latest finished (completed or failed) are folded under them. A task of
  another page says which. The pointer on a task lights its element on the page, and the
  pins are up while it's on the tasks, the task's own with its card.
- A task opens in the drawer: its state, its words, what it has attached, what it came to, and its thread, each
  reply with what it attached. A file opens in the lightbox: a screenshot, a recording's replay, a voice note, an
  element's HTML as text. **Edit** changes the words and **Delete** cancels it, twice pressed, for a task no one has
  claimed. The composer under the thread replies on the board, so an agent that asked is answered from the page: it's
  the Task tab's, with a screenshot, a drawing, a recording, a voice note and what the tool panel made to attach.
  The element is outlined while the task is open, and a press on its name scrolls to it. `Esc`, or the arrow back, is
  the list again. What's typed in a reply waits there while you look elsewhere.
- **Archive** puts a finished task away, and **Archive all**, under the finished ones, all of them: out of the drawer
  until something happens to one (a reply). It's kept in the browser.
- **Unread**: a task an agent answered, blocked, completed or failed since you last opened it has a dot, in the
  list and on its pin, and the heading counts them; in the thread the replies that are new are outlined. It's kept
  in the browser, and a browser's first look counts everything as read.
- **Screenshots, recordings, voice notes**: what the tools made that no task has taken yet, a row each: it opens,
  and its × drops it.

### The tool panel

While the keys are held, a bar of the plugins' tools shows at the bottom of the window. It goes a moment after
they're let go, unless it's in use: a tool has the page, a recording or the mic is on, or the pointer is on it. Its
grip drags it to any edge of the window, where it stays. Each tool is an icon, its tooltip its name and its key. The
keys work while the shortcut's are held, and while a tool has the page:

| Key                                | Tool                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------- |
| `V`, `Esc`                         | The pointer: the page is the page's again                                 |
| `M`, `A`, `B`, `N`                 | Box, arrow, pen and note, drawn on the page (annotations)                 |
| `Ctrl+Z` (`⌘Z`), `Shift+Backspace` | Takes the last mark back, or all of them                                  |
| `S`                                | A screenshot of the window, with what's drawn on it (screenshots)         |
| `R`, `Shift+R`                     | Starts a recording, and stops it; discards it (recordings)                |
| `K`                                | The mic: a voice note, or a recording's voice (voice)                     |
| `P`                                | While a recording goes, whether React's commits go in it (react)          |
| `T`                                | A task about a point: the next press on the page opens the Task tab there |

A recording, the mic and a drawing tool keep the panel up: stop them (`R`, `K`, `Esc`) and it goes with the keys.
While a recording goes, Screenshot, the mic and Task step aside for its own controls: its time, its mic, React
(where [React state](#react-state) is loaded), Stop and Discard.
What the tools make (shots, recordings, voice notes) waits for the next task, whichever element it's about: the Task
tool counts them, and the Task tab lists each as a chip, to open or to leave out, and the drawer has them meanwhile. Marks stay on the
page until a task takes them.

A task about a point is pinned on that point, not on an element's corner, and a shot taken as it goes has the point
circled. It still names an element, the marked one under the point or the nearest to it, for its file and line.

`deicticRecommended()`, from `deictic/recommended`, is tasks, screenshots, annotations, recordings and voice, and logs and
network, which put the page's console and its requests in a recording, and, where the project has React,
[React state](#react-state). Each takes its options under its name, and `false` leaves it out
(`deicticRecommended({ logs: false, react: false })`). Other plugins, your own included, go beside it:
`plugins: [...deicticRecommended(), notes()]`. It was `recommended()`. Each plugin is also its own import (`deictic/tasks`, `deictic/screenshots`…),
to pick them one by one.

What a project keeps (the history, shots, recordings, voice notes) is in `.deictic/`, which ignores itself in git.
Each plugin keeps only its latest (`keep`), so it doesn't grow for ever. `npx deictic clean` deletes the shots,
recordings and voice notes after saying how much they take and asking (tasks carry theirs on the board); name
`history`, `board` (the local board's tasks) or `all` for the rest, with the dev server stopped, and `transcribe` for
the transcription model, which is outside the project. With no terminal to ask on, it lists them, and deletes with `--yes`.

## Tasks

`tasks(options)`, from `deictic/tasks`. Needs `@vercel/board`.

| Option     | Default                         | What it is                                                 |
| ---------- | ------------------------------- | ---------------------------------------------------------- |
| `board`    | `BOARD_URL`, else a local board | The board tasks go to                                      |
| `channel`  | `deictic`                       | The channel on it                                          |
| `project`  | your `package.json`'s `name`    | The `deictic.project` label, to share a board              |
| `labels`   | none                            | Your own labels on every task                              |
| `link`     | the local board's pages         | `(channel, task?) => url`, where the panel links a task to |
| `html`     | `true`                          | Whether the Task tab offers to attach the element's HTML   |
| `shortcut` | none                            | Opens the Task tab directly                                |
| `problems` | `true`                          | Whether deictic's own problems become tasks                |

With nothing set, the dev server starts a board on your machine: `http://127.0.0.1:4100/`, kept in `.deictic/board`.
As it starts, it says how many of the channel's tasks are still open, where there are any.
For another:

```bash
BOARD_URL=https://team.example/api/board vite  # any board, by its URL
```

```ts
import { board } from '@vercel/board';
import { local } from 'deictic/tasks';

deicticRecommended({ tasks: { board: board() } }); // your team's, after `vercel login`
deicticRecommended({ tasks: { board: local({ port: 4200 }) } }); // the one on your machine, whatever BOARD_URL says
```

`local()` takes `port`, `dir` (its folder, from the root), `inspect: false` for none of the board's own pages, and
`args`, more of `vb serve`'s.

In the drawer a task's dot says its state, and who holds it while it's claimed (`claimed by claude`).

A task's text is the words typed, and nothing else. The rest is its attachments and labels: `deictic.project`,
`deictic.at` (the element's `file:line:column`), `deictic.file`, `deictic.url`, `deictic.viewport` and more, with your
own beside them. What the attached files don't say is numbered from 1: `deictic.screenshot.1.position` and `.size`
are where the element is in the first PNG attached, where that's a shot taken of it, and `.note.1` a note drawn on
it; `deictic.note.1` is a note drawn on the page; `deictic.comment.1` is a [note in the source](#notes) the task was made
from, as `TODO(ana) src/App.tsx:11: what it says`; `deictic.recording.1.replay` is where the first recording plays back; `deictic.pointed` is the path to
what was pointed at inside the element; `deictic.dropped.1` is something attached that wasn't kept any more.
A file too big for the board (4 MB on a board of this machine's own) is kept in `.deictic/attachments` instead, named by
`deictic.stored.1` (`recording-<id>.json 6453212`), and is the task's like the others: in the drawer, and to `deictic task`.
`deictic.point` is the spot a task about a point is on, `x,y` in CSS pixels from the element's top left, and
`deictic.area` the box a task dragged out is about, `x,y,width,height` the same way; a screenshot taken as the task
went has it circled or outlined, and its pin is there.
Where one line renders several elements (`deictic.count`), `deictic.nth` is which of them, from 1 in the page's
order, and `deictic.text` its text: the pins find it by its text, then by its place among them.
`deictic.also.1` is the next element a task about several is about, as `src/Nav.tsx:4:7 <a>`, its HTML attached as
`element.2.html`; a task with no element attached has no `deictic.at`, and is about the page.
`deictic.source` is what it rendered through, out from its own place, as `Field (src/Field.tsx:20) ← Panel` (a shared
component's line is the same wherever it's used; these say where: with React in development the components that use
it, three at most, and otherwise the files around it). The element's HTML as it rendered is attached as `element.html`,
masked as screenshots are, for whoever can't open the page as you had it: a file, so the task stays short.
With [`reactState()`](#react-state) loaded, the props, state and hooks of the components that wrote it go beside it,
as `react.json` (`react.2.json` for the second element). Untick **Attach HTML snapshot** for a task without either;
`html: false` takes the box away. A screenshot attached by the
button has the element outlined in it, or the point circled; one you drew on is as you drew it, and one taken from
the tool panel is the window as it was.

### deictic's own problems

What goes wrong in deictic itself is a task too, for whoever works the board: a package the project hasn't installed,
a plugin that failed to set up (on the dev server or in the page), a request that broke. Each says what went wrong and
what to do, its details (a stack) after a `---`, which the drawer leaves out and `deictic task` prints. A `setup` one
is the project's to fix (`npm install -D rrweb`); a `bug` is deictic's, to report, not to patch where it's installed.
There's one task per problem while it's open: `deictic.problem` is its key, `deictic.problem.kind` `setup` or `bug`,
`deictic.problem.plugin` the plugin it's about. A dev server started again finds the same problem and adds nothing;
once that task is over, the problem coming back is a new one. `problems: false` posts none: they're still said in the
dev server's output.

A task stays with its element as lines above it change, while the opening tag's first line is still the same and
the file has it once.

The Task tab is for a new task. The ones there are, are in the drawer. In the tab:

- The field is a composer: what's attached is over the words, a chip each, and the buttons that attach are under
  them, each an icon named by its tooltip. `Enter`, or the arrow, adds the task; `Shift+Enter` is a new line.
- The element is attached to begin with, a chip like the rest. **Element** (the crosshair) attaches another: the
  next press on the page picks it. A task about several is pinned at its first, and names the others;
  each is outlined in its screenshot. Take every element out, and the task is about the page.
- **Screenshot** is on or off: on, a shot of the page goes with the task as it's added, the element outlined in it.
  It's on to begin with, and goes off once something else is attached, until you turn it on again.
- **HTML snapshot** is on or off too: the element as the page has it, as a file.
- **Draw** takes a screenshot and opens it to draw boxes, arrows and notes on, with the tool panel's drawing tools
  and their keys: `Ctrl+Enter` (`⌘Enter`) saves it as a chip, `Esc` leaves it. Open the chip to change its marks.
- What's drawn on the page itself, with the tool panel, goes with the task too, in its screenshot and as
  `deictic.note` labels, and is cleared once the task is added.
- **Record** closes the popup and records the page as you use it. A reload, or a link to another page of your
  site, leaves it going: stop it in the tool panel, and the Task tab comes back with what you'd typed and the
  recording, about the element you started on, whether that page has it or not.
- **Voice** records a note, here.
- What the tool panel's tools made since the last task is attached too: a shot, a recording, a voice note. A chip
  opens it, and its × leaves it out.
- A picture pasted in (`Ctrl+V`, `⌘V`) or dropped on the composer is attached as a screenshot, to draw on from its
  chip. A reply's composer takes them too.
- A task that's added is in the drawer at once, and the popup closes. Undo takes it back.
- Beside the channel it says who's watching it, `claude watching`, or `no agent watching`: whether a task you add
  now is taken up. It knows of an agent watching with the skill from the project's folder, and of one holding a
  claim on a task of the channel's; with a board that isn't this machine's own it says nothing where it knows of
  none, as one may watch from elsewhere.

### The agent skill

deictic ships a skill that watches the channel and works each task as it arrives. What it runs is the package's own
`deictic` command, so it reads tasks and recordings with the version that wrote them: `deictic watch`, `deictic task`,
`deictic recording` (a timeline of what the person did and what went wrong, the page's other requests, console lines
and React commits counted, for the agent to ask for with `--only` or `--all`), `deictic frame` (a screenshot at any moment), `deictic voice` and
`deictic transcribe`, and `deictic vb`, the board's CLI on the dev server's board (`npx deictic --help` lists them).
Its watch ends once the channel has been quiet for 20 minutes, and the agent then stops and says so, so none watches
for ever. `init` offers to add it; otherwise `npx skills add gkurt/deictic`.

## Screenshots, recordings and voice

| Plugin                | Options                                           |
| --------------------- | ------------------------------------------------- |
| `deictic/screenshots` | `renderer`, `keep` (100), `dir`, masking          |
| `deictic/annotations` | `color`                                           |
| `deictic/recordings`  | `keep` (20), `dir`, `canvas`, masking             |
| `deictic/voice`       | `keep` (50), `dir`                                |
| `deictic/logs`        | `levels`                                          |
| `deictic/network`     | `headers`, `body`, `mask`, `ignore`, `initiators` |

`init` installs what they use. Where something's missing (`modern-screenshot`, for `dom()` below), the dev server
says so as it starts, with the command that installs it.

Screenshots have two renderers:

```ts
import { dom, rrweb } from 'deictic/screenshots';

screenshots({ renderer: rrweb({ channel: 'chrome' }) }); // default: a snapshot, rendered in a headless browser
screenshots({ renderer: dom() }); // drawn in the page with modern-screenshot: no browser needed, less exact
```

`rrweb()` uses Playwright's Chromium (`npx playwright install chromium`), else Chrome or Edge; `channel` or
`executablePath` names one. A shot has what a `<canvas>` shows, WebGL's included: `rrweb()` has a WebGL canvas keep
its drawing buffer unless the page says otherwise.

With `rrweb()`, a task's screenshot is the page as it was when you Alt-clicked, not as it is when you add the task: a
tooltip, a hover card, a menu or a toast that the popup's pointer and focus close, or that time takes away, is still
in it. The page is taken as the press goes down and rendered while you type. What's hovered and focused shows as it
was (`:hover`, `:focus`, `:focus-visible`, `:focus-within`, Tailwind's `hover:` classes too), which a copy of the page
otherwise loses. So is the element itself: where the page has taken it away by the time you add the task, the
screenshot and the HTML snapshot are still of it. Another element attached later is shot as it's attached; `dom()` takes the page as the task goes.

Masking follows [rrweb](https://github.com/rrweb-io/rrweb)'s names and defaults: `rr-block` blanks an element
(`blockClass`, `blockSelector`), `rr-mask` masks its text (`maskTextClass`, `maskTextSelector`), and `maskAllInputs`
masks every field. Passwords always are. Nothing of deictic's own UI is in a shot or a recording.

A recording has what a `<canvas>` drew, as a picture of each canvas that changed, twice a second:
`recordings: { canvas: { fps: 4 } }` for more, `canvas: false` for none (it then replays blank).

With logs and network, a recording has more than the page, each at its moment. The replay lists them beside the
page: the row it's at is lit, a click on one goes to its moment and shows the rest of it, and each error and failed
request is a mark on the timeline. Both are rrweb's own plugins, which
listen only while a recording is going, and each is left out with `false`.

- **`logs`** keeps what the page logged and the errors nothing caught. `levels: ['warn', 'error']` keeps less. rrweb
  wraps the console as a recording starts and puts it back as it stops, so the rest of the time the browser's tools
  name your own code as each line's source. Nothing masks what your code logs.
- **`network`** keeps the page's `fetch` and XHR requests: the URL, the status and the timing, as the browser reports
  them of itself, with nothing wrapped. `headers: true` and `body: true` add those and the method, for which rrweb
  wraps `fetch` and `XMLHttpRequest` while a recording is going. `initiators` adds what the page loads (`'img'`,
  `'script'`).

Requests are masked before they're kept. A value is blanked to `***` where its name says it's a secret (`token`,
`secret`, `password`, `auth`, `cookie`, `session`, `key`, `code` and the like), in a URL's query or fragment, a header,
and a body's fields where the body is JSON or a form; `mask: ['email']` adds names. A password before a URL's host is
dropped, a body is cut at 10,000 characters, and `ignore: ['/analytics']` leaves requests out whole. A secret under a
name that says nothing isn't found, which is why headers and bodies are kept only when asked for.

## Notes

In `deicticRecommended()`, under `notes`, or `notes()` from `deictic/notes` on its own. A comment in the source that
starts with a kind is a note about the element written right after it, or else the element it's inside:

```tsx
return (
  // FIXME(ana): the gap is too wide on phones
  // @issue #123
  <section>
    {/* TODO: say the trial needs no card */}
    <h1>Pick a plan</h1>
  </section>
);
```

Hold **Alt** and each element with a note has a tag on its top left corner, in its kind's colour; the pointer on it
shows what the notes say, and a click opens the **Notes** tab: each note with its place (a click opens it in your
editor), **Make a task**, which opens the Task tab with the note attached, and **Delete**, pressed twice, which takes
the comment out of the file. Undo puts it back. The drawer lists the page's notes under **Notes**: the tags show
while the pointer is on them, a row lights its element and shows its tag's card, and a click opens its tab.

What follows the kind is what the note says, and its lines under it, but those that read `@key value`, which are its
fields: a field runs on to the next field or a blank line, and one given twice keeps both, a line each. `(…)` after the
kind is who or what it's for. Line comments one under another are one note; several comments before one element are
each a note about it. A comment that
isn't right before an element (only a `return`, a `(` or a `<>` between them) nor inside one is no element's, and isn't
shown; nor is one before a component's tag (`<Card />`), which the page has no mark of: it's the element around it's.
JSX modules only.

The kinds are `TODO`, `FIXME`, `BUG`, `HACK`, `XXX`, `NOTE` and `MOCK` (data or a stand-in to replace with the real thing), matched as written at a comment's start. Add your own,
each with its colour, or leave one out:

```ts
deicticRecommended({ notes: { kinds: { PERF: '#f472b6', XXX: false } } });
```

A task made from a note says so in `deictic.comment.1`, and `deictic task` tells the agent to take the comment out once
it's done.

## React state

In `deicticRecommended()` where React is installed (found from where the dev server starts), under `react`, or
`reactState()` from `deictic/react` on its own. It attaches what React's DevTools would show of the element
a task is about, as `react.json`: the component that wrote it, and the ones that wrote that, each with its props and its
state (a class's, or a function's hooks, named as your code names them: `chosen`, not `State`). For a task whose change
depends on what the page held: the plan that was picked, the list that was empty. It reads React's fibers with
[bippy](https://github.com/aidenybai/bippy), in development only.

```ts
deicticRecommended({ react: { components: 2, mask: ['email'] } });
deicticRecommended({ react: false }); // none
```

| Option       | Default | What it is                                                                    |
| ------------ | ------- | ----------------------------------------------------------------------------- |
| `components` | `4`     | How many components, out from the one that wrote the element                  |
| `mask`       | none    | More names whose values are blanked, as `network`'s `mask`                    |
| `names`      | `true`  | Whether hooks are named from the source and its map, fetched as DevTools does |
| `renders`    | `true`  | Whether each component's renders are counted, timed and explained             |

Values are your page's, so they're masked as requests are: a value whose name says it's a secret (`token`, `password`,
`auth` and the like) is `***`. What JSON can't hold says what it was, in brackets (`[function onClick]`, `[<Button>]`,
`[circular]`), and what's deep or long is cut, saying so. Effects are left out.

Each component also says how it rendered, as DevTools' profiler would: how many times, how many in the 10 seconds
before the task (a loop, a burst on each keystroke), how long ago, how long the last render took (`lastMs`, with what
it rendered, and `selfMs`, its own part), and why (`mounted`, `props changed: chosen`, `state changed`, `context
changed`, `its parent rendered`). React tells them to DevTools' hook, which React Refresh installs in development, so
they're counted from when the page started deictic, not from its first render.

A recording can have React's commits too, as DevTools' profiler has them: press **React** (`P`) among its controls.
It's off until you do, stays as you leave it, for the next recording too, and carries on over a page load. Commits a
frame apart are one entry: how long they took, React's priority (`immediate` for a click or a key), and the
components that rendered, the slowest first, each with its time, where its JSX is and why. Past ten entries in a second,
the rest of that second is one entry at its end (`40 commits over 0.8s, slowest 31ms`), so a page that animates is
eleven entries a second at most. The replay
lists them beside the page under **React**, a slow one marked on the timeline; `deictic recording` lists the slow
ones and counts the rest, `--only react` lists them all, `--full` with each component's line, and `--problems` has those slower than a frame.

## Tailwind

Not in `deicticRecommended()`. `tailwind()`, from `deictic/tailwind`, adds a tab that edits the element's classes in place,
with completion, previews and undo, and writes them to the source. It needs Tailwind v4.

```ts
import { tailwind } from 'deictic/tailwind';

deictic({ plugins: [...recommended(), tailwind({ css: 'src/index.css' })] });
```

| Option      | Default                                     | What it is                                    |
| ----------- | ------------------------------------------- | --------------------------------------------- |
| `css`       | Tailwind's default theme                    | The stylesheet with your theme, from the root |
| `helpers`   | `cn`, `clsx`, `cx`, `twMerge`, `classNames` | Calls whose first argument is a class list    |
| `attribute` | `className`                                 | `class` for Solid and Preact                  |
| `shortcut`  | none                                        | Opens the tab directly                        |

## Standalone

A build has nothing of deictic. To show it on a deployed page with no dev server (a demo), `deictic/vite` takes
`standalone`: a module of the page's whose default export answers the overlay's requests there.

```ts
// vite.config.ts
deictic({ plugins, standalone: 'src/standalone.ts' });

// src/standalone.ts: a request the dev server would get under `/__deictic/`, and its answer
import type { Standalone } from 'deictic';
export default (async (request) => Response.json({ model: null })) satisfies Standalone;
```

What a plugin's routes would keep, the module keeps, and answers with the `url` it's at: screenshots' `add`; voice's
`add` and then `more/<id>`, a take as it's spoken (the `url` with `?last`); recordings' `begin`, `part/<id>?seq=<n>`
and `end/<id>` (the `url`) or `discard/<id>`; tasks' `page` (`{ channel, tasks }`, what the drawer lists) and
`thread/<id>`, `reply/<id>`, `edit/<id>` and `remove/<id>`, what it does to one (a thread's files with the `url` each
is at). A recording's is a replay page for the build to publish:
`replayPage({ player, source })`, from `deictic/recordings`, is its HTML.

## Events

The page hears these on `window`:

| Event           | When                          | `detail`                                                                |
| --------------- | ----------------------------- | ----------------------------------------------------------------------- |
| `deictic:open`  | the popup opens over the page | the element and the tab                                                 |
| `deictic:close` | it closes                     | none                                                                    |
| `deictic:task`  | a task is added               | its ID, title, state, channel, element, attachments and its shots' URLs |

`openPopup(element, { tab })`, from `deictic/client`, opens the popup from a gesture of your own.

## WebMCP

An agent that drives the browser (as [agent-browser](https://github.com/vercel-labs/agent-browser) does) can call
deictic's tools in the page, through WebMCP: Chrome's `document.modelContext`, which agent-browser turns on in the
Chrome it launches (elsewhere, an origin trial or `chrome://flags/#enable-webmcp-testing`). Turn them on:

```ts
deictic({ plugins: deicticRecommended(), webmcp: true }); // or { write: true }
```

`agent-browser webmcp list` shows them, and `agent-browser webmcp invoke deictic_locate '{"element":"h1"}'` calls one.
A tool that takes an element takes its mark (`src/App.tsx:12:5`, as the tools answer it, with `nth` for one of
several a place renders) or a CSS selector, which stands for the nearest marked element around what it matches.
`true` offers those that read the page or make something of its own; those that change the project's files or the
board need `{ write: true }`.

| Tool                           | Plugin      | Writes | What it does                                                                          |
| ------------------------------ | ----------- | ------ | ------------------------------------------------------------------------------------- |
| `deictic_pointed`              | deictic     |        | What the person points at: the popup's element, or what they lit last with Alt held   |
| `deictic_locate`               | deictic     |        | Where an element is written, the components it rendered through, how many alike       |
| `deictic_find`                 | deictic     |        | The elements a file (and line, component or text) renders on the page                 |
| `deictic_history`              | deictic     |        | The changes made from the page, to undo and redo                                      |
| `deictic_undo`, `deictic_redo` | deictic     | yes    | A plugin's latest change on an element, taken back or made again                      |
| `annotations_list`             | annotations |        | The marks the person drew, each with the element it's about                           |
| `annotations_add`              | annotations |        | A box around an element, with a note: to show the person something                    |
| `annotations_remove`           | annotations |        | Marks taken away, by ID, or all                                                       |
| `react_state`                  | react       |        | What React's DevTools would show: props, state and hooks, renders and why             |
| `screenshots_take`             | screenshots |        | A shot of the window (or an element), kept by the dev server: its ID and URL          |
| `recordings_start`             | recordings  |        | Records the page, as Record does                                                      |
| `recordings_stop`              | recordings  |        | Stops it: its ID, where it replays, and the `deictic recording` command that reads it |
| `tasks_list`                   | tasks       |        | The channel's tasks, with their elements' places                                      |
| `tasks_thread`                 | tasks       |        | A task's files and replies                                                            |
| `tasks_add`                    | tasks       | yes    | A task about an element (or the page), as the Task tab adds one                       |
| `tasks_reply`                  | tasks       | yes    | A reply on a task's thread                                                            |
| `tailwind_classes`             | tailwind    |        | An element's class list as the source writes it                                       |
| `tailwind_set`                 | tailwind    | yes    | Writes it, undoably                                                                   |

Each answers JSON, or fails with what's wrong and the fix. Those that answer what people wrote (tasks, React's
values) say so (`untrustedContentHint`).

## Writing a plugin

A plugin has a server half, which runs beside the bundler, and a page half, which can draw a tab in the popup. Every
part is optional but its `name`.

```ts
// my-plugin/index.ts
import { definePlugin } from 'deictic';

export const notes = () =>
  definePlugin<Model, Op>({
    name: 'notes',
    client: 'my-plugin/client', // the page half, which the page imports
    read: ({ element }) => ({ … }), // what the tab shows for the element
    apply: (source, target, op) => [{ start, end, text }], // edits to the file, written by deictic, undoable
  });

// my-plugin/client.ts
import { defineClientPlugin } from 'deictic';

export default defineClientPlugin<Model, Op>({
  name: 'notes',
  label: 'Notes',
  mount(panel, { model, element, apply }) {
    // draw into `panel`; `apply(op)` writes, and answers the model read again
  },
});
```

- `routes` adds routes to the dev server, which the page half reaches with `request(route)`.
- `edit(place)` on the page half opens a place in a file under the root in the editor, as the popup's own link opens the
  element's: a catalog entry, say. It goes through the dev server, or the `standalone` module where there's none.
- `packages` names what it imports that the project installs itself (its optional peers): as the dev server starts,
  one that's missing is reported, with the command that installs it.
- `context.report(problem)`, on either half, reports a problem of the plugin's own (a `Problem`: a `key` that's the
  same each time it happens, `setup` or `bug`, the message with its fix, and `details`): said in the dev server's
  output, once per key, and handed to every plugin's `problem(problem)`, which is how tasks posts them. A `setup`
  that throws, a page half that throws as it sets up, shows its panel or draws on the page, and a request that fails
  with anything but a `Refusal` are reported for it.
- `setup` answers an API for other plugins, which reach it with `context.use(name)`. That's how tasks attaches
  screenshots and recordings.
- `context.onClose(callback)`, from `setup`, runs `callback` as the dev server closes: undo there what `setup` did beyond
  the plugin, a global it set or a watcher it started. Vite and webpack close their servers; under Next and Bun the dev
  server ends with its process, and nothing runs.
- A change that isn't to a file answers `{ done: record }`, and the plugin's `undo` and `redo` get the record back.
- Throw a `Refusal` for an op the plugin won't make. The panel shows its message.
- A panel, and whatever the page half puts in the overlay's root, is styled with deictic's custom properties, so it
  looks like the rest: `--deictic-bg` (a surface), `--deictic-raised` (a field or a row on it), `--deictic-line` (a
  thin border), `--deictic-fg`, `--deictic-muted`, `--deictic-accent` and `--deictic-on-accent` (text on it),
  `--deictic-info`, `--deictic-warn`, `--deictic-problem` and `--deictic-shadow`. Corners are a chip's: 4px for a
  control, 6px for a card.
- An edit's `file` names another file under the root than the element's (a catalog's entry). One that isn't there is
  made where every edit to it is at its start, `start: 0, end: 0`, and undo takes it away again.
- `read` and `apply` get the element's source, or a `Refusal` saying why it isn't to be found (the file doesn't parse,
  or the page runs other code than the file has): throw it where the plugin needs the source, or go on without, as
  tasks do. Text edits without it are refused.
- `pointing(context)` on the page half draws what the plugin has on the page while a shortcut's keys are held, and
  answers what takes it away: tasks pins each task where its element is.
- `tag(context, at)` on the page half answers a tag of the plugin's own for what's under the pointer, at `at` in the
  window's pixels, or nothing: `{ text, color }`, drawn in the caption after deictic's, white on `color` (deictic's
  accent unset). prosebook's names the string's catalog key. It's asked on every move while pointing: keep it quick.
- `webmcp(context)` on the page half answers its tools for an agent in the browser (`WebTool`s: `name`, `description`,
  `kind`, `inputSchema`, `execute`), registered where `deictic({ webmcp })` asks for them. `kind` is `read`, `page`
  (it makes something of the page's or the dev server's own) or `write` (files or the board: only with `write: true`).
  The context's `find(element, nth)` is the element a tool's input names, `describe(element)` what it answers of one,
  and `read(element)` and `apply(element, op)` the plugin's own, as its panel has them.
- `pressed(context, element)` on the page half hears a shortcut's press on a marked element as it goes down, before
  the page's own handlers and before the popup takes the pointer and the focus: screenshots keeps the page as it is
  then. Keep it quick: the press waits on it.
- `areas: true` on the page half says its tab is about an area of an element as well as the whole: a box dragged out
  with deictic's own shortcut opens there rather than at a tab used last that isn't (`context.at` has a `width` and
  `height` then).
- `context.open(plugin, element, at?)` opens the popup on another element, or on a point in it (`at`, in CSS pixels
  from its top left, which the panel then gets as `context.at`; with a `width` and `height`, an area from there). Not while the open one holds something `unsaved`:
  its button shakes, and it answers false.
- A panel's `apply(op, on)` sends an op on another element than the popup's, where the op is about that one: tasks
  sends a task on the first element attached.
- `context.tools` is the tool panel, for a page half's `setup`: `add(group)` puts a group of controls in it (buttons
  with a `title`, and their keys in `aria-keyshortcuts`, which the panel hears; groups given one `section` sit
  together after the others, as the screenshots', recordings', voice's and tasks' do in `capture`, and `last` puts a
  group at the end of its section), `hold(left)` takes the page for a
  tool until the panel gives it back, `keep()` keeps the panel up while something goes on, and `pick()` answers the
  next point pressed on the page, as a `Spot` (the element and the point in it).
- `context.drawer` is the drawer, for a page half's `setup`: `add(section)` puts a section in it, which hides
  itself (`hidden`) while it has nothing, `show(view, { title, closed })` opens one of its items in the sections'
  place and answers what closes it, and `keep()` keeps the drawer up while something goes on. A section says how many
  things it lists in `data-count`, and how many are unread in `data-unread`, for the pill the drawer folds to.
- `context.light(element)` lights an element on the page as pointing at it does, for something of yours that stands
  for it; `context.light()` puts the light back.
- `context.tray` is what the tools made that no task has taken: `add(plugin, id, value)`, `list(plugin?)`,
  `remove(plugin, id?)` and `subscribe`. It's kept for the tab, over page loads. A plugin of yours can add to it, or
  take from it as tasks does.
- A panel leaves the popup for something on the page with `away(state, task)`, and is mounted again with `resumed`.
  Where the task outlasts a page load, as a recording does, the page half's `resume` answers it on the next page, and
  the popup comes back there: on the element, or without it (`element.isConnected` is false) where that page has none.

The types in `deictic`'s index document each part.

## How it works

- A transform that runs before the framework's own adds `data-deictic="src/App.tsx:12:5"` to every host element
  (`div`, `button`) in `.jsx`, `.tsx` and `.js` modules and in `.astro` components. So it works for any framework
  that compiles JSX, server components too, and points at the element's own tag, not the component around it.
- An element that none of your files wrote (an icon's `<svg>`, a library's `<div>`) has no mark. With the react
  plugin and React 19 in development, it's picked as the component of yours that rendered it (`<Search />`), and a
  class edit goes to that tag: its place is read off React's fibers and the page's source maps. Nothing is passed
  to your components for it. Elsewhere such an element is picked as the nearest element around it that has a mark.
- Its endpoints are on the dev server's own origin, `/__deictic/*`, and take writes only as same-origin JSON, so no
  other site can make them and no token reaches the page.
- Every change goes into one history in `.deictic/history.json`. The popup's undo and redo walk the part of it that
  is the open tab's on the element it's open on. A plugin's own change, a task, is undone by the plugin.

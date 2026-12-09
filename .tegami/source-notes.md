---
packages:
  'deictic': minor
---

### `// TODO:` comments show on their elements, to make a task of or delete

The new notes plugin (`deictic/notes`, in `deicticRecommended()`) reads comments that start with a kind (`TODO`, `FIXME(ana): …`, `NOTE`, `MOCK`, or your own with `kinds`) as notes about the element written after them. Hold Alt and each one has a tag on its element; a click opens the Notes tab, where **Make a task** opens the Task tab with the note attached (`deictic.comment.1`) and **Delete** takes the comment out of the file, with Undo to put it back. The drawer lists the page's notes, each opening its tab.

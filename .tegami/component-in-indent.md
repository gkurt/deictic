---
packages:
  'deictic': patch
---

### A component a library's element came from is found when the source map points at the indent

The Tailwind tab no longer says a line "has no <button>" for an element a library wrote when the page's source map puts the element at the start of the line. The tab finds the component's tag that starts the line (`<TogglePrimitive>`) and edits that tag.

---
packages:
  'deictic': minor
---

### Alt-drag a box to leave a task about part of the page

Hold Alt and drag a box over part of the page: the nearest element that holds all of it lights as you drag, and letting go opens the Task tab on it with the box lit. The task says the box (`deictic.area`, `x,y,width,height` from the element's top left), its screenshot outlines it, and its pin sits on it. Let go of Alt first, or press Esc, to drop it. A plugin's page half says its tab takes such an area with `areas: true`; the tab gets it as `context.at`, with a `width` and `height`.

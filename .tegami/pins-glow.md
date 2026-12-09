---
packages:
  'deictic': patch
---

### Nothing glows without `glow: true`

The task pins' badges, the popup's green halo and the drawer's unread mark glowed whatever the `glow` option said; now they glow only with it, as the light does. A page half reads the option as `context.glow`, and a style in the overlay's root glows under `:host([glow])`.

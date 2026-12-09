---
packages:
  'deictic': patch
---

### A note's field runs over several lines, and a key given twice keeps both

A `@key value` field now runs on to the next field or a blank line, and a second `@needs` adds a line rather than replacing the first. Several `{/* … */}` comments before one element are each a note about it, not the element around it's.

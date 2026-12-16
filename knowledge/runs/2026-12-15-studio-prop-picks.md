# Run — 2026-12-15 — Studio prop picking

[web#1605](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1605) · [Furniture measurements](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7757121575)

## Shipped

- Authoring keeps the measured box and its raycast target, but excludes its material from drawing. Models and selection overlays are separate — [web#1605](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1605).

## Decided

- Isolate the pick-only change before batching visible furniture because it requires neither new material compatibility rules nor different culling — [#1801](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7757121575).

## Found

- Both 4,000-prop fixtures dropped from 9,086 to 5,086 whole-view draws. Chrome click and Shift-click still selected two rotated tables — [web#1605](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1605).

## Mistaken

- Zero opacity with color and depth writes disabled does not remove draw submission. The same scene still submitted one transparent box per prop — [furniture measurements](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7757121575).

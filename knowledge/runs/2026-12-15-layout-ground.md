# Run — 2026-12-15 — Layout ground coverage

[web#1599](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1599) · [Rendering story #1801](https://github.com/KirkDiggler/rpg-project/issues/1801)

## Shipped

- Layout draws one even-odd outline per painted material under the existing world-aligned hex grid. Paint and erase tests read back the rendered boundaries rather than looking up per-cell nodes — [web#1599](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1599).

## Decided

- KirkDiggler prioritized rendering before new ground authoring. Reuse the grid's boundary calculation and the existing 3D ground assignment resolver so neither the catalog nor the document changes — [#1801](https://github.com/KirkDiggler/rpg-project/issues/1801).

## Found

- The furnished gatehouse uses three materials across 4,804 textured cells. Median pan frame intervals fell from 467 ms to 17 ms in the paired local Chrome run — [web#1599](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1599).

## Mistaken

- A fast pan is not evidence of a fast edit. A 20-cell floor stroke still took about 750 ms from commit to painted mark on the same fixture — [web#1599](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1599).

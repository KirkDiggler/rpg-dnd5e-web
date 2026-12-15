# Run — 2026-12-15 — Studio wall draws

[web#1597](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1597) · [Rendering story #1801](https://github.com/KirkDiggler/rpg-project/issues/1801)

## Shipped

- Studio combines eligible rigid parts within one fitted wall. Play retains its individual draws. [Ownership](../../src/concepts/world-building/CONTRACT.md#studio-wall-draw-ownership)

## Decided

- KirkDiggler agreed to proceed with local-frame wall batches without changing the camera or replacing the fitted model. Retaining authored vertex channels keeps masonry aligned through a doorway — [precision experiment](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7748065232).

## Found

- The reference keep repeats shared geometry; the furnished gatehouse uses fitted buffers with different texture coordinates. Exact source and lighting binding identify compatible material clones — [census](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7743430648).

## Mistaken

- Hiding parent meshes in the first experiment also hid cap details. Suppress the individual draw via its layer mask and check triangle counts as well as submission counts — [experiment](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7747584898).

# Run — 2026-12-17 — Studio ground lifetime

[web#1617](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1617) · [Editing profile](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7820416762)

## Shipped

- Reuse the mounted Studio floor's last tile list when cell runs, base and paint assignments match. GroundFloor still owns geometry and texture disposal.

## Decided

- Compare compact inputs before expanding cells. Keep catalog and lighting updates independent of the tile list.

## Found

- All four ground geometries survived place, duplicate, delete, Undo and Redo in the furnished keep. Before this change all four were replaced after each edit. Undo to the second animation callback was 389 vs 295 ms in one paired run; Redo did not improve.

## Mistaken

- The test renderer wrapper list reported a duplicate after keyed surfaces reordered. Checking the actual Three scene confirmed one mesh for the painted batch.

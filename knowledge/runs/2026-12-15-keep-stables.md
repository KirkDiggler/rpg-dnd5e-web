# Stable furnishings in Studio

## shipped

- [77 selected placements](https://github.com/KirkDiggler/rpg-project/issues/1799) from Farm and Fantasy Kingdom join the existing generated catalogs. 501 generated entries and 552 selectable assets in total. [Private proof](https://github.com/KirkDiggler/rpg-game-assets/tree/16b10058c1e8df3ee2334348a4934cabf12a6ed9/evidence/keep-stables-1799)

## decided

- Pin [exact selected refs and aliases](../../src/concepts/world-building/keepStables.test.ts) because only the seven remapped items would duplicate this selection. Unrelated future items remain valid. Rails and posts stay independent. No changes to saved sites, placement, snapping or Lab controls.

## found

- Original textures on all 77 decoded to 78 MiB before mipmaps; 3.343 s load in the isolated gallery. SwiftShader median/p95 frame intervals were 83.3/83.4 ms visible versus 66.6/66.7 ms hidden. [Early view](https://github.com/KirkDiggler/rpg-project/issues/1799#issuecomment-7721019903)

## mistaken

- Four cage primitives do not imply four independent controls. Shared frame and wire materials on the child door inherit the parent edits. The [79-placement walk](https://github.com/KirkDiggler/rpg-project/issues/1799#issuecomment-7721366548) checked both meshes, a duplicate and captured Play after reload.

# Ceremonial Brazier and 53 Lab selections

## shipped

- [S7](https://github.com/KirkDiggler/rpg-project/issues/1786) and [S8](https://github.com/KirkDiggler/rpg-project/issues/1788) add 54 searchable placements via the existing generated catalogs. One texture target per bulk choice, two for the brazier. [Private evidence](https://github.com/KirkDiggler/rpg-game-assets/tree/8920faebeb45ce4280ae7dd834124cebd6c55ce9/evidence/keep-furnishings-1788)

## decided

- Keep light optional. A warm instance light at local Y 3.05, intensity 3 and range 5 sits in the fitted bowl without changing the duplicate. This is visual light, not fire. [Walk](https://github.com/KirkDiggler/rpg-project/issues/1786#issuecomment-7708063663)
- Use exact refs, not family totals or drawer labels. The [selection test](../../src/concepts/world-building/keepBulkFurnishings.test.ts) fixes 42 Kingdom props and 11 Dungeon env refs. No room-tag requirement or placement changes.

## found

- The 53-model scene took 1.846 s to load and decoded 53 MiB of textures before mipmaps. SwiftShader median/p95 frame intervals were 50/50.1 ms visible and 33.3/33.4 ms hidden. [Studio check](https://github.com/KirkDiggler/rpg-project/issues/1788#issuecomment-7707312886)

## mistaken

- The initial QA probe read captured offset.y as vertical. [propPresentationItem](../../src/components/session/propPresentations.ts) converts offsetElevation and range back into scene units. Verified the same captured session after correcting the probe; no runtime change. [Play and reload](https://github.com/KirkDiggler/rpg-project/issues/1788#issuecomment-7708063217)

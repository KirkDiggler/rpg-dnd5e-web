# Run — 2026-12-03 — Studio texture library S5 normal dev adoption

Slice [rpg-project#1495](https://github.com/KirkDiggler/rpg-project/issues/1495) of story [rpg-project#1439](https://github.com/KirkDiggler/rpg-project/issues/1439). Base: Web dev `7a38d205`.

## Shipped

- Implemented normal material-catalog generation for the complete library and adopted the verified private provider through the existing sync tool; the development branch pin is an exact input identity, not a claim that the provider is already merged — [slice](https://github.com/KirkDiggler/rpg-project/issues/1495).
- Fresh normal pinned-runtime assembly, ordinary build and preview-off Studio/native Save/Open/Play/reload checks pass on owned3208/8148, with382 palette entries,1398 choices and no preview-resource requests; final merged-provider pin and PR gates remain explicit integration steps — [slice](https://github.com/KirkDiggler/rpg-project/issues/1495).

## Decided

- Keep normal generated metadata and private asset sync as the only delivery path, because a preview fallback or archive-restoration requirement would repeat the missed finish line — [Kirk's clarification](https://github.com/KirkDiggler/rpg-project/issues/1439#issuecomment-7369824135).
- Match the formatter subprocess's output capacity to the existing50MiB catalog-read budget, because the full library demonstrably exceeds Node's default1MiB buffer; no renderer/UI/backend change is needed — [slice](https://github.com/KirkDiggler/rpg-project/issues/1495).

## Found

- The ordinary generated catalog resolves every current palette entry, including verified legacy identities and the dog's C look, using only `/models/synty/world-materials/images/` URLs — [normal-path evidence](https://github.com/KirkDiggler/rpg-project/issues/1495).
  -84 generator/reader tests and44 pinned-catalog/appearance tests pass; the actual normal build succeeds and source image/model bytes are absent from the public Git diff — [slice](https://github.com/KirkDiggler/rpg-project/issues/1495).

## Mistaken

- The formatter failed with ENOBUFS on a realistic larger library; a failing complete-module test now verifies that every emitted material survives formatting/import — [slice](https://github.com/KirkDiggler/rpg-project/issues/1495).
- Two appearance fixtures relied on missing catalog coverage: one selected the first atlas field rather than the named unresolved old scope, and another called a parent plus its supported child two roots. They now select the exact old scope and construct/assert two genuinely independent roots, retaining the original behavioral assertions — [slice](https://github.com/KirkDiggler/rpg-project/issues/1495).
- The full gate exposed an Arrange fixture assuming the selected decoration had no published choices; it now supplies an explicit unenrolled catalog input and separately asserts normal-library choices on every actual scope. No production refusal or empty-state behavior was removed — [slice](https://github.com/KirkDiggler/rpg-project/issues/1495).

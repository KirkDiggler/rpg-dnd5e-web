# Run — 2026-12-03 — Studio texture library S4 older props

Slice [rpg-project#1485](https://github.com/KirkDiggler/rpg-project/issues/1485) of story [rpg-project#1439](https://github.com/KirkDiggler/rpg-project/issues/1439). Base: Web dev at `182aa93e` (includes follow-guard work#1520).

## Shipped

- Implemented existing-prop identity projection, strict preview enrollment, shared atlas-resource loading and the legacy model adapter; the existing Appearance/save/captured-Play values remain the only appearance state — [slice](https://github.com/KirkDiggler/rpg-project/issues/1485).
- Focused136 tests pass; actual Studio382/382 coverage, dog alternate versus installed Original, Undo/Redo, candle/barrel application, server Save/Open, Play/reload and two independent recipients were exercised on owned3206/8146 — [slice](https://github.com/KirkDiggler/rpg-project/issues/1485).

## Decided

- Extract resource loading into `useWorldAtlasTreatment` and keep `useRememberedModelTint` as the sole material writer/disposer, because adding a legacy-only appearance engine would duplicate ownership — [approved approach](https://github.com/KirkDiggler/rpg-project/issues/1485).
- Preserve legacy calibration, anchors, heights, selected members and companion meshes; project only verified model identity into the existing generated prop catalog, because those models are not normalized world assets — [approved approach](https://github.com/KirkDiggler/rpg-project/issues/1485).
- Keep Original as the installed look; make source alternatives explicit choices without changing old placements or asserting that an image name proves a vendor default — [operator's dog example](https://github.com/KirkDiggler/rpg-project/issues/1485).

## Found

- Actual palette membership is337 generated entries plus45 legacy props; all are bound in candidate `a432a6a7559ca65006afc3e7340830cd14f4b4b9268920b3fb4de697d06fb01f`, exposing1398 color choices without changing provider pins — [slice](https://github.com/KirkDiggler/rpg-project/issues/1485).
- Studio chooses `SM_Prop_Candles_01` while the provider's generic default is `SM_Prop_Candle_01`; the selected cluster is already a declared member with a complete-inventory hash, so the generator verifies that member and the stager checks it rather than changing the renderer's choice — [slice](https://github.com/KirkDiggler/rpg-project/issues/1485).
- The dog comparison visibly shows red/orange C versus the unchanged installed green look; the candle companion retains its original texture source while only its primary mesh changes — [private evidence index](https://github.com/KirkDiggler/rpg-project/issues/1485).

## Mistaken

- The first identity projection used provider defaults for generic refs; a failing candle-variant test now requires the actual selected member and rejects synchronized drift — [slice](https://github.com/KirkDiggler/rpg-project/issues/1485).
- Browser setup assumed a seeded Monk and image `src` on every GLTF texture; the actual sandbox seeds four other classes and GLTF images can be ImageBitmaps, so the driver uses a fresh owned stack/Fighter and compares real map/source identities, excluding selection-helper meshes rather than relaxing the appearance assertions — [slice](https://github.com/KirkDiggler/rpg-project/issues/1485).
- The first walk attempted a symlinked runtime cache and normal sync refused its real-root check; the walk now owns real copied runtime directories and the guard remains unchanged — [slice](https://github.com/KirkDiggler/rpg-project/issues/1485).

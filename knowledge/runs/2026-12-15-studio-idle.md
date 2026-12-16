# Run — 2026-12-15 — Studio idle rendering

[web#1601](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1601) · [Rendering story #1801](https://github.com/KirkDiggler/rpg-project/issues/1801)

## Shipped

- Studio requests frames on change. Its actor previews request the next animation frame only when a body actually draws — [frame ownership](../../src/concepts/world-building/CONTRACT.md#studio-frame-scheduling).

## Decided

- KirkDiggler prioritized idle rendering before furniture scale. Preserve visible motion and let Three determine whether an animated mesh drew rather than treating a still camera as a reason to freeze animation — [#1801](https://github.com/KirkDiggler/rpg-project/issues/1801).

## Found

- In the gatehouse export's Kitchen, eight skinned meshes were mounted but none submitted. Over three seconds the settled view went from 181 renders to zero. The whole keep still animates visible characters — [web#1601](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1601).

## Mistaken

- Switching the canvas to demand alone saved no frames. The character playback callback asked for another frame on every tick, including for bodies outside the camera — [web#1601](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1601).

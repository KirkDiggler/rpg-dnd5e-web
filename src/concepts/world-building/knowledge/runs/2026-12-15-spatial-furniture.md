# Run — 2026-12-15 — Spatial furniture draws

[web#1608](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1608) · [Rendering story #1801](https://github.com/KirkDiggler/rpg-project/issues/1801)

## Shipped

- Studio instances repeated rigid furniture locally. Individual model rays, selection boxes, outlines and authored transforms keep their existing owners — [contract](../../CONTRACT.md#studio-furniture-draw-ownership).

## Decided

- KirkDiggler agreed to spatial rather than global batching to preserve close-up culling. Split dense groups inside 32-unit cells without multiplying sparse draws — [furniture experiments](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7757121575).

## Found

- At 4,000 props, repeated chairs drew in 1,258 whole-view submissions and the 16-model mix in 1,873, down from 5,086 each. A selected table left its batch, moved independently and rejoined on Undo — [web#1608](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1608).

## Mistaken

- A mounted mesh is not necessarily ready to share. Registering from the host ref raced the lighting clone on a 4,000-prop import and silently produced zero batches. The owner waits for material effects — [web#1608](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1608).

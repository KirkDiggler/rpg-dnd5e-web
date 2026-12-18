# Run — 2026-12-17 — Studio paint and detail zoom

[web#1618](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1618) · [Studio contract](../../docs/architecture/components/encounter-studio.md#detail-zoom)

## Shipped

- Ground Paint and Erase are distinct from Region floor actions. Choosing a texture arms Paint. Manual zoom reaches detail in Layout and Studio 3D — [web#1618](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1618).

## Decided

- KirkDiggler wanted the region base in details and the brush for textures. Keep explicit ownership tools so authors can still extend or remove a room. Use screen scale for manual Layout zoom, not the fit multiplier alone. Keep camera framing and legacy camera limits intact — [web#1618](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1618).

## Found

- In Chrome, with Kitchen active, a 13-cell dirt stroke in South grounds stayed in South grounds. Erasing one cell restored grass and Undo restored the path. Manual Layout scale reached 160 CSS px per world unit; 3D reached 0.75 units and Show entire restored the previous overview. The floor benchmark added 20 cells per stroke — [web#1622](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1622).

## Mistaken

- Dirt did not resolve to stone. The old Paint button reassigned grass cells to Kitchen, whose default floor was stone. The first toolbar revision also put Erase offscreen at 1280 px; wrapping groups kept both brushes visible — [web#1618](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1618).

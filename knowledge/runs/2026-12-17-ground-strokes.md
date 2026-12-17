# Run — 2026-12-17 — Ground strokes across rooms

[web#1613](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1613)

## Shipped

- Layout routes a continuous ground stroke to the owners of its existing cells and commits the resulting draft once — [web#1613](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1613).

## Decided

- KirkDiggler separated texture painting from the active floor region because a path can cross rooms without transferring floor — [web#1613](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1613).

## Found

- Forecourt navigation left Kitchen active. Chrome painted rows 75–77 in Forecourt and 78–81 in South grounds with Kitchen still active; one Undo restored both — [web#1613](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1613).

## Mistaken

- Resolving ownership alone did not fill the gap between distant pointer samples. The ground brush now connects successive in-canvas samples and skips unowned cells — [web#1613](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1613).

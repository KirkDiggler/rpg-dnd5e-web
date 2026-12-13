# Run — 2026-12-13 — Studio keep navigation

Slice [web#1586](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1586) of [rpg-project#545](https://github.com/KirkDiggler/rpg-project/issues/545). Base: [web f0b61594](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/f0b6159487a8ca7ace7ff00aab06b4bf5000f6f2).

## Shipped

- Layout draws a repeating tile over the workspace and painted silhouettes; 3D Rooms uses the same region bounds as Layout — [web#1586](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1586).

## Decided

- KirkDiggler approved camera-only room navigation on 2026-12-13 because furnishing needs faster access, not restrictions on neighboring rooms or a new loading format — [web#1586](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1586).

- A room-list jump frames both views once; a map click targets only 3D so returning to Layout keeps the working paint area, including any subsequent pan — [review](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1587#discussion_r4906165932).

## Found

- On the reference keep, 37,628 grid descendants fell to 7; the local 16-event zoom sequence averaged 2,922 ms before and 854 ms after — [measurements](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1586).
- The benchmark's stroke must measure the repeat, not the remaining marker polygons — [game-dev#147](https://github.com/KirkDiggler/game-dev/issues/147).

## Mistaken

- A synthetic SVG slowdown did not establish Studio's bottleneck. Hiding and restoring the grid on the real keep isolated its contribution before changing the renderer — [web#1586](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1586).

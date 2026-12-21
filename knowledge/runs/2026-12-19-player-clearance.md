# Player clearance in the Forecourt

## Shipped

- [Gameplay room props](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1630) can fade locally around the moving character, as a whole obstruction, or not at all. Feel Dials defaults to Local, 1.51 clearance, 0.66 transparency and softness, 0.28 s in and 0.30 s out.

## Decided

- [Protect the local figure](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1630) rather than its destination, a selected enemy or the battlefield: a camera aid must not become a new source of knowledge. Use seven finite rays to the rendered body; an adjacent object inside the feather alone must stay solid.
- [Cache static placement bounds](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1630) until a pose or model changes to avoid repeating parent transforms during orbit. The existing material owner applies the screen-door fade after lighting, without changing input or opaque depth ordering.

## Found

- [Forecourt](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1630) at 1740×1000 in Chrome: 19 registered props; one pillar faded, 68 settled draws in each mode. Local/off/local warm rotations all gave 16.7 ms median frame intervals. This is a single room on the development GPU.

## Mistaken

- [The same partial fade on everything](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1630) left a dark crossbar and hanging strip across the opening. The approved treatment withdraws the complete banner finish on this exact pillar, not every asset with a similarly named material.

# Gameplay room cutaway

Slice [web#1625](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1625) of [world rendering](https://github.com/KirkDiggler/rpg-project/issues/1801), on [web c4f85686](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/c4f85686aa87b6cfa495baf53341451ff00f0660).

## Shipped

- Session structural wall sections facing the camera recede to a low foundation and outline. The Room cutaway dials also offer off, foundation and outline — [web#1625](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1625).

## Decided

- Follow connected seen floor, stopping at wall lines even through open doors, because an authored region can span multiple physical rooms. Intersect the result with seen wall stretches rather than inferring any new knowledge — [web#1625](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1625).
- Bind after lighting on a wall's owned material because camera movement should not rebuild walls or alter shared resources, fog, door input or Studio — [web#1625](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1625).

- Keep a wall intact above 16 disjoint spans to bound fragment uniforms without bridging fog. Screen-door opacity preserves opaque depth ordering. The horizontal facing threshold enters at 0.095 and leaves at 0.035 so grazing angles do not flicker — [web#1627](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1627).

## Found

- The furnished Gatehouse reported 63 seen cells before opening a door, 223 after opening, then 314 of 327 known after crossing. The cut switched on crossing, not on disclosure. Three warm 5.3-second rotations (hybrid/off/hybrid) all had 16.7 ms median browser frame intervals; the starting view used two extra outline draws — [web#1625](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1625).

## Mistaken

- A local U-shaped window still hid much of the room. A whole authored wall went too far: a single 90-unit wall served several spaces. Take only the bordering stretches and stop projected cell widths at T joins — [web#1625](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1625).

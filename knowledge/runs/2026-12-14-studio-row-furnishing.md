# Run — 2026-12-14 — Furnishing rows in Encounter Studio

Story [rpg-project#1787](https://github.com/KirkDiggler/rpg-project/issues/1787).

## Shipped

- Studio edits local footprint fields and blocking across a temporary selection without copying unrelated instance settings — [web#1588](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1588).
- Selected rows and Repeat support hex centers, custom distances and measured edge spacing; existing repeated groups can be re-spaced in place — [web#1592](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1592).
- Explicit per-asset browser presets supply new placement declarations in the placement transaction — [web#1593](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1593).

## Decided

- Kirk chose center-to-center hex steps and independent facing so drawing the second row backwards does not flip it — [web#1591](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1591).
- The first selected root anchors alignment, not the sorted root list; match rotation turns each table in place because correcting a facing must not disturb a row already laid out — [web#1589](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1589).
- Free spacing uses the farthest root from the first pick to define direction because a nearby table slightly out of line would skew the row more — [web#1592](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1592).
- Switching to width tiling unlocks facing to follow the stroke as before; leaving it locks facing so alternating strokes keep furniture oriented alike — [web#1591](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1591).

## Found

- In Chrome a 17-table group retained membership through a one-unit gap, a three-hex interval and Undo; the first center distance changed from 1.665 to 2.665 to 5.196 scene units and back to 2.665 — [web#1592](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1592).

## Mistaken

- The pointer test supplied a fresh floor hit on every move. Outside the mesh, capture replayed the original hit and collapsed eight preview copies to one; the live ray now supplies the drag point — [web#1591](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1591).

# Run — 2026-12-03 — Wall construction from the overview

## Shipped

- Build → 3D → Wall replaces the ordinary placement palette with Walls, Windows & sections and Doors. A floor drag previews the wall’s dimensions; a static section or attached door fits at the pointer on an existing wall. Each goes through the existing document transaction — [slice](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1531).

## Decided

- Start hex snap, corner snap and right angles checked in the shared wall editor because the operator routinely enables them in both views. Turning one off is an editor choice, not site content — [operator refinement](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1531#issuecomment-7387660374).
- Filter 3D wall bodies by declared body fit inside the existing repeatable list; a searchable name is not a fitting capability. Keep the Layout catalog intact for existing authored appearances — [slice](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1531).

## Found

- The default 3D floor drag submitted the legacy one-shot creation callback. Studio already owns a guarded creation intent that stays armed and commits a corner adjustment in the same edit — [base owner](https://github.com/KirkDiggler/rpg-dnd5e-web/blob/773847f9/src/concepts/world-building/WorldBuildingConcept.tsx#L1880-L1963).

## Mistaken

- Texture-repeat snapping for a door is not the wall’s hex/corner/angle setting. Turning it on by default would refuse the first doorway on a wall with no authored finish, because that wall has no texture chart — [door fitter](https://github.com/KirkDiggler/rpg-dnd5e-web/blob/773847f9/src/concepts/world-building/doorwayPlacement.ts#L47-L68).

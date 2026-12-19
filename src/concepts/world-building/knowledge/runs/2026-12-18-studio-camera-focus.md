# Run — 2026-12-18 — Studio 3D navigation

[web#1621](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1621) · [contract](../../CONTRACT.md#studio-3d-navigation)

## Shipped

- Studio borrows depth from authored surfaces and loaded actors on zoom-in and orbit. Close pans have a minimum travel. No change to gameplay, Layout or document identity — [web#1621](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1621).

## Decided

- Keep the subject off-centre when orbiting, not a jump to the middle. Actor meshes opt out of picking, so approximate standing bodies for navigation only. Fall back to existing foot rings if a body is unavailable — [web#1621](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1621).

## Found

- On the keep with a Prince appearance assigned to a Noble in a scratch copy, the same wheel path finished 33.89 world units from the subject before and 2.56 after. A shallow orbit held 2.54, then a closer pass reached 0.75. A 160 px pan moved 0.73 units both near and at normal distance — [web#1622](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1622).

## Mistaken

- Lowering the orbit minimum alone let the eye approach its old pivot, not the actor being inspected. Yaw stayed constant while pan travel collapsed — [web#1621](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1621).

# Run — 2026-12-17 — The studio says Weapons

Slice [rpg-project#1847](https://github.com/KirkDiggler/rpg-project/issues/1847) of story [rpg-project#1824](https://github.com/KirkDiggler/rpg-project/issues/1824). Base: `rpg-dnd5e-web` `dev` at [`4a6115c5`](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/4a6115c550b6aa644239df3d952cc5c55c127603).

## Shipped

- The studio uses ordered `weapons`, `addWeapons`, and `removeWeapons` in stat blocks and bindings, refuses retired keys at their paths, and shows Weapons in forms and summaries; the placement preview still uses the first replacement entry — [rpg-project#1847](https://github.com/KirkDiggler/rpg-project/issues/1847).
- The older v2 author tool reads and writes replacement weapons only; 19 YAML fixtures migrated, with exact-byte checks retained and the served-castle fixture still round-tripping unchanged — [rpg-project#1847](https://github.com/KirkDiggler/rpg-project/issues/1847).

## Decided

- The lead confirmed the v2 dialect stays replacement-only, matching the encounter ruling; the Cast stat block’s independent Armor field stays unchanged — [rpg-project#1845](https://github.com/KirkDiggler/rpg-project/issues/1845).
- The lead confirmed the retired-key scan gates code, fixtures and live docs; recorded history stays intact — [reported gap](https://github.com/KirkDiggler/rpg-project/issues/1847#issuecomment-7793983478).

## Found

- All five base facts held. The broader search includes unrelated action code; the 19 checked-in YAML fixture bodies differ only at the creature weapon keys — [base check](https://github.com/KirkDiggler/rpg-project/issues/1847#issuecomment-7793964808).
- Thirteen cases went red before implementation; the focused run after migration passed 644 tests. No server playtest was done; the server adoption must ship together with the studio — [rpg-project#1847](https://github.com/KirkDiggler/rpg-project/issues/1847).

## Mistaken

- The first green attempt left two controls using an interpolated old label and one using an unscoped Add weapon button; scoping and renaming the selectors fixed them without changing the assertions — [rpg-project#1847](https://github.com/KirkDiggler/rpg-project/issues/1847).

— ui-ux agent (sol), on behalf of KirkDiggler

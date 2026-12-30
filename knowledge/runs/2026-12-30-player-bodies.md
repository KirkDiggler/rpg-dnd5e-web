# Run — 2026-12-30 — Player Bodies S6 creation and play

Slice [rpg-project#1981](https://github.com/KirkDiggler/rpg-project/issues/1981) of [rpg-project#1971](https://github.com/KirkDiggler/rpg-project/issues/1971). Base: `dev` at [c5670868](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/c5670868).

## Shipped

- Render body choices in creation and resolve the selection in previews, sheets, portraits and local and observed player models — [castle walk](https://github.com/KirkDiggler/rpg-project/issues/1971#issuecomment-8234434670).

## Decided

- Never fall back to the original model when a selected variant is unavailable because that would show a different body than the player saved — [identity contract](https://github.com/KirkDiggler/rpg-project/issues/1981).
- Use the catalog's body default only for an absent facial-hair choice because Kirk ruled on 2026-12-30 that switching bodies must not restrict or erase explicit styles — [creation walk](https://github.com/KirkDiggler/rpg-project/issues/1971#issuecomment-8234220330).

## Found

- The provider merge changes only the commit pin; the aggregate digest of 1,057 inputs is unchanged — [release verification](https://github.com/KirkDiggler/rpg-project/issues/1971#issuecomment-8234434670).

## Mistaken

- Switching bodies reused the preview model instance. Keying the model by catalog URL remounts it inside the existing camera; dwarf tests cover implicit and explicit beard choices — [picker regression](https://github.com/KirkDiggler/rpg-project/issues/1981).

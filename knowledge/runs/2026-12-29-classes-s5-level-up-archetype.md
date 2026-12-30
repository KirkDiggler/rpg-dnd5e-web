# Run — 2026-12-29 — Classes to level 3 S5 level-up archetype

Slice [rpg-project#1956](https://github.com/KirkDiggler/rpg-project/issues/1956) of story [rpg-project#1949](https://github.com/KirkDiggler/rpg-project/issues/1949). Base: `rpg-dnd5e-web` `dev` at [`7fb77a31`](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/7fb77a31aa372983eefd211c156daafcb45cf2bd).

## Shipped

- The protos pin moves to `v0.1.324` (commit `50a5331f`), the tag of slice 3's contract — [slice issue, step 1](https://github.com/KirkDiggler/rpg-project/issues/1956).
- `getSubclassInfo` and `getSubclassDisplayName` in `src/utils/displayNames.ts`: Champion has a name and one line; any other value reads as its enum name in title case — [slice issue, step 2](https://github.com/KirkDiggler/rpg-project/issues/1956).
- `ChoiceRenderer` draws a `subclassOptions` choice as an `EnumChoice` over the subclasses the server sends — [slice issue, step 3](https://github.com/KirkDiggler/rpg-project/issues/1956).
- `packChoiceSelection` packs `ChoiceCategory.SUBCLASS` into a `SubclassSelection` through `convertSubclassChoiceToProto` — [slice issue, step 4](https://github.com/KirkDiggler/rpg-project/issues/1956).
- `CharacterHeader` names a specified subclass after the class — [slice issue, step 5](https://github.com/KirkDiggler/rpg-project/issues/1956).

## Decided

- The header reads `Level 3 Human Fighter · Champion`, the subclass in its own span after the class, because step 5 says "show it with the class" and the identity line is where the class is — [slice issue, step 5](https://github.com/KirkDiggler/rpg-project/issues/1956).
- The display table is a `Partial<Record<Subclass, …>>` of names only; which subclasses may be picked comes from `SubclassOptions.available`, because the issue never accepts a client-kept list of subclasses — [slice issue, leave alone](https://github.com/KirkDiggler/rpg-project/issues/1956).
- `convertSubclassChoiceToProto(choiceId, subclass, source)` takes plain arguments, the shape of the expertise converter beside it, so no new type enters `src/types/choices.ts`, a file the issue does not list — [slice issue, step 4](https://github.com/KirkDiggler/rpg-project/issues/1956).

## Found

- `getFightingStyleInfo`, the shape step 2 copies, lives in `src/utils/enumRegistry.ts`, not `displayNames.ts`; the subclass helpers sit in `displayNames.ts` as step 2 names — [rests-on comment](https://github.com/KirkDiggler/rpg-project/issues/1956#issuecomment-8202878785).
- On a stack of rpg-api#1421 at `2aca05e9` with its own Redis, the sandbox `level-up-fighter` levelled 1 → 2 on this screen, took 900 experience in that Redis, was offered Martial Archetype with Champion only, had confirm held until the pick, and the sheet then read `Level 3 Human Fighter · Champion` with `900 / 2700` — [rpg-api#1421](https://github.com/KirkDiggler/rpg-api/pull/1421).
- Slice 4 is not on `dev` at the time of this run; the journey needs rpg-api#1421 — [rests-on comment](https://github.com/KirkDiggler/rpg-project/issues/1956#issuecomment-8202878785).

## Mistaken

- none observed — [slice issue](https://github.com/KirkDiggler/rpg-project/issues/1956).

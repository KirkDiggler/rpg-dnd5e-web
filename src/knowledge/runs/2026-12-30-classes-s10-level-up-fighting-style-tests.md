# Run — 2026-12-30 — Classes to level 3 S10 level-up fighting-style tests

Slice [rpg-project#1969](https://github.com/KirkDiggler/rpg-project/issues/1969) of story [rpg-project#1949](https://github.com/KirkDiggler/rpg-project/issues/1949). Base: `rpg-dnd5e-web` `dev` at [`c928d484`](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/c928d4844cb58c1b1ce568ca0fa199548e3575cb).

## Shipped

- `character/level-up/LevelUpView.test.tsx` gains "LevelUpView with a level that asks for a fighting style": the server's two offered styles render and two it did not offer do not, confirm is held until a pick, the pick is sent as category `FIGHTING_STYLE`, source `CLASS`, case `fightingStyle`, value `DUELING`, with no toast — [slice issue, path 1](https://github.com/KirkDiggler/rpg-project/issues/1969).
- `utils/choiceSelectionPacking.test.ts` gains a fighting-style case: a number packs under `fightingStyle`; a non-number returns null — [slice issue, path 2](https://github.com/KirkDiggler/rpg-project/issues/1969).
- No production file changes — [slice issue, path 3](https://github.com/KirkDiggler/rpg-project/issues/1969).

## Decided

- The fixture is a level 2 paladin offered Defense and Dueling, two of the six styles as the path asks; the screen never branches on class, so the class only sets the scene — [rests-on F2](https://github.com/KirkDiggler/rpg-project/issues/1969#issuecomment-8229236024).
- "Did not offer" is asserted on Archery and Protection, two of the four styles the fixture leaves out — [slice issue, tests](https://github.com/KirkDiggler/rpg-project/issues/1969).

## Found

- A hard-coded six-style list in the `fightingStyleOptions` arm of `ChoiceRenderer.tsx` fails the render test; the selection case `expertise` in `convertFeatureChoiceToProto` fails the packing test and the send test; dropping the `typeof style !== 'number'` guard fails the non-number test — [slice issue, mutants](https://github.com/KirkDiggler/rpg-project/issues/1969).
- Every new test passes on `dev` unchanged: the level-up screen already draws and sends a fighting style — [rests-on comment](https://github.com/KirkDiggler/rpg-project/issues/1969#issuecomment-8229236024).

## Mistaken

- none observed — [slice issue](https://github.com/KirkDiggler/rpg-project/issues/1969).

# Run — 2026-12-03 — the page says a key opened the door

Slice [rpg-project#1483](https://github.com/KirkDiggler/rpg-project/issues/1483) (step 3 of [rpg-project#1448](https://github.com/KirkDiggler/rpg-project/issues/1448)). Base: `rpg-dnd5e-web` `dev` at `182aa93e`.

## Shipped

- The wire format moves to v0.1.299, and the door notice reads "You unlock it with the <name>. The door swings open." when the unlock answer carries a key; a door act with a key and no roll reads "<who> unlocks the <door> with a key" in the log — [rpg-project#1483](https://github.com/KirkDiggler/rpg-project/issues/1483).

## Decided

- The key's name falls back to its item id when empty, as the issue says — [rpg-project#1483](https://github.com/KirkDiggler/rpg-project/issues/1483).
- The others are not told which key: the act carries only the key's id — [rpg-project#1483](https://github.com/KirkDiggler/rpg-project/issues/1483).
- A key-only lock's refusal uses the existing error path with no new wording — [rpg-project#1483](https://github.com/KirkDiggler/rpg-project/issues/1483).

## Found

- The studio's `ApproachDoc` (`src/author/dungeonYaml.ts`) has ability, tool and dc and no key field; a key way is not drawn there and was not touched — [rpg-project#1483](https://github.com/KirkDiggler/rpg-project/issues/1483).

## Mistaken

- none observed — [rpg-project#1483](https://github.com/KirkDiggler/rpg-project/issues/1483).

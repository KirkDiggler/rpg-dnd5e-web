# Run — 2026-12-03 — the opener's door words stay

Slice [rpg-project#1488](https://github.com/KirkDiggler/rpg-project/issues/1488) (step 3 of [rpg-project#1448](https://github.com/KirkDiggler/rpg-project/issues/1448)). Base: `rpg-dnd5e-web` `dev` at `6aada833`.

## Shipped

- A door act the member caused no longer clears the door notice their own click made; another member's, a creature's, or one naming no actor still does — [rpg-project#1488](https://github.com/KirkDiggler/rpg-project/issues/1488).
- A door is named without its site in an open, a close, a key and a roll, through one helper `doorWords` the barred case also uses — [rpg-project#1488](https://github.com/KirkDiggler/rpg-project/issues/1488).

## Decided

- The fix does not read the order of the response and the act: an own act never clears, and the member's next click does — [rpg-project#1488](https://github.com/KirkDiggler/rpg-project/issues/1488).
- The existing "door act clears door notice" test is edited: its door act is now another member's — [rpg-project#1488](https://github.com/KirkDiggler/rpg-project/issues/1488).

## Found

- The #1483 tests used a door id with no site and so passed while the walk showed the site key; a wire id carries one — [rpg-project#1488](https://github.com/KirkDiggler/rpg-project/issues/1488).

## Mistaken

- #1483 shipped without the wipe and the site key being seen, because its tests did not use a wire-shaped id or a landing act — [rpg-project#1488](https://github.com/KirkDiggler/rpg-project/issues/1488).

# Run — 2026-12-02 — Studio workspace: modular replay panels

Slice [web#1530](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1530) of [Watch a run](https://github.com/KirkDiggler/rpg-project/issues/1003), on [web dev at 7a38d205](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/7a38d205).

## Shipped

- Machine, Timeline and Trace share a keyboard-operated tab group and an expandable view. Both sizes use the same bound transport — [slice](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1530).

- The Timeline name opens Machine, and the fired arrow opens the source decision. All decisions filters without seeking; Go to this moment seeks the exact record — [operator look](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1530#issuecomment-7370398144).

## Decided

- Panel position owns no replay state: change subject without changing time, change time without changing subject, and keep the exact beat within a step. Wall controls and a layout editor are not part of this cut — [operator’s brief](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1530).

## Found

- Selecting another creature used to clear Follow’s row boundary. On a two-outcome step the fold silently showed the second outcome, even though the party-step number did not change — [base hook](https://github.com/KirkDiggler/rpg-dnd5e-web/blob/7a38d205/src/concepts/encounter-studio/useFollowGuard.ts#L69-L77).

## Mistaken

- Keeping the decision inspection inside the tab lost the evidence card on Expand; the regression test now jumps to a decision, expands it, and checks that the same evidence remains — [work PR](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1532).

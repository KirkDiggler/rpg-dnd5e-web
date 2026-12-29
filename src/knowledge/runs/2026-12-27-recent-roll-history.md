# Run — 2026-12-27 — Recent Rolls

[Web #1649](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1649) follows [grouped dice #1647](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1647).

## Shipped

- Compact action lines, expandable session history, and Just Happened links to the exact retained experience — [live HUD](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/51c674fa36aad13c05809c0c9838e7d5bedd5cf5).

## Decided

- KirkDiggler approved a lighter three-action reminder on 2026-12-27 because discarding an attack after 15 seconds prevented inspection; the remaining entries stay behind Recent Rolls in the mounted seat — [UI issue](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1649).
- A Story row opens dice only when the drawer has that experience. Other rows retain the Story reader because catch-up carries no local playback — [provider](https://github.com/KirkDiggler/rpg-dnd5e-web/blob/51c674fa/src/components/session/combat-experience/RollHistoryProvider.tsx).

## Found

- An attack that opened on a choice window uses the final swing’s Story ID but the opening experience ID. Session tests exercise both Spend and Keep — [session integration](https://github.com/KirkDiggler/rpg-dnd5e-web/blob/51c674fa/src/components/session/SessionEncounterView.test.tsx).

## Mistaken

- The first preview ordered the same events differently on the two sides of the screen. The reminders now use released Story order and icons — [alignment](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/2b57a2c6).

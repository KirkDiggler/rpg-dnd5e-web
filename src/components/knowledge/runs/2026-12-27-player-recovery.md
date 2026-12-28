# Run — 2026-12-27 — Player recovery

## Shipped

- Modular players rest face up in their fitted body and resume normal playback when healed — [player pose](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1648).
- A second tab can retire an unanswered live Death Save when the server ends that member’s turn — [second context](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1652).

## Decided

- Kirk approved the static pose on December 27; sampling the native idle on a private clone keeps bones and attachment sockets without a parallel catalog — [scope](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1648).
- The other tab cannot run continuation: only the roller receives the command response, so an accepted turn end retires event-only work without inventing a response — [diagnosis](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1652#issuecomment-8139353430).

## Found

- Both fighter tabs showed 8/12 HP and all three clients saw the fighter upright before any later action — [walk](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1648#issuecomment-8140665071).

## Mistaken

- Matching response bytes did not imply matching renders: the second tab still concealed the new values behind a death save — [reproduction](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1652).

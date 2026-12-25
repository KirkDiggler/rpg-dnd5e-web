# Run — 2026-12-24 — An attack can wait for an answer

## Shipped

- The [director](../../components/session/combat-experience/attackPlayback.ts) can start with the opening throw and attach the matching outcome later. [The handoff](../../playback/liveDice.ts) separates the lifetime of the entry from individual throws. The existing dock still submits the choice. This is the playback side of [#1642](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1642), not the history UI.

## Decided

- Use the [provider’s declared attack guarantee](https://github.com/KirkDiggler/rpg-project/issues/1933#issuecomment-8046647378) only with a matching live opening. Compare the original terms, not face counts, because a term can contain more than one rolled die. Release just the suffix and the supplied updated total. A trace-less legacy opening keeps the existing map path.
- Keep the experience open without an active throw because the time a player takes to decide is not a renderer failure. The original settlement permits the dock to display an otherwise authorized choice. It cannot answer it. The outcome can arrive independently on a slow seat.

## Found

- [Captured window and outcomes](https://github.com/KirkDiggler/rpg-toolkit/issues/3118#issuecomment-8046706117) exercise the [owner and witness sequences](../../components/session/combat-experience/attackWindow.test.ts). Both API spend and hold acceptance tests passed at the [test pin](https://github.com/KirkDiggler/rpg-api/pull/1416). This does not establish release availability or a live browser walk.
- Another tab can finish the choice before the local d20 settles. A roster refresh used to rearm the matching outcome. The [reconciler](../../components/session/combat-experience/presentation.ts) now keeps one pending release for both records.

## Mistaken

- Seeing the result advance did not prove a successful throw. Without matchMedia the test tray reported unavailable. The [route tests](../../components/session/SessionEncounterView.test.tsx) now require actual settlement for each throw and exactly one explicit React command.

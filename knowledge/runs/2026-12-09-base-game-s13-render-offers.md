# Run — 2026-12-09 — Base game S13: the web renders the server's offers and waits on the server's clock

Slice [rpg-project#1621](https://github.com/KirkDiggler/rpg-project/issues/1621) of story [rpg-project#1605](https://github.com/KirkDiggler/rpg-project/issues/1605). Web dev at [d22bdee9](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/d22bdee9981520eec85189b9296e263b2404e11c). Rests-on line: [first comment on the issue](https://github.com/KirkDiggler/rpg-project/issues/1621#issuecomment-7535961796).

## Shipped

- Protos pin `v0.1.309` -> `v0.1.310` (own commit, the gate run before anything else moved): `GameTable.offers` (a `TableOffers`, so absent is told from empty) and `GameTable.as_of`.
- `controlsFromOffers` (`tableOffers.ts`) is the one place the viewer's `TableOffers` become controls: a control per listed move, none for an unlisted move or an unknown `sends` (0, or a number outside the enum), keep needs `at_least` picks (0 is no minimum, never "keep none"; a keep still needs one pick), a cheat's dice and faces are its `pieces` and `faces`, `uses_left` absent is no limit, `uses_left` 0 draws nothing, present-and-empty draws no move.
- Offers are kept apart from the table (`useTables.answers`: offers, `as_of`, arrival time, order). A step from the stream never touches them. Every list read and every move answer records them, by ticket, so an older question never overwrites a newer answer.
- After a step for a table arrives, the offers are read again (`useStepOffersRefresh`): a burst of steps is ONE read (the ask waits one zero-delay task, one read at a time, steps that land while it is out are ONE trailing read, never a loop). The read takes the offers only: tables and queued steps are left alone, so a played-out step is never cut short.
- The auto-Show waits `not_before - as_of`, counted from when the answer ARRIVED (`showPlan`). `not_before` is never compared with the client's clock. A second answer for the same roll keeps the earliest due time (never later, never earlier than its own computation). No `as_of`: the beat from the roll's answer, as before. Offers present and no show listed: nothing is sent.
- The palm picker draws Turn only on the offer's `pieces` and lists only the offer's `faces`; the cheat's own `move` name is the Turn buttons' tooltip; the turns-left line is the offer's `uses_left`.
- A guard can be sat with only while the server offers the sit at that table.
- A table list refused FailedPrecondition (a run saved before the table changed) shows the server's own sentence where a refused move shows: the rest of the session view keeps working.

## Decided

- The derivation is KEPT as the fallback for a server that sends no `offers` (a server older than the offers can still be met). For the controls it lives in ONE place: the non-offers branch of `tableControls` in `tableState.ts`. Two smaller fallbacks: the show timing (`showPlan` says `fallback` with no offers, and also with offers when the show has a `not_before` but the answer has no `as_of`: `useCupShow` then uses the roll's answer as before), and the turns-left count from my own seat (`TablePanel.tsx`, only with no offers: with offers present the count is only an offered turn's `uses_left`). The keep hint likewise takes the game's minimum only with no offers. Delete them when no server without offers can be met.
- Review of this PR (fixes in the last commits): a press on a queued keep cancels it, whatever the cup says, and a direct keep goes only when the controls say it may; a face picker closes when a newer offer drops its die; a failed re-read is retried 1 s, 2 s, 4 s and then says so (below).
- When a re-read has failed past its retries the notice "The table could not be refreshed." with a "Try again" button shows in the table notice area, and the table is drawn with present-and-empty offers: Deal, Roll and Keep grey, Watch, Sit out and Leave gone, no Turn, and the automatic show waits. Stale controls are never drawn as current. Try again, or any later step, reads again; a success clears the notice. A refused list (the old-run sentence) is shown and not retried; a network error is never shown as that sentence.
- A re-read for offers goes through its own coalescer (`useStepOffersRefresh`), not the `tables` refresh key: that read replaces tables and drops queued steps older than it, which would cut the paced playback of a step short.
- Left to the client, as the issue names them. Each is pacing and none sends a move the server has not offered:
  - 2, the one-beat grace after a turn: the show goes `max(grace, server due)`, so the grace only ever lengthens the wait.
  - 3, a keep queued under the cup: armed under the cup with a die picked; it is sent only once the answer lists the keep with the picks satisfying `at_least`, and dropped when a newer answer than the one the cup lifted under does not list it.
  - 6, why a move is absent (the deal note): read from carried state (`sitting_out`), no rule derived.
  - 7, retry and deadline policy of a show: retry only follows the server's beat refusal, a beat later; deadline `max(beat, 5 s)`.

## Found

- The brief names `GameTable.offered: TableMoveOffer[]` (F3); the generated shape is `offers` (a `TableOffers`) plus `as_of`, as the proto comments say. Built on the generated shape.
- Offers ride only on a viewer's own answers (the list and a move answer): a step's table has none and its absence says nothing, so the answer record is separate from the stepped table.
- Follow-ups, not built: two cheats offered at once are two `TURN` offers and only the first is drawn (it never sends an unoffered turn); `SessionEncounterView`'s wiring has no test of its own (a test should assert: a move's answer's offers become the panel's controls; a table step makes one `ListTables`; a refused list shows its sentence in the notice area).
- The local gate on Node 22.16.0 fails 12 tests in 5 `scripts/` files (dockerWorkflow 3, generatePropCatalog 3, propOwnerSync 3, sync-game-assets 2, testGitEnvironment 1), every one `ERR_UNKNOWN_FILE_EXTENSION ".ts"` (needs Node 22.18+). The same 12 fail on the bare pin commit before any change of mine. The brief expected two; it is twelve, the same cause.

## The red-then-green history

| step                                 | red commit                                                                 | failing line                                                                                                                                                | green commit                                                          |
| ------------------------------------ | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| pin                                  | none (no test)                                                             | gate before and after                                                                                                                                       | `chore: pin rpg-api-protos v0.1.310`                                  |
| controls from offers                 | `test(red): the controls come from the server's offers...`                 | `tableOffers.test.ts:21 expected false to be true`                                                                                                          | `feat: the controls are drawn from the server's offers...`            |
| answers kept apart, old-run sentence | `test(red): useTables keeps the viewer's offers apart...`                  | `TypeError: Cannot read properties of undefined (reading 'get')` (`answers`); `expected undefined to be 'This table was saved before the table changed...'` | `feat: useTables keeps the viewer's offers apart...`                  |
| the show on the server clock         | `test(red): the show waits not_before minus as_of...`                      | `expected "vi.fn()" to not be called at all, but actually been called 1 times`                                                                              | `feat: the show waits not_before minus as_of...`                      |
| the panel                            | `test(red): the panel draws the server's offers...`                        | `TablePanel.offers.test.tsx expected false to be true`                                                                                                      | `feat: the panel draws the server's offers...`                        |
| re-read after a step, sit            | `test(red): after a step for a table arrives its offers are read again...` | `tableOffers.test.ts expected 2 to be +0`; `actsStepATable is not a function`                                                                               | `feat: a step for a table makes the viewer's offers be read again...` |

Tests that could not be red: the "absent offers behave as today" pins (`tableOffers.test.ts`, `useCupShow.test.ts` no-`as_of` and no-offers cases, the panel's no-offers case) pass before and after by design; each fails if the fallback branch is deleted. The wiring in `SessionEncounterView.tsx` (`answer=` passed to the panel, `listRefusal` passed to `TableNotice`, `moveAtTable` recording the answer) has no test of its own: the mutant that would fail it is not passing those props, and no test renders that view with tables. The hook behind each is tested (`useTables` answers and `listRefusal`; `TablePanel` with an `answer`).

No existing assertion was changed. Existing tests are untouched; new ones are in `tableOffers.test.ts`, `TablePanel.offers.test.tsx`, `tableOffersRefresh.test.tsx`, and added cases in `useTables.test.ts` and `useCupShow.test.ts`.

## Gate

```
format:check  All matched files use Prettier code style!
lint          0 errors, 6 warnings (all pre-existing, none in files I touched)
typecheck     tsc -b --noEmit: no output
build         built in 20.03s (the 500 kB chunk warning is the known one)
tests         3092 suites, 12605 tests: 12562 passed, 12 failed (the 12 above, ERR_UNKNOWN_FILE_EXTENSION only)
```

## Visible differences (for the operator)

0. Greyed or gone: with offers, Deal, Roll and Keep stay drawn and grey when not offered; Watch, Sit out, Deal me in and Leave disappear when not offered.
1. Controls appear exactly when the server offers them. On a server that sends offers a player waiting for his turn sees Watch when the server offers it (and not otherwise); Leave, Sit out and Deal me in draw only when listed; Roll, Deal and Keep follow the list. With the same table state the server lists the same moves, so nothing changes in an ordinary hand; it differs only where the table's own state and the server's list disagree.
2. Sit: clicking a guard sits only while the server offers the sit at that table (a closed, full or barring table offers none, and the click is the guard's own interact, as it is for a guard with no table). Too-far is still a refusal in words.
3. The palm: Turn buttons only on the dice the offer lists, and the face picker only the faces it lists. The die's own face is still not drawn. The cheat's own name is the Turn buttons' tooltip.
4. "Turns left this hand: N" is the offer's `uses_left` while a turn is offered; no count when it has no limit.
5. The keep hint reads "(at least N)" with the offer's N; with a 0 minimum it says "Pick the dice you keep".
6. The show goes the server's `not_before - as_of` after the answer arrived, not by the laptop's clock; it goes only while the server lists a show.
7. A keep queued under the cup goes when the next answer lists the keep, and quietly drops if that answer does not. Pressing the button again cancels it.
8. A run saved before the table changed shows "This table was saved before the table changed; start a new run to play at it." where a refused table move shows (the notice area), instead of a missing table.
9. Not visible, on the wire: one extra `ListTables` read per burst of table steps, also on a server that sends no offers.
10. The keep hint drops "(at least 0)" when the game's minimum is 0.

## Try it

Run the web `dev` stack against the API with S7b/S12/S8c merged, then:

1. Walk to the mess hall table and sit. Deal, roll, watch the cup lift after the same beat as before (Show goes by itself). Pick dice and Keep.
2. Sit out and see Deal me in; deal yourself in. While another seat has the turn, check Watch is there while the server offers it.
3. Palm: with the cheat, press Turn on a die. Only the dice and faces the palm can turn are drawn; "Turns left this hand" counts down when the palm is limited.
4. Queue a Keep under the cup (pick dice and press Keep before the cup lifts): it goes when the cup lifts.
5. Open a run saved before the table changed: the sentence shows where the table would be, and the rest of the scene works.

— mini-game agent (sonnet), on behalf of KirkDiggler

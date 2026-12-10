# The table panel

How the web draws a game table: the panel a seated player plays at, the
read-only view the studio replays, and the words both say.

## What it does, and what it must not

The panel renders what the server sends and nothing else. The inputs are a
`GameTable`, the viewer's offers on it (`TableOffers`), and a stream of
`TableStepAct` steps. The panel draws them and sends back the one move the
player picked.

No rule of any game lives here. The web does not work out whose turn it is,
what a move costs, who won, or whether a move is legal. A button exists when
the server offers its move. A move is sent exactly as it was offered. The
server judges it and the panel shows the server's sentence when it refuses.

Two things are drawn from the table alone, with no offer behind them: the
fallback controls for a server that sends no offers (see "An older server"),
and the dice furniture, which is gated on the game's own dice count.

## Reading order

Read these in order. Each line says what the file is for.

### Getting the tables

1. `src/api/useTables.ts` holds the tables the viewer can see. It reads them
   with `ListTables` when the session opens, keeps them current from table
   steps (`acceptActs`, one step on screen per `TABLE_STEP_PACE_MS`), and
   exposes `tables`, `playing`, `behind`, `caughtUp`, `answers`, `refused`,
   `listRefusal`, `refreshOffers`, `refetch`, `ticket` and `noteAnswer`.
2. The viewer's answers live in `answers`, one `ViewerAnswer` per table
   (`tableOffers.ts`): `offers`, `asOf`, `watchingNext`, `arrivedAt`, `seq`.
   They are written only from the viewer's own reads: `ListTables` and the
   answer to a move. A step's table never writes them.
3. `ListTablesResponse.refused` is kept as `refused`. `TablesRefused.tsx`
   draws each refused table as `<table id>: <words>`, with the words as the
   server sent them and no controls.
4. `tableListRefresh.ts` says when to read again. `useTableListRefresh` reads
   the list when the viewer's sight may have changed (a walk, a door, a step
   for a table not in the list). `useStepOffersRefresh` reads the offers again
   after any table step, because a step carries none of the viewer's offers.
   It retries after 1 s, 2 s and 4 s, then reports failure.
5. `staleSafe` (`tableOffers.ts`) turns a failed offers read into present and
   empty offers with no watch mark. The panel then draws no move controls
   until a read succeeds. `TableRefreshNotice` (`TableNotice.tsx`) offers
   "Try again".
6. `useTableHands.ts` reads the past hands of a sitting (`pastHands`) with its
   own `ListTables`, because a step never carries them.
7. `SessionEncounterView.tsx` wires all of this: `useTables`,
   `useStepOffersRefresh`, `useTableHands`, `useTableMove`, `TablesRefused`,
   `TableNotice`, `TableRefreshNotice` and `TablePanel`.

### Drawing the table

1. `TablePanel.tsx` is the panel a seated player sees. It holds the pickers
   for dice and turns and mounts the parts below.
2. `TableView.tsx` draws the table itself: header, money line, the scoring
   legend (dice games only), the status line, the result of the last hand,
   the seats, the table-wide scores and the current step line.
3. `TableSeats.tsx` draws one row per seat: badges, name, role, coins, kept
   dice and total (dice games only), and that seat's own scores.
4. `TableResult.tsx` and `tableResult.ts` draw and word the result of a hand.
5. `TableHands.tsx` draws "Hands this sitting" from `pastHands`.
6. `TableDice.tsx` draws the dice of the seat whose turn it is, the one
   control per die and per face-turning offer, and the face picker. It draws
   nothing unless the game lists dice.
7. `DieFace.tsx` draws one die face.
8. `TableControls.tsx` draws the buttons. `tableOffers.ts` and `tableState.ts`
   decide which exist (see "Controls come from offers").
9. `ownSeat.ts` keeps what only the viewer's own seat is told. A step's table
   carries the viewer's `watching` and `turned` flags for no one, so
   `useOwnSeatFlags` holds them for the hand. `usePrivateLines` keeps the
   viewer's private step lines until the next hand.
10. `useCupShow.ts`, `usePlayOn.ts`, `useTurnPicker.ts`, `useAutoShowNotice.ts`
    and `useTurnNotice.ts` are the moves the client sends by itself or holds
    open (see "Moves the client sends").

### Saying a step

1. `tableStepLine.ts` turns one `TableStepAct` into one line (eyebrow,
   headline, detail, tone) for the player. A kind it does not word returns
   `null` and draws nothing.
2. `tableAuthorLine.ts` does the same for the studio, in the third person. It
   also gives the timeline its glyph (`tableStepMark`) and word
   (`tableStepWord`). Kinds it does not name itself fall through to
   `tableStepLine`, and a kind neither names reads "A table step the studio
   cannot name yet".
3. `TableReplay.tsx` and `tableReplay.ts` are the studio's replay of a
   recorded table: `TableView` plus a read-only `TableDice`, through a chosen
   seat's eyes.

### Sending a move

1. `src/api/useTableMove.ts` defines `TableMove` and sends it with
   `sessionClient.tableMove`.
2. `tableRefusal.ts` turns a refusal into a sentence a player reads.
3. `sitOrInteract.ts` handles a click on a creature that also holds a guard
   seat: its own interaction first, a sit only if it offers nothing.

## Controls come from offers

The server lists the moves it will accept from the viewer in
`TableOffers.moves`. Each has `sends` (which request arm), `move` (the
game's own word for it) and optional detail. `controlsFromOffers` in
`tableOffers.ts` reads that list and nothing else.

| Control               | Drawn when the offers list                                                              | Sends                          |
| --------------------- | --------------------------------------------------------------------------------------- | ------------------------------ |
| Deal                  | Always drawn. Enabled when the offers list `DEAL`                                       | `deal`                         |
| Roll                  | Drawn when the game lists dice. Enabled when the offers list `ROLL`                     | `roll`                         |
| Keep                  | Drawn when the game lists dice. Enabled when the offers list `KEEP` and dice are picked | `keep` with the picked dice    |
| Show                  | `SHOW`. No button: `useCupShow` sends it                                                | `show`                         |
| Watch                 | `WATCH`, and the viewer is not marked to watch the next hand                            | `watch`                        |
| Sit out or Deal me in | `SIT_OUT` or `SIT_IN`                                                                   | `sitOut` with `out`            |
| A play                | `PLAY`, one button per offer, labelled by the offer's `move`, in order                  | `play` with that `move`        |
| A turn                | `TURN`, one control per offer per die in its `pieces`                                   | `turn` with the offer's `move` |
| Leave                 | `LEAVE`                                                                                 | `leave`                        |
| Sit (guard seat)      | `SIT` on the table (`sittableGuards`)                                                   | `sit`                          |

Rules for each:

- **Play.** The label is the offer's own `move`. What is sent is that name,
  unchanged. An offer with an empty `move` draws no button.
- **Turn.** An offer draws controls only while it has uses left (`usesLeft` is
  not 0), lists at least one piece and lists at least one face. Each control
  is labelled by the offer's `move`, or "Turn" when the offer has none. With
  one offer the accessible name is "Turn die N". With two or more it is "Turn
  die N (move)". Opening a control opens a picker limited to that offer's
  `faces`. The request carries that offer's `move` as `TableTurn.move`. An
  offer with an empty `move` sends an unnamed turn.
- **Turns left.** With one turn offer the panel draws "Turns left this hand: N"
  from that offer's `usesLeft`. With two or more it draws one line per offer
  that has a count, each led by the offer's `move`. A spent offer is not on
  the wire, so a spent move draws nothing.
- **Dice furniture.** `gameListsDice` (`gameListsDice.ts`) is `game.dice > 0`.
  It is the single read. Roll, Keep, the dice area, seat totals and kept
  dice, the scoring legend, and a result's totals and kept dice are drawn only
  when it is true. A table with no game reads as no dice.
- **Scores.** `GameTable.scores` is drawn as given. A score with no
  `memberId` is a table-wide line under the legend. A score with a
  `memberId` sits on that seat's row. Order is the server's.
- **Watch mark.** When the viewer's answer has `watchingNext`, the Watch
  button gives way to the mark "Watching the next hand". The mark comes from
  the viewer's own answer only, never from a step's table, and the web never
  remembers its own click.
- **Deal label.** "Deal the next hand" while a hand's result shows, otherwise
  "Deal".

## Moves the client sends

- **Roll, keep, deal, watch, sit out, leave, play, sit.** Sent when the
  player presses the button. `SessionEncounterView` sends through
  `handleTableMove`, which clears the notice, sends, and shows the server's
  sentence on refusal.
- **Show.** `useCupShow` sends it when the viewer's roll is under the cup. It
  sends only while the server lists `SHOW`. It waits `not_before - as_of`,
  counted from when the answer arrived, so the viewer's clock is never
  compared with the server's. It tries again after a refusal for being early.
- **Keep under the cup.** A keep pressed under the cup is queued and sent when
  the cup lifts, and only if the server lists `KEEP` then.
- **Turn.** `useTurnPicker` holds the open picker, sends the turn with a
  deadline of the beat (at least 5 s), and closes on any result. A turn that
  lands starts a grace of one beat before the auto-Show.
- **Play on.** `usePlayOn` sends `play_on` when the server lists it and its
  wait has ended, so a table moves on after a guard's wait. One nudge per
  offer. It stops after `PLAY_ON_MAX_REFUSALS` refusals.

Every sent move is also an answer: `moveAtTable` takes a ticket, sends, and
`noteAnswer` records the answer's offers and `watchingNext`. An older answer
never replaces a newer one.

## An older server

A server may omit any of these fields, and an omitted field draws as the
panel drew without it.

- No `refused`: no refused rows.
- No `scores`: no score lines.
- No `watching_next`: the Watch button, no mark.
- No `PLAY` offers: no play buttons.
- A `TURN` offer with an empty `move`: the button says "Turn" and sends an
  unnamed turn.
- No `offers` on the answer at all: `tableControls` reads the table alone.
  Deal is drawn when no hand is open and the viewer is not sitting out. Roll
  is drawn on the viewer's turn before a roll. Watch is drawn in a hand until
  the viewer's seat says it watched. A turn is drawn from the table's `cheats`
  list. Sit out and Leave are always drawn. This is the one place the table
  alone decides a control.
- No `OUT`, `SAVED`, `SAVE_WORKING` or `WATCH_NEXT` steps: those lines are
  never drawn.

## One followed example: pressing `palm` on a die

The viewer holds a roll under the cup. The server lists one `TURN` offer:
`move: "palm"`, `pieces: [0, 2]`, `faces: [2, 4, 5]`, `usesLeft: 2`.

1. The offer arrives in `answers` for the table (from `ListTables` or the
   answer to the roll). `TablePanel` passes `answer.offers` to
   `tableControls`, and `controlsFromOffers` builds `controls.turns` with one
   entry for `palm`.
2. `TableDice` draws a button labelled `palm` on dice 1 and 3 only. The
   accessible name is "Turn die 1" and "Turn die 3".
3. A press calls `onTurnStart(0, "palm")`. `useTurnPicker.start` stores the
   die and the offer's name, and the auto-Show is held while the picker is
   open.
4. `TableDice` draws "Turn die 1 (a 5) to:" with the offer's faces except the
   one the die shows: 2 and 4.
5. Pressing 4 calls `useTurnPicker.choose(4)`. It calls the panel's `onTurn(0,
4, { timeoutMs, move: "palm" })`.
6. `SessionEncounterView` sends `tableMove` with `move: { case: "turn",
value: { index: 0, face: 4, move: "palm" } }`.
7. The answer is recorded by `noteAnswer`. The new offers redraw the controls
   and the "Turns left this hand" line from the offer's new `usesLeft`. A spent
   offer is gone from the list, so its controls disappear.
8. A `TURNED` step reaches the mover alone. `usePrivateLines` keeps its line
   ("You turn a 5 to a 4. <skill> <total>.", with the roll's working) under
   "Yours alone this hand". `useOwnSeatFlags` keeps the seat's `turned` flag.
   A friend who saw it gets a `SPOTTED` step.
9. The step also triggers `useStepOffersRefresh`, which reads the offers again.
   If the read fails past its retries, `staleSafe` empties the controls and
   `TableRefreshNotice` appears.

## What is drawn, and from which field

| On screen                             | Wire field                                                                     | File                                                |
| ------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------- |
| Table list, readable tables           | `ListTablesResponse.tables`                                                    | `api/useTables.ts`                                  |
| A table the server could not read     | `ListTablesResponse.refused` (`tableId`, `words`)                              | `TablesRefused.tsx`                                 |
| Header "<table> · <game>"             | `GameTable.name`, `game.name`                                                  | `TableView.tsx`                                     |
| Stake, pot, carried pot, hands played | `stakeCopper`, `hand.potCopper`, `carryCopper`, `handsPlayed`                  | `TableView.tsx`                                     |
| Scoring legend                        | `game.faceScores`, `game.lowWins` (only if `game.dice > 0`)                    | `TableView.tsx`                                     |
| Status line                           | `hand`, `hand.activeMemberId`, `lastHand.handNumber`                           | `TableView.tsx`                                     |
| Seat row, button, coins               | `seats[]` (`memberId`, `guard`, `purseCopper`, `sittingOut`), `buttonMemberId` | `TableSeats.tsx`                                    |
| Seat's kept dice, total, done, cup    | `hand.seats[]` (`kept`, `total`, `done`, `underCup`)                           | `TableSeats.tsx`                                    |
| Table-wide score                      | `scores[]` with empty `memberId`                                               | `TableView.tsx`                                     |
| Seat score                            | `scores[]` with the seat's `memberId`                                          | `TableSeats.tsx`                                    |
| Result of the last hand               | `lastHand` (`seats`, `winnerMemberIds`, `paid`, `carryCopper`, `voided`)       | `TableResult.tsx`, `tableResult.ts`                 |
| Past hands                            | `GameTable.pastHands`                                                          | `TableHands.tsx`, `api/useTableHands.ts`            |
| Dice area and the viewer's roll       | `hand.seats[].rolled`, `underCup`, `game.dice`, `game.sides`                   | `TableDice.tsx`                                     |
| Keep hint                             | `KEEP` offer's `atLeast`                                                       | `TableDice.tsx`, `tableOffers.ts`                   |
| Deal, Roll, Keep, Watch, Leave        | `offers.moves[].sends`                                                         | `tableOffers.ts`, `TableControls.tsx`               |
| A play button                         | `PLAY` offer's `move`                                                          | `tableOffers.ts`, `TableControls.tsx`               |
| A turn control, its faces, its count  | `TURN` offer's `move`, `pieces`, `faces`, `usesLeft`                           | `tableOffers.ts`, `TableDice.tsx`, `TablePanel.tsx` |
| Sit out or Deal me in                 | `SIT_OUT`, `SIT_IN` offers                                                     | `tableOffers.ts`                                    |
| Sit at a guard seat                   | `SIT` offer                                                                    | `tableState.ts` (`sittableGuards`)                  |
| Watch mark                            | `GameTable.watchingNext` on the viewer's own answer                            | `api/useTables.ts`, `TableControls.tsx`             |
| When to show, when to nudge           | `SHOW` and `PLAY_ON` offers' `notBefore`, `GameTable.asOf`                     | `tableOffers.ts`                                    |
| Show beat                             | `game.rollBeatSeconds`                                                         | `TablePanel.tsx`, `useTurnPicker.ts`                |
| Step line                             | `TableStepAct.kind` and its fields                                             | `tableStepLine.ts`                                  |
| A save's total                        | `TableStepAct.move`, `total` (kind `SAVED`)                                    | `tableStepLine.ts`                                  |
| A save's working, for the saver       | `TableStepAct.roll`, `move` (kind `SAVE_WORKING`)                              | `tableStepLine.ts`                                  |
| A seat put out                        | `TableStepAct.move` (kind `OUT`)                                               | `tableStepLine.ts`                                  |
| A seat's own fold                     | kind `FOLDED`                                                                  | `tableStepLine.ts`                                  |
| A marked watch                        | kind `WATCH_NEXT`                                                              | `tableStepLine.ts`                                  |
| Refused move                          | the error's sentence                                                           | `tableRefusal.ts`                                   |

## Which steps draw a roll's working

- `WATCHED`, for the watcher alone: the roll's expression and dice.
- `TURNED`, for the turner alone: the roll's expression and dice.
- `SAVE_WORKING`, for the saver alone: the expression, the dice (the whole
  pool as rolled when more dice were rolled than kept, written "15 of 15,
  15"), and the roll's advantage or disadvantage by the source's own name.
  This reuses `termDiceText` and `influenceWords` from
  `combat-experience/describeAct.ts`.
- `SAVED` draws the move and the total, never a working, even if a roll is on
  the wire.
- `OUT` draws the seat and the move's name, never a roll.
- `WATCH_NEXT` draws the marker's own line only, never a roll.
- Another seat's `WATCHED`, `TURNED`, `SAVE_WORKING` and `WATCH_NEXT` draw
  nothing for the viewer. The studio's author line names the seat instead.

`PRIVATE_KINDS` in `ownSeat.ts` (`WATCHED`, `TURNED`, `SPOTTED`,
`SAVE_WORKING`) are the lines kept under "Yours alone this hand".

## Wording the screen owns

These words are written in the web, not sent by the server. Words that come
from the server (a move's name, a table's words, a score's name, a refusal's
sentence) are not listed. "Marked" is whether the code calls the words a
placeholder.

### Controls and notices

| Words                                                                  | File:line                                  | Marked       |
| ---------------------------------------------------------------------- | ------------------------------------------ | ------------ |
| Deal / Deal the next hand                                              | `tableOffers.ts:87`, `tableState.ts:159`   | no           |
| Roll                                                                   | `TableControls.tsx:57`                     | no           |
| Keep / Keeping when the cup lifts…                                     | `TableControls.tsx:71`                     | yes (`:70`)  |
| Watching the next hand                                                 | `TableControls.tsx:77`                     | yes (`:76`)  |
| Watch                                                                  | `TableControls.tsx:87`                     | no           |
| Sit out / Deal me in                                                   | `tableOffers.ts:101`, `tableOffers.ts:103` | no           |
| Leave                                                                  | `TableControls.tsx:119`                    | no           |
| You are sitting out. Another seated player deals, or deal yourself in. | `tableOffers.ts:91`, `tableState.ts:163`   | no           |
| Turn (a control with no offer name)                                    | `TableDice.tsx:142`                        | no           |
| Turn die N / Turn die N (move)                                         | `TableDice.tsx:132`                        | no           |
| Turn die N (a F) to:                                                   | `TableDice.tsx:161`                        | no           |
| Turn to F                                                              | `TableDice.tsx:173`                        | no           |
| Cancel                                                                 | `TableDice.tsx:186`                        | no           |
| Pick the dice you keep / … (at least N)                                | `TableDice.tsx:193`                        | no           |
| Roll your dice                                                         | `TableDice.tsx:95`                         | no           |
| Your roll                                                              | `TableDice.tsx:94`                         | no           |
| Your roll is under the cup. The table has not seen it yet.             | `TableDice.tsx:92`                         | no           |
| Waiting for X to roll                                                  | `TableDice.tsx:98`                         | no           |
| Turns left this hand: N                                                | `TablePanel.tsx:399`                       | no           |
| No turns left this hand                                                | `TablePanel.tsx:398`                       | yes (`:396`) |
| move: Turns left this hand: N                                          | `TablePanel.tsx:391`                       | no           |
| Yours alone this hand                                                  | `TablePanel.tsx:422`                       | no           |
| The table could not be refreshed. / Try again                          | `TableNotice.tsx:45`, `TableNotice.tsx:47` | no           |
| The table could not be reached. Trying again.                          | `useAutoShowNotice.ts:6`                   | no           |

### Table, seats and results

| Words                                                                        | File:line                                 | Marked |
| ---------------------------------------------------------------------------- | ----------------------------------------- | ------ |
| Between hands: any seated player can deal                                    | `TableView.tsx:48`                        | no     |
| Hand N is over                                                               | `TableView.tsx:47`                        | no     |
| The hand is settling                                                         | `TableView.tsx:50`                        | no     |
| Your turn / X's turn                                                         | `TableView.tsx:51`, `TableView.tsx:52`    | no     |
| Stake … a hand · Pot … · Carried to the next pot … · Hands played N          | `TableView.tsx:79`–`85`                   | no     |
| Scores 1→a 2→b … · lowest/highest total wins                                 | `TableView.tsx:89`                        | no     |
| Button / Turn / Sitting out / Not in this hand / Done                        | `TableSeats.tsx:34`–`38`                  | no     |
| Guard / Player                                                               | `TableSeats.tsx:63`                       | no     |
| Under the cup                                                                | `TableSeats.tsx:82`                       | no     |
| Total N                                                                      | `TableSeats.tsx:86`, `TableResult.tsx:53` | no     |
| Winner                                                                       | `TableResult.tsx:34`                      | no     |
| no dice kept                                                                 | `TableResult.tsx:51`                      | no     |
| X win(s) … with a total of N                                                 | `tableResult.ts:57`, `tableResult.ts:61`  | no     |
| A and B split the pot, …each                                                 | `tableResult.ts:71`, `tableResult.ts:73`  | no     |
| No one took the pot / The hand is over                                       | `tableResult.ts:37`, `tableResult.ts:41`  | no     |
| … carries to the next hand                                                   | `tableResult.ts:34`                       | no     |
| Part of this result could not be read                                        | `tableResult.ts:11`                       | no     |
| Hands this sitting / Reading the hands… / No hands finished yet this sitting | `TableHands.tsx:101`, `:108`, `:111`      | no     |
| Hand N · winners · total n · pot …                                           | `TableHands.tsx:29`–`47`                  | no     |

### Step lines for the player (`tableStepLine.ts`)

| Words                                             | Line    | Marked |
| ------------------------------------------------- | ------- | ------ |
| X sits down at the table                          | 76      | no     |
| X leaves the table                                | 78      | no     |
| X sits out the next hand                          | 80      | no     |
| X will be dealt in                                | 82      | no     |
| X deals a hand · Pot …                            | 84      | no     |
| X's turn                                          | 86      | no     |
| X rolls … / X rolls under the cup                 | 88, 90  | no     |
| X shows … · X took a while to lift the cup        | 93–94   | no     |
| You are watching the table. Perception N.         | 103     | no     |
| You turn a F to a G. <skill> N.                   | 112     | no     |
| X saw Y turn a die.                               | 122     | no     |
| X <move>: N (a save's total)                      | 127     | no     |
| You <move>: N (a save's working)                  | 131     | no     |
| You marked a watch for the next hand              | 136     | yes    |
| X keeps … · Final total N / Total so far N        | 140–141 | no     |
| X folds                                           | 145     | no     |
| X is out (<move>)                                 | 148     | no     |
| X wins …                                          | 150     | no     |
| The hand is over                                  | 152     | no     |
| No one takes the pot · … carries to the next hand | 154     | no     |
| The button passes to X                            | 156     | no     |

### Step lines in the studio (`tableAuthorLine.ts`)

| Words                                                                                                                                                                                                                                  | Line                            | Marked |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ------ |
| X watches the table. Perception N.                                                                                                                                                                                                     | 38                              | no     |
| X turns a F to a G (die D). <skill> N.                                                                                                                                                                                                 | 46                              | no     |
| X saw Y turn a die.                                                                                                                                                                                                                    | 54                              | no     |
| X's turn (cheat N) is compared with the table                                                                                                                                                                                          | 65                              | no     |
| X marks a watch for the next hand                                                                                                                                                                                                      | 70                              | no     |
| X is barred from the table / X may sit at the table again                                                                                                                                                                              | 72, 74                          | no     |
| X is fined … · paid to …                                                                                                                                                                                                               | 77–78                           | no     |
| The hand is called off · … returned                                                                                                                                                                                                    | 82–83                           | no     |
| The table closes / The table reopens                                                                                                                                                                                                   | 86, 88                          | no     |
| A table step the studio cannot name yet: KIND                                                                                                                                                                                          | 93                              | no     |
| The timeline's words (sits, leaves, deals, turn, rolls, keeps, folds, is out, marks a watch, paid, settled, voided, button, cup, shows, watches, turns a die, spotted, compared, barred, unbarred, fined, called off, closes, reopens) | `tableAuthorLine.ts:122` onward | no     |

### Refusals (`tableRefusal.ts`)

| Words                                                                                                                         | Line  | Marked |
| ----------------------------------------------------------------------------------------------------------------------------- | ----- | ------ |
| The table refused that move.                                                                                                  | 14    | no     |
| The sentences for known refusals (You cannot see that table from here, You are sitting out…, You are too far from the table…) | 46–61 | no     |
| The table could not be reached.                                                                                               | 85    | no     |

The server's own refusal sentence is shown as written when it carries one.

## What it does not draw yet

- A step kind with no line for the player: `COMPARED`, `BARRED`, `UNBARRED`,
  `FINED`, `CALLED_OFF`, `CLOSED`, `REOPENED`. The studio words them.
- `SAVE_WORKING` in the studio: the author line has no case for it, so it
  reads "A table step the studio cannot name yet".
- A spent face-turning move. The server drops its offer, so its name and its
  count of 0 never arrive.
- A face-turning offer with an empty `faces` list. It draws no control.
- A game's own pieces and places. A game with no dice shows its seats, its
  scores and its moves, and nothing of what the game holds.
- `TableGame.slots` and `TableGame.id`. Neither is read.
- A seat's chip for a score is drawn as "name: value" only. A score has no
  unit and no description.

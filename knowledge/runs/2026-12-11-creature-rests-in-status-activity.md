# Run — 2026-12-11 — A status carries an animation, S4 the screen

Slice [rpg-project#1724](https://github.com/KirkDiggler/rpg-project/issues/1724) of story [rpg-project#1715](https://github.com/KirkDiggler/rpg-project/issues/1715). Base: `rpg-dnd5e-web` `dev` at [1f3d8a9a](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/1f3d8a9a).

## Shipped

- A creature whose roster row carries `statusActivityRef` rests in that activity while the row carries it, and returns to its authored default when it stops: `restingActivity`, the `statusActivityRef` prop on `HexEntity`, and the canvas handing it for creatures only — [rpg-project#1724](https://github.com/KirkDiggler/rpg-project/issues/1724).

## Decided

- A status activity the body cannot play is warned about once per body and id with `console.warn`, and never drawn as the unavailable marker, because a status lands on whatever body holds it during play while an author's default is chosen for one body — [issue decision 3](https://github.com/KirkDiggler/rpg-project/issues/1724).
- A player's row carrying a status activity is ignored with no warning, because a player's body has no activity profile — [issue decision 4](https://github.com/KirkDiggler/rpg-project/issues/1724).
- The warning is keyed by appearance and id inside one `HexEntity`, so a re-render never repeats it and a different unplayable id says its own line — [issue decision 3](https://github.com/KirkDiggler/rpg-project/issues/1724).

## Found

- `activityPlayback.ts` already played a changed resting activity at once and returned on change back, but no test changed the default between two updates of a standing body; the slice adds those two tests and the rule itself is unchanged — [Rests-on F2](https://github.com/KirkDiggler/rpg-project/issues/1724#issuecomment-7604895440).
- Both published activity profiles list `dnd5e:activities:drunken-sway` as a non-moving activity; no published profile lacks it, so a body that cannot play it today is one with no profile — [Rests-on F4](https://github.com/KirkDiggler/rpg-project/issues/1724#issuecomment-7604895440).
- A remembered creature's body is frozen, so a captured status activity does not show on it — [Rests-on F6](https://github.com/KirkDiggler/rpg-project/issues/1724#issuecomment-7604895440).
- On Node 22.16.0 five `scripts/*.test.ts` files fail (12 tests, `ERR_UNKNOWN_FILE_EXTENSION ".ts"`), the same on the pin alone and on the head; the issue named two — [Rests-on F1](https://github.com/KirkDiggler/rpg-project/issues/1724#issuecomment-7604895440).

## Mistaken

- The first `npm install` after moving the protos pin kept the old commit in the lockfile, so the installed package lacked the new field; the lock entry and the installed package were removed and reinstalled, and the resolved commit and the field were then checked — [Rests-on F1](https://github.com/KirkDiggler/rpg-project/issues/1724#issuecomment-7604895440).
- The issue named `types_pb.d.ts`; the package ships `types_pb.ts` — [rpg-project#1724](https://github.com/KirkDiggler/rpg-project/issues/1724).

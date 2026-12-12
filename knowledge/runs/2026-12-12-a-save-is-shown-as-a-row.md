# Run — 2026-12-12 — A save is shown as a row of its own

Slice [rpg-project#1753](https://github.com/KirkDiggler/rpg-project/issues/1753) of lane [rpg-project#1670](https://github.com/KirkDiggler/rpg-project/issues/1670). Base: `rpg-dnd5e-web` `dev` at [2fb09a2b](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/2fb09a2b).

## Shipped

- Local only, pending the gate decision: pinned protos v0.1.318 and rendered a standalone save with its saver, source, ability, roll and wire verdict; the saver gets an own-outcome toast. The server must emit `Act.save` for the row to appear. Legacy casts are unchanged — [rpg-project#1753](https://github.com/KirkDiggler/rpg-project/issues/1753).

## Decided

- The eyebrow is `Save · Frightened` (or `Save` without a source name); the headline is `Alice makes a wis save`, with `wis` copied like the activation's save ability. The details are `not beaten, 2 vs 13` and `beaten, 2 vs 13` through `rw.withRoll`; tone is neutral for not beaten and success for beaten, following `Sense.DISCOVERY` in `describeAct.ts` — [slice wording](https://github.com/KirkDiggler/rpg-project/issues/1753).
- The recent event uses the existing `Dices` icon so neither verdict gets a success-only icon. The formula uses `rollFormula` with `DC` and its wire verdict, not an inferred result — [slice rendering](https://github.com/KirkDiggler/rpg-project/issues/1753).

## Found

- F1: the installed `gen/ts/dnd5e/api/session/v1alpha2/act_pb.ts:334–335,1679` gives `Act.body` the `{ case: "save"; value: SaveResult }` arm at the published tag — [v0.1.318](https://github.com/KirkDiggler/rpg-api-protos/tree/v0.1.318).
- F2: `src/components/session/combat-experience/describeAct.ts:387` describes the named saver, source and roll; `:1111` adds the DC formula — [slice audit](https://github.com/KirkDiggler/rpg-project/issues/1753).
- F2: `src/components/session/combat-experience/toastPolicy.ts:103` takes the saver as the actor; `:143` marks it as an outcome; `:166` leaves `doneTo` false, because the saver already matches own-outcome — [slice audit](https://github.com/KirkDiggler/rpg-project/issues/1753).
- F2: `src/components/session/combat-experience/recentEventIdentity.ts:58` labels it `Save` and reuses the actor's name — [slice audit](https://github.com/KirkDiggler/rpg-project/issues/1753).
- F2: `src/components/session/combat-experience/forms/ActFamilyForm.tsx:22` enables the rolled form with a formula and folded breakdown — [slice audit](https://github.com/KirkDiggler/rpg-project/issues/1753).
- F2: `src/components/session/combat-experience/presentation.ts:470` preserves the recipient-local save dice path for a roll with a wire verdict; no verdict leaves the story row without a dice result — [slice audit](https://github.com/KirkDiggler/rpg-project/issues/1753).
- F2: `src/components/session/actRefreshKeys.ts:52` preserves the combat cache keys from the saved-result path — [slice audit](https://github.com/KirkDiggler/rpg-project/issues/1753).
- F2: `src/components/session/monsterBeatQueue.ts:75` defaults to no pacing actor: a save can be caused on somebody else's turn and must not announce the saver's turn — [slice audit](https://github.com/KirkDiggler/rpg-project/issues/1753).
- F2: `src/components/session/tables/tableListRefresh.ts:27` and `src/components/session/viewerHoldings.ts:45` keep their defaults: a save neither changes which game tables are visible nor changes holdings — [slice audit](https://github.com/KirkDiggler/rpg-project/issues/1753).
- F3: the previous lock bump changed only the root dependency tag at `package-lock.json:15` and the package's resolved commit at `:1403`; this bump follows that shape and a locked install verified it — [previous bump](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/2fb09a2b).
- F4: `src/components/session/combat-experience/describeAct.ts:533` copies `Roll.beaten`; `rw.withRoll` (`:276`) delegates to `formatRollShort` (`:121`) for `Roll.total` and `Roll.against` — [slice wording](https://github.com/KirkDiggler/rpg-project/issues/1753).
- The focused red run failed ten tests and the implementation then passed all 204 focused tests. Formatting, lint, TypeScript, build and both build guards passed; the full suite exited 1 on Node 22.16.0 (five script files, 12 failures). That count and `ERR_UNKNOWN_FILE_EXTENSION` match the prior run record at the base, but exceed this brief's two-test exception — [previous run finding](https://github.com/KirkDiggler/rpg-dnd5e-web/blob/2fb09a2b/knowledge/runs/2026-12-11-creature-rests-in-status-activity.md#found).

## Mistaken

- An unlocked npm install hit an Arborist peer-resolution error. The red tests used the packaged tag without changing the tracked pins; the final manifest and lock were then verified with `npm ci` — [slice pin](https://github.com/KirkDiggler/rpg-project/issues/1753).
- A formatter launched at the workspace root ignored the worktree. The repository formatter configuration, plugin and ignore scope were applied explicitly to the three flagged files before the format check passed — [slice gate](https://github.com/KirkDiggler/rpg-project/issues/1753).
- The required fetch filter excluded HTTPS but did not exclude the SSH remote line, which appeared in the tool output — [slice rules](https://github.com/KirkDiggler/rpg-project/issues/1753).

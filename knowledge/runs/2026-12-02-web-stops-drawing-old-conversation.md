# Run — 2026-12-02 — the web stops drawing the old conversation

Slice [rpg-project#1399](https://github.com/KirkDiggler/rpg-project/issues/1399) (step 8 of [rpg-project#989](https://github.com/KirkDiggler/rpg-project/issues/989)). Base: `rpg-dnd5e-web` `dev` at `a42b1383`.

## Shipped

- The play code no longer reads or draws the address and its self-opening panel, the pending line and thing, the kept roll, or the arrest act; the panel that opens on a line said to you, a hail's camera focus, `revision` and the stale-reply handling stay — [rpg-project#1399](https://github.com/KirkDiggler/rpg-project/issues/1399).

## Decided

- `HailFocus` moves into the hook's own file, since a line said to you is now its only user — [rpg-project#1399](https://github.com/KirkDiggler/rpg-project/issues/1399).
- `isKeptRollAct` and its live branch go with the kept roll: the viewer's own line judged inside their walk is the kept roll's, not a line said to you — [rpg-project#1399](https://github.com/KirkDiggler/rpg-project/issues/1399).
- The proto's `arrest` arm still exists, so four exhaustive switches keep the label inside their RETIRED `speak` arm; nothing is drawn or refreshed for it — [rpg-project#1399](https://github.com/KirkDiggler/rpg-project/issues/1399).
- Every relocation's log tag is "Moved"; `relocateEyebrow` takes no argument — [rpg-project#1399](https://github.com/KirkDiggler/rpg-project/issues/1399).

## Found

- The gate must run under the repository's pinned Node 22; under the machine's Node 24 `bundles.test.ts` "a bundle that uses itself" fails — [rpg-project#1399](https://github.com/KirkDiggler/rpg-project/issues/1399).
- `useSessionCombatExperience.ts` still has the react-hooks warning at the transition effect and `walkPresentationLifecycle.test.tsx` one of its own; both predate this slice — [rpg-project#1399](https://github.com/KirkDiggler/rpg-project/issues/1399).

## Mistaken

- The issue named no Node version, so the first gate run used the wrong one and reported a blocking gap that was not — [rpg-project#1399](https://github.com/KirkDiggler/rpg-project/issues/1399).

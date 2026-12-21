/**
 * useSessionWalk — turns a floor-hex click into a `MoveRequest`, and hands
 * the server's answer to the shared move controller.
 *
 * This hook owns the COMMAND path only: pathfinding to shape the request,
 * the RPC, refusal handling, and `busy`. It no longer owns any animation
 * state. The route and its sequence belong to `moveController.ts`, which
 * holds one counter for every actor — the local player's route arriving
 * whole here, everyone else's a cell at a time off the stream
 * (rpg-dnd5e-web#961). Before that split this hook was the ONLY producer of
 * `movePath`/`moveSeq`, which is precisely why nobody but the local player
 * could ever play a walk clip.
 *
 * THE SERVER IS THE AUTHORITY, start to finish. `walkTo` computes a
 * client-side route only to shape the REQUEST (`atlasPath.ts`'s A* over
 * the atlas's own declared boundaries/doorways) — the animation that
 * actually plays is built from `MoveResponse.steps`, "what ACTUALLY
 * happened," never the requested path. A short walk (fewer steps than
 * requested) is not an error (`MoveResponse`'s own doc comment) and is
 * handled identically to a full one: animate exactly the steps returned,
 * then reconcile.
 *
 * DISPLAY POSITION IS OPTIMISTIC UNTIL RECONCILED. While idle, the
 * position shown is whatever `GetWhere` last reported. The moment a move
 * resolves, the display position jumps straight to the last returned
 * step (so `useHexMovePath`'s `entityPosition` prop already matches the
 * destination the animation is walking TO — see that hook's contract:
 * position is where the entity rests, movePath is how it got there).
 * `busy` stays true through the whole walk AND through the follow-up
 * `refetchWhere()` this hook awaits once the animation's presentation
 * callback fires — never released early — so a `GetWhere` still in flight
 * from BEFORE this move can't land afterward and snap the display back to
 * a stale position (see the effect below).
 *
 * THE WALK MAY GO ON AFTER THE ANSWER (rpg-project#879 S1, #890). A Move can
 * answer with only the steps up to the point the world's pace comes due
 * (`MoveResponse.continues`); the rest arrives as this member's own walk acts
 * on the stream, which the move controller plays as a continuation of the
 * same journey. This hook only reports the answer (`onAnswered`) and keeps
 * `busy` exactly as before: released once the ANSWER's steps are painted and
 * `GetWhere` reconciles, never held for the continuation. The server
 * serialises verbs itself (a next verb waits for the world to finish), so
 * holding input here would only make the player wait twice.
 */
import { sessionClient } from '@/api/client';
import type { CubeCoord } from '@/components/hex-grid/hexMath';
import type { Position } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AtlasPathIndex } from './atlasPath';
import { findAtlasApproach, findAtlasBump, findAtlasPath } from './atlasPath';
import { isStaleDeclarationRefusal } from './combat-experience/selection';
import type { MoveAnswer } from './moveController';
import { formatMoveError, isNotYourTurnError } from './moveErrorMessage';
import { cubeToPosition, positionToCube } from './positionBridge';

function sameCube(a: CubeCoord | null, b: CubeCoord | null): boolean {
  if (a === null || b === null) return a === b;
  return a.x === b.x && a.y === b.y && a.z === b.z;
}

/** What became of one dispatched Move: exactly one of the two is called.
 * `accepted` hears the cell the server's steps ended on, or null when the
 * walk did not move at all: a walk the world cut short ends short of the
 * cell asked for (rpg-project#872). */
export interface MoveOutcome {
  accepted: (end: CubeCoord | null) => void;
  refused: () => void;
}

export interface UseSessionWalkResult {
  /** Where the local player's entity should currently be drawn resting —
   * `null` until the first `GetWhere` answer arrives. */
  displayPosition: CubeCoord | null;
  /** True from the moment a click dispatches a `Move` RPC through to the
   * walk animation finishing AND the follow-up `GetWhere` reconciling —
   * callers ignore clicks while this is true (this hook already does,
   * inside `walkTo`, so a caller need not gate on it separately, but it's
   * exposed for a busy indicator). */
  busy: boolean;
  /** Call with a clicked floor hex. No-ops (does not dispatch anything)
   * when already there, unreachable, or a walk is already in flight. */
  walkTo: (target: CubeCoord) => void;
  /** Walk TOWARD a cell the member does not mean to stand on — a creature's
   * or a prop's — stopping at the first cell within `reach` of it
   * (`findAtlasApproach`). Returns true when a Move was dispatched; false
   * for the same silent no-ops as `walkTo`, and when already within reach.
   * `outcome` hears what became of THIS Move, and only this one: accepted,
   * or refused (stale selector or any other error). */
  approach: (
    target: CubeCoord,
    reach: number,
    outcome?: MoveOutcome
  ) => boolean;
  /** Call when the local player's walk animation has finished painting.
   * Takes no sequence: `busy` already admits exactly one walk at a time,
   * so a completion arriving while busy IS this walk. The sequence itself
   * now belongs to `moveController.ts`, which keeps one counter for every
   * actor rather than one per feed. A report outside the window between an
   * answer's route beginning and its first painted report is ignored: it is
   * a continuation's or an older walk's, never the Move `busy` is holding
   * for. */
  onWalkAnimationComplete: () => void;
  /** Walk up to a body and into his cell (`findAtlasBump`, rpg-project#835
   * R8): the server refuses the last step and writes the bump. The same
   * silent no-ops as `walkTo` when nothing reaches him. */
  bump: (target: CubeCoord) => void;
  /** Walk to exactly this cell by the ordinary route (`findAtlasPath`, the
   * floor click's own planner: shut doors stay shut), with `outcome` hearing
   * what became of THIS Move. Returns true when a Move was dispatched. The
   * cell is the server's (`TargetCandidate.approach`, rpg-project#872). */
  walkToCell: (target: CubeCoord, outcome?: MoveOutcome) => boolean;
  /** The most recent non-stale move-RPC failure message, or `null`.
   * FAILED_PRECONDITION selector refusals use the shared declaration recovery
   * callback instead, so raw stale wording never reaches this field. */
  moveError: string | null;
  /** Diagnostic compatibility flag for the exact not-your-turn sentinel.
   * All FailedPrecondition Move refusals recover through the shared stale
   * declaration path regardless of wording; this flag is never execution
   * authority and clears at the next attempt. */
  notYourTurn: boolean;
}

export function useSessionWalk(
  session: string,
  member: string,
  pathIndex: AtlasPathIndex | null,
  wherePosition: Position | null,
  refetchWhere: () => Promise<void>,
  /** Exact opaque Move offer id on the turn clock; empty in known free roam.
   * Undefined means the Turn/Afford authority snapshots are not coherent yet. */
  declarationId?: string,
  onStaleDeclarationRefusal?: (declarationId: string) => void,
  isAuthorityFresh: () => boolean = () => true,
  /** Fires synchronously when Move is accepted, before response-step animation
   * state is published. The route uses this boundary to revoke stale command
   * authority and queue Turn/Afford reconciliation. */
  onMoveAccepted?: () => void,
  /** Hands every accepted Move answer to the shared move controller: the
   * move's REAL steps, which it owns as the route and its sequence for every
   * actor alike (rpg-dnd5e-web#961), and whether the walk goes on after the
   * answer (rpg-project#890). Called for an answer with no steps too, so a
   * later answer always ends an earlier walk's continuation. This hook keeps
   * the command path — the RPC, refusals, `busy` — and owns no animation
   * state. */
  onAnswered: (answer: MoveAnswer) => void = () => {},
  /** A Move is about to be sent: the controller holds own walk acts that
   * reach it before the answer does (rpg-project#890). */
  onDispatched: (destination: CubeCoord) => void = () => {},
  /** The Move failed with no answer: nothing held is its walk. */
  onFailed: () => void = () => {}
): UseSessionWalkResult {
  const [displayPosition, setDisplayPosition] = useState<CubeCoord | null>(
    wherePosition ? positionToCube(wherePosition) : null
  );
  const [busy, setBusy] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [notYourTurn, setNotYourTurn] = useState(false);
  // Read through a ref so a caller passing an inline closure cannot churn
  // `walkTo`'s dependency list.
  const onAnsweredRef = useRef(onAnswered);
  onAnsweredRef.current = onAnswered;
  const onDispatchedRef = useRef(onDispatched);
  onDispatchedRef.current = onDispatched;
  const onFailedRef = useRef(onFailed);
  onFailedRef.current = onFailed;
  // True only between an answer's route beginning and its painting: the one
  // window in which a painted report from the local player is THIS walk's.
  // A continuation's later painting, or an older walk finishing while the
  // next Move is still in flight, must not release that Move's `busy`.
  const awaitingPaintRef = useRef(false);

  // GetWhere is the source of truth. While idle, the display position
  // tracks it directly; while a walk is in flight (or its follow-up
  // reconciliation hasn't landed yet), this is deliberately skipped — see
  // the module doc comment for why releasing `busy` early would let a
  // stale fetch clobber the just-finished walk's resting position.
  //
  // Compared by VALUE (`sameCube`), not reference, before calling
  // `setState`: `wherePosition` is a plain object a caller may
  // legitimately reconstruct on every render (e.g. `useSessionWhere`'s
  // own state, or a test passing a literal) even when nothing actually
  // changed. Setting state to a fresh-but-equal object on every render
  // would re-trigger this same effect via the changed prop reference,
  // forever — returning the PREVIOUS state object when the value hasn't
  // moved is what lets React bail out of that loop.
  useEffect(() => {
    if (busy) return;
    const next = wherePosition ? positionToCube(wherePosition) : null;
    setDisplayPosition((prev) => (sameCube(prev, next) ? prev : next));
  }, [wherePosition, busy]);

  // ONE dispatch for every walk: a click on a floor hex and an approach
  // toward a target differ only in the path they compose.
  const dispatch = useCallback(
    (
      compose: (index: AtlasPathIndex, from: CubeCoord) => CubeCoord[],
      outcome?: MoveOutcome
    ) => {
      if (
        !pathIndex ||
        !displayPosition ||
        !member ||
        busy ||
        declarationId === undefined ||
        !isAuthorityFresh()
      )
        return false;
      const path = compose(pathIndex, displayPosition);
      // Empty means "nothing to walk" either way: already there, or no
      // route exists (blocked/unreachable) — both are silent no-ops, per
      // this slice's done criteria ("click an unreachable/blocked cell:
      // nothing moves, no crash").
      if (path.length === 0) return false;
      // path[0] is the current cell itself (findAtlasPath's own
      // convention, matching hexMath.findPath) — MoveRequest.path wants
      // only the cells to walk THROUGH, not the starting cell.
      const requestPath = path.slice(1).map(cubeToPosition);

      setBusy(true);
      awaitingPaintRef.current = false;
      setMoveError(null);
      setNotYourTurn(false);

      let accepted = false;
      onDispatchedRef.current(path.at(-1)!);
      void (async () => {
        try {
          const response = await sessionClient.move({
            session,
            member,
            path: requestPath,
            // Opaque server offer selector: echoed only, never parsed or built.
            declarationId,
          });
          // A successful unary response is itself command acceptance. Revoke
          // old declarations before publishing any animation state and without
          // waiting for a redundant MOVED delivery.
          accepted = true;
          onMoveAccepted?.();
          const steps = response.steps
            .filter((step) => step.position !== undefined)
            .map((step) => positionToCube(step.position!));
          outcome?.accepted(steps.at(-1) ?? null);
          if (response.stopReason) setMoveError(response.stopReason);
          // MOVEMENT_STATUS_CONTINUING is neither an error nor a stop: the
          // walk goes on from the stream, and `stopReason` is empty.
          onAnsweredRef.current({
            route: steps,
            continues: response.continues,
            through: response.through,
          });

          if (steps.length === 0) {
            // The walk did not move at all (e.g. the very first step was
            // refused server-side for a reason this client's own index
            // didn't know about) — nothing to animate, and nothing to
            // reconcile either.
            setBusy(false);
            return;
          }

          setDisplayPosition(steps[steps.length - 1]!);
          awaitingPaintRef.current = true;
          // busy stays true — released by onWalkAnimationComplete once
          // the presentation finishes AND GetWhere reconciles.
        } catch (err) {
          const turnRefusal = isNotYourTurnError(err);
          setNotYourTurn(turnRefusal);
          if (isStaleDeclarationRefusal(err)) {
            // A stale Move declaration (ABORTED, rpg-api#1238) shares the
            // recovery surface of every act verb. A refusal with a sentence
            // (FAILED_PRECONDITION) falls through and reads as written.
            setMoveError(null);
            onStaleDeclarationRefusal?.(declarationId);
          } else {
            setMoveError(formatMoveError(err));
          }
          // A throw after acceptance is not a refusal: the server walked.
          if (!accepted) {
            onFailedRef.current();
            outcome?.refused();
          }
          setBusy(false);
        }
      })();
      return true;
    },
    [
      pathIndex,
      displayPosition,
      member,
      busy,
      session,
      declarationId,
      onStaleDeclarationRefusal,
      isAuthorityFresh,
      onMoveAccepted,
    ]
  );

  const walkTo = useCallback(
    (target: CubeCoord) => {
      dispatch((index, from) => findAtlasPath(index, from, target));
    },
    [dispatch]
  );

  const approach = useCallback(
    (target: CubeCoord, reach: number, outcome?: MoveOutcome): boolean =>
      dispatch(
        (index, from) => findAtlasApproach(index, from, target, reach),
        outcome
      ),
    [dispatch]
  );

  const bump = useCallback(
    (target: CubeCoord) => {
      dispatch((index, from) => findAtlasBump(index, from, target));
    },
    [dispatch]
  );

  const walkToCell = useCallback(
    (target: CubeCoord, outcome?: MoveOutcome): boolean =>
      dispatch((index, from) => findAtlasPath(index, from, target), outcome),
    [dispatch]
  );

  const onWalkAnimationComplete = useCallback(() => {
    if (!busy || !awaitingPaintRef.current) return;
    awaitingPaintRef.current = false;
    void (async () => {
      try {
        await refetchWhere();
      } finally {
        setBusy(false);
      }
    })();
  }, [busy, refetchWhere]);

  return {
    displayPosition,
    busy,
    walkTo,
    approach,
    bump,
    walkToCell,
    onWalkAnimationComplete,
    moveError,
    notYourTurn,
  };
}

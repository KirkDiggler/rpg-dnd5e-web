import { stepActId } from '@/api/useTables';
import {
  releaseThrow,
  type LiveThrow,
  type ThrowCue,
} from '@/playback/liveDice';
import { Timeline, type Cue } from '@/playback/timeline';
import {
  TableStepKind as K,
  type Roll,
  type TableStepAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { useEffect, useMemo, useReducer } from 'react';
import { handKey } from './ownSeat';
import { turnSkill } from './tableStepLine';

function checkOf(step: TableStepAct, viewer: string, hand: string | null) {
  if (
    !hand ||
    !step.table ||
    step.table.id !== step.tableId ||
    handKey(step.table) !== hand ||
    !step.roll?.terms.length
  )
    return;
  if (step.kind !== K.WATCHED && step.kind !== K.TURNED) return;
  const id = step.seatMemberId || step.by?.id;
  // Only actual delivered checks. No comparison records, inferred opponent,
  // passive scores or reconstruction from the faces under the cup.
  if (
    !id ||
    (id !== viewer &&
      !step.table.seats.some((s) => s.memberId === id && s.guard))
  )
    return;
  return {
    id,
    roll: step.roll,
    label: step.kind === K.WATCHED ? 'Perception' : turnSkill(step) || 'Turn',
  };
}
const keyOf = (step: TableStepAct) => stepActId(step) || step;

// The panel receives already-paced steps. Dependencies order only a roller's
// check animations. Completing one never sends a move or advances the cup.
class CheckPlayback {
  private timeline = new Timeline<ThrowCue>();
  private tails = new Map<string, Cue>();
  private seen = new Set<string | TableStepAct>();
  readonly waiting = new Map<string, TableStepAct>();
  active: LiveThrow[] = [];
  private serial = 0;
  constructor(
    readonly scope: string,
    private render: () => void
  ) {}
  catchUp(steps: readonly TableStepAct[]) {
    for (const step of steps)
      if (step.kind === K.WATCHED || step.kind === K.TURNED)
        this.seen.add(keyOf(step));
  }
  has(step: TableStepAct) {
    return this.seen.has(keyOf(step));
  }
  release(
    step: TableStepAct,
    check: NonNullable<ReturnType<typeof checkOf>>,
    names: ReadonlyMap<string, string>
  ) {
    if (this.has(step)) return;
    this.seen.add(keyOf(step));
    const id = `check-${++this.serial}`;
    const previous = this.tails.get(check.id);
    this.waiting.set(id, step);
    this.tails.set(
      check.id,
      this.timeline.add(
        {
          id,
          experienceId: id,
          rollId: id,
          kind: 'check',
          label: check.label,
          roller: { id: check.id, name: names.get(check.id) ?? check.id },
          rolls: [check.roll],
          total: check.roll.total,
        },
        previous ? [previous.completed] : []
      )
    );
    this.releaseReady();
  }
  private releaseReady() {
    const fresh = this.timeline.takeReady().map((job) =>
      releaseThrow(job, (id) => {
        this.waiting.delete(id);
        this.active = this.active.filter((t) => t.id !== id);
        this.releaseReady();
      })
    );
    this.active = [...this.active, ...fresh];
    this.render();
  }
}
export function useTableChecks(
  hand: string | null,
  viewer: string,
  names: ReadonlyMap<string, string>,
  playing: TableStepAct | null,
  caughtUp?: readonly TableStepAct[]
) {
  const [, refresh] = useReducer((n) => n + 1, 0);
  const scope = JSON.stringify([viewer, hand]);
  const lane = useMemo(() => new CheckPlayback(scope, refresh), [scope]);
  useEffect(() => {
    if (!hand) return;
    if (caughtUp) lane.catchUp(caughtUp);
    const check = playing && checkOf(playing, viewer, hand);
    if (playing && check) lane.release(playing, check, names);
  }, [lane, playing, caughtUp, viewer, hand, names]);
  // Hide the same total in the step line and private breakdown even during
  // the render before the animation is claimed. Text-only steps stay readable.
  const pending = new Set<Roll>();
  for (const step of lane.waiting.values()) {
    if (step.roll) pending.add(step.roll);
    // A reconnect can redeliver the same act as a fresh protobuf object.
    if (playing?.roll && keyOf(step) === keyOf(playing))
      pending.add(playing.roll);
  }
  if (
    playing &&
    !lane.has(playing) &&
    !caughtUp?.some((s) => keyOf(s) === keyOf(playing))
  ) {
    const check = checkOf(playing, viewer, hand);
    if (check) pending.add(check.roll);
  }
  return { scope: lane.scope, active: lane.active, pending };
}

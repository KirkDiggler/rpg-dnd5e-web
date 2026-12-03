import { isRecordObject } from '@/components/session/recordCapture';
import type { RecordRow } from '@/components/session/recordFeed';
import type { RoomHexCell } from '../world-building/workspaceGeometry';
import type { MachineLayout } from './machineLayout';
import { speechOf, studioCellOf, type RunStep } from './runView';

export interface FollowEdge {
  from: string;
  to: string;
  beat: string;
  index: number;
}
export interface FollowStop {
  id: string;
  step: number;
  through: number;
  label: string;
  detail: string;
  cells: RoomHexCell[];
  edge?: FollowEdge;
}

function readFact(
  guard: unknown,
  reason: string,
  value: string | boolean
): boolean {
  if (
    !isRecordObject(guard) ||
    guard.evaluated !== true ||
    guard.verdict !== 'applies'
  )
    return false;
  return (
    (guard.reason === reason && guard.read === true && guard.value === value) ||
    (Array.isArray(guard.children) &&
      guard.children.some((c) => readFact(c, reason, value)))
  );
}

/** Recorded outcomes only. The step is the timeline address; through is the exact beat cursor inside it. */
export function followStops(
  rows: readonly RecordRow[],
  steps: readonly RunStep[],
  member: string
): FollowStop[] {
  return steps.flatMap((step, i) =>
    stopsInStep(
      rows,
      member,
      step.index,
      steps[i - 1]?.through ?? 0,
      step.through
    )
  );
}

export function stopsInStep(
  rows: readonly RecordRow[],
  member: string,
  step: number,
  start: number,
  through: number,
  includeStayingActions = false
): FollowStop[] {
  const out: FollowStop[] = [];
  const lines = new Map(
    speechOf(rows, through, start)
      .filter((line) => line.speaker === member && line.words !== undefined)
      .map((line) => [line.index, line])
  );
  let sound = false,
    path: FollowStop | undefined,
    moveAct: string | undefined,
    clearAct: string | undefined;
  for (let i = start; i < through; i++) {
    const row = rows[i]!;
    const f = row.fields;
    if (!f) continue;
    const base = {
      id: row.id,
      step,
      through: i + 1,
      cells: [] as RoomHexCell[],
    };
    if (row.beat === 'answered' && f.creature === member) {
      sound = f.word === 'toward' && f.selector === 'sound';
      path = undefined;
      moveAct = undefined;
      clearAct = undefined;
      continue;
    }
    if (row.beat === 'moved' && f.member === member) {
      const cell = studioCellOf(f.position);
      if (
        !sound ||
        !cell ||
        f.cause !== 'encounter:table:toward' ||
        (path && moveAct !== row.act)
      ) {
        sound = false;
        continue;
      }
      if (!path) {
        moveAct = row.act;
        path = { ...base, label: 'Followed the sound', detail: '' };
        out.push(path);
      }
      path.cells.push(cell);
      path.through = i + 1;
      path.detail = `${path.cells.length} recorded ${path.cells.length === 1 ? 'hex' : 'hexes'} toward the sound.`;
      continue;
    }
    const line = lines.get(i);
    if (line) {
      out.push({
        ...base,
        label:
          clearAct && clearAct === row.act ? 'Gave the all-clear' : 'Spoke',
        detail: `“${line.words}”`,
      });
      clearAct = undefined;
      continue;
    }
    if (
      row.beat !== 'behavior_decision' ||
      f.member !== member ||
      !Array.isArray(f.outcomes)
    )
      continue;
    for (const [ordinal, outcome] of f.outcomes.entries()) {
      if (
        !isRecordObject(outcome) ||
        outcome.committed !== true ||
        !isRecordObject(outcome.step)
      )
        continue;
      const trace = outcome.step;
      if (trace.fired !== true) continue;
      if (outcome.selected === true && outcome.requested === 'all-clear')
        clearAct = row.act;
      // A staying action has no move endpoints on the wire. The recorded
      // before/after must positively identify the same state; mere speech
      // or an absent destination is not evidence that a particular rule ran.
      const noMove = !trace.from && !trace.to && trace.before === trace.after;
      const from = noMove ? trace.before : trace.from;
      const to = noMove ? trace.after : trace.to;
      if (
        typeof from !== 'string' ||
        !from ||
        typeof to !== 'string' ||
        !to ||
        typeof trace.on !== 'string'
      )
        continue;
      const staying = from === to;
      if (staying && !includeStayingActions) continue;
      const selected = Array.isArray(trace.transitions)
        ? trace.transitions.find(
            (t) => isRecordObject(t) && t.selected === true
          )
        : null;
      const reason = typeof trace.reason === 'string' ? trace.reason : '';
      // An affirmative authored description can supply the noun for a neutral
      // sighting. Never turn an incidental mention into a recognition.
      const noun =
        readFact(selected?.guard, 'fact stance', 'neutral') &&
        /^Only an? ([\w-]+)\b/i.exec(reason)?.[1];
      const label =
        trace.on === 'heard'
          ? readFact(selected?.guard, 'fact heard.loudness:shout', true)
            ? 'Heard the shout'
            : 'Heard a sound'
          : trace.on === 'seen'
            ? noun
              ? `Saw the ${noun}`
              : 'Saw someone'
            : staying
              ? trace.on === 'approached'
                ? 'Hailed someone'
                : 'Acted without changing state'
              : 'Changed state';
      out.push({
        ...base,
        id: `${row.id}:${ordinal}`,
        label,
        detail: `${staying ? `Stayed in ${from} · ${trace.on}` : `${from} → ${to}`}${reason ? ` · ${reason}` : ''}`,
        edge: Number.isInteger(selected?.index)
          ? {
              from,
              to,
              beat: trace.on,
              index: selected.index,
            }
          : undefined,
      });
    }
  }
  return out;
}

/** Refuse an ambiguous match (two roles may share state names). */
export function firedMark(
  machines: readonly { routine: string; layout: MachineLayout }[],
  edge?: FollowEdge
) {
  if (!edge) return null;
  const matchesIndex = (path: string) =>
    path.endsWith(`.transitions[${edge.index}]`);
  if (edge.from === edge.to) {
    const hits = machines.flatMap((m) =>
      m.layout.boxes
        .filter((box) => box.state.id === edge.from)
        .flatMap((box) =>
          box.state.stays
            .filter(
              (s) => s.beat === edge.beat && matchesIndex(s.statement.path)
            )
            .map((s) => ({ routine: m.routine, id: s.statement.path }))
        )
    );
    return hits.length === 1 ? hits[0] : null;
  }
  const hits = machines.flatMap((m) =>
    m.layout.pieces
      .filter((p) =>
        p.steps.some(
          (s) =>
            s.from === edge.from &&
            s.to === edge.to &&
            s.beat === edge.beat &&
            matchesIndex(s.statement.path)
        )
      )
      .map((p) => ({ routine: m.routine, id: p.id }))
  );
  return hits.length === 1 ? hits[0] : null;
}

/**
 * Watch a run's state (rpg-project#1004): availability, the game tab's URL,
 * the record feed folded at the chosen step, and the machines a member
 * runs. `StudioWatch.tsx` draws it. See that file's header.
 */
import type { RecordFeedSnapshot } from '@/components/session/recordFeed';
import { useSessionRecordStream } from '@/components/session/useSessionRecordStream';
import type { ReadBack } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';
import { useEffect, useMemo, useState } from 'react';
import type { RoomHexCell } from '../world-building/workspaceGeometry';
import { layoutMachine, type MachineLayout } from './machineLayout';
import { machineOf, type MachineTableRow } from './machineView';
import type { MachineWords } from './machineWords';
import { foldRun, stepStartOf, type RunMember, type RunView } from './runView';

export const WATCH_DEV_ONLY_SENTENCE =
  'Watching a run reads the run’s record, which the server serves only in development.';

/** Why Watch a run cannot run in this build, or null when it can. */
export function watchUnavailableReason(
  mode: string = import.meta.env.MODE
): string | null {
  return mode === 'development' ? null : WATCH_DEV_ONLY_SENTENCE;
}

/** The run being watched: the session StartEncounter answered with, and the
 * seat that started it. */
export interface WatchedRun {
  session: string;
  member: string;
  /** The studio draft the run was started from, when known: a reload
   * reopens the watch only on that draft (rpg-project#1008). */
  room?: string;
}

export interface RunWatch {
  feed: RecordFeedSnapshot;
  view: RunView;
  /** The step shown, as an index into `view.steps`; null is live. */
  step: number | null;
  /** Show this step (an index into `view.steps`), or live. */
  setStep(step: number | null): void;
  /** Seek to just after this exact record, even within the last party step. */
  seekRecord(id: string): void;
  /** The chosen step has aged out of the record (the feed keeps the newest
   * beats); the earliest step still held is shown instead. */
  agedOut: boolean;
  /** The shown step's first row: rows [from, upTo) are this step's own. */
  from: number;
  upTo: number;
  selected: string | null;
  setSelected(id: string | null): void;
}

/** Where a run's creatures and party begin: the open draft's, or a saved
 * run's snapshot (rpg-project#1013). A `RoomDraft` is one. */
export interface RunDraft {
  room: {
    monsterDeclarations: readonly {
      id: string;
      startingCell: { location: RoomHexCell };
    }[];
    partyStart?: RoomHexCell;
  };
}

/** The record of the watched run, folded at the chosen step. The watch
 * holds the WHOLE run from its first beat (rpg-project#1013), its own copy
 * beside the game trace panel's ring, so Back reaches the start and no
 * creature falls back to its starting cell in a long run. */
export function useRunWatch(
  watch: WatchedRun | null,
  draft: Readonly<RunDraft>
): RunWatch {
  const feed = useSessionRecordStream(
    watch?.session ?? '',
    watch?.member ?? '',
    watch !== null,
    Infinity
  );
  return useRunFold(watch, draft, feed);
}

/** The fold and the step and selection state, over any feed. */
export function useRunFold(
  watch: WatchedRun | null,
  draft: Readonly<RunDraft>,
  feed: RecordFeedSnapshot,
  source?: object | null
): RunWatch {
  /** The chosen step BY THE RECORD'S OWN ACT ID ('' is the start), never
   * by index: the feed drops its oldest rows, and an index would then name
   * a later step. Null is live. */
  const [chosen, setChosen] = useState<string | null>(null);
  const [recordId, setRecordId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const key = watch ? `${watch.session}\u0000${watch.member}` : '';
  useEffect(() => {
    setChosen(null);
    setRecordId(null);
    setSelected(null);
  }, [key, source]);
  const start = useMemo(
    () => ({
      creatures: draft.room.monsterDeclarations.map((m) => ({
        id: m.id,
        cell: m.startingCell.location,
      })),
      partyStart: draft.room.partyStart,
      self: watch?.member,
    }),
    [draft.room.monsterDeclarations, draft.room.partyStart, watch?.member]
  );
  const steps = useMemo(
    () => foldRun(start, feed.rows, 0).steps,
    [start, feed.rows]
  );
  const found = chosen === null ? -1 : steps.findIndex((s) => s.act === chosen);
  const agedOut = chosen !== null && found < 0;
  const shown = chosen === null ? null : agedOut ? 0 : found;
  const setStep = (index: number | null): void => {
    setRecordId(null);
    setChosen(index === null ? null : (steps[index]?.act ?? null));
  };
  const seekRecord = (id: string): void => {
    const index = feed.rows.findIndex((row) => row.id === id);
    const target = index >= 0 && steps.find((s) => s.through > index);
    if (!target) return;
    setChosen(target.act);
    setRecordId(id);
  };
  const exact =
    recordId !== null && !agedOut
      ? feed.rows.findIndex((row) => row.id === recordId)
      : -1;
  const upTo =
    exact >= 0
      ? exact + 1
      : shown === null
        ? feed.rows.length
        : steps[shown]!.through;
  const view = useMemo(
    () => foldRun(start, feed.rows, upTo),
    [start, feed.rows, upTo]
  );
  const from = stepStartOf(steps, shown ?? steps.length - 1);
  return {
    feed,
    view,
    step: shown,
    setStep,
    seekRecord,
    agedOut,
    from,
    upTo,
    selected,
    setSelected,
  };
}

const ROUTINE = 'routine';
const RUNS = 'runs';

/** The machines a creature runs, as the engine says (`runs`), each with
 * the box of the state the run says it is in now. */
export function machinesRunBy(
  readBack: ReadBack | null,
  member: RunMember,
  /** The engine's machine words (`useMachineWords`, rpg-project#1015);
   * null draws the ids as before. */
  words: MachineWords | null = null,
  /** The record is missing beats (the feed says older ones aged out): a
   * creature with no state of its own on record may have changed state in the
   * lost window, so its initial state is not claimed. */
  recordIncomplete = false
): {
  routine: string;
  layout: MachineLayout;
  live: string | null;
  /** No state of this routine's is on record and the record is missing beats:
   * where its state began is not known (nothing is marked, and it says so). */
  stateUnknown: boolean;
  /** Its state name is a box in more than one of the creature's routines and
   * the `state` beat names no routine: nothing is marked. */
  stateAmbiguous: boolean;
  /** The rows a game table asks it from (`table`), in the engine's order. */
  tableRows: MachineTableRow[];
  /** How many states the routine has. */
  stateCount: number;
  /** The list each state plays from, for the states that name one. */
  stateLists: { state: string; list: string }[];
}[] {
  if (!readBack) return [];
  const recorded = new Set(
    [member.state, ...Object.values(member.roles)].filter(
      (s): s is string => !!s
    )
  );
  const drawn = readBack.sections
    .flatMap((section) => section.groups)
    .filter(
      (group) =>
        group.about?.kind === ROUTINE &&
        (group.statements[0]?.connects ?? []).some(
          (c) => c.role === RUNS && c.id === member.id
        )
    )
    .flatMap((group) => {
      const routine = group.about!.id;
      const view = machineOf(readBack, routine);
      return view
        ? [{ routine, view, layout: layoutMachine(view, words) }]
        : [];
    });
  // A recorded state the creature's drawings explain is some routine's own; a
  // routine none of whose boxes holds one has no state on record (yet). A
  // recorded state NO drawing has is a real mismatch.
  const explained = new Set(
    drawn.flatMap((d) => d.layout.boxes.map((box) => box.state.id))
  );
  const unexplained = [...recorded].some((s) => !explained.has(s));
  // A `state` beat names a state and no routine: when that name is a box in
  // more than one of the creature's routines, it is not known whose change it
  // was, so none of them is marked from it (`role_state` beats name a role and
  // stay as they are).
  const sharedName =
    member.state !== undefined &&
    drawn.filter((d) => d.layout.boxes.some((b) => b.state.id === member.state))
      .length > 1
      ? member.state
      : undefined;
  return drawn.map(({ routine, view, layout }) => {
    const own = new Set(
      [
        ...(member.state !== sharedName ? [member.state] : []),
        ...Object.values(member.roles),
      ].filter((s): s is string => !!s)
    );
    const stateAmbiguous =
      sharedName !== undefined &&
      layout.boxes.some((b) => b.state.id === sharedName) &&
      !layout.boxes.some((box) => own.has(box.state.id));
    const matched = layout.boxes.find((box) => own.has(box.state.id))?.id;
    const noStateOfItsOwn =
      matched === undefined && !unexplained && !stateAmbiguous;
    // With no state of its own on record a routine is in its INITIAL state
    // (the box that "starts here") when the record is whole; with beats lost
    // that is not known.
    const live =
      matched ??
      (noStateOfItsOwn && !recordIncomplete
        ? (layout.boxes.find((box) => box.state.initial)?.id ?? null)
        : null);
    return {
      routine,
      layout,
      live,
      stateUnknown: noStateOfItsOwn && recordIncomplete,
      stateAmbiguous,
      // The routine's own `table` list (what a game asks) and any list a
      // state names; every other list (a gate guard's) is drawn as before,
      // by the drawing's own "acts from the … list".
      tableRows: view.tableRows.filter(
        (r) =>
          r.key === 'table' || view.states.some((st) => st.playList === r.key)
      ),
      stateCount: view.states.length,
      stateLists: view.states.flatMap((st) =>
        st.playList ? [{ state: st.id, list: st.playList }] : []
      ),
    };
  });
}

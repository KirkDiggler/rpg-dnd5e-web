import { replaceTable } from '@/components/session/tables/tableState';
import type {
  Act,
  TableStepAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useCallback, useEffect, useRef, useState } from 'react';
import { sessionClient } from './client';

/** One table step on screen at a time, so a guard's roll and keep can be read. */
export const TABLE_STEP_PACE_MS = 700;

export interface UseTablesResult {
  tables: readonly GameTable[];
  /** The step being shown now, or null (none yet, or after a catch-up). */
  playing: TableStepAct | null;
  /** The shown table is behind the latest one received (steps still queued). */
  behind: boolean;
  /** The steps the last catch-up applied at once, in order, for lines of mine they carry. */
  caughtUp: readonly TableStepAct[];
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
  acceptActs: (run: readonly Act[], source: 'live' | 'catchup') => void;
}

// A step is told by the act that carries it, and the act's id is unique and
// stable: the same act replayed (a server restart) is the same id on a new
// object. The id travels beside the step here.
const actIds = new WeakMap<TableStepAct, string>();

/** The id of the act a table step arrived in, when it carried one. */
export function stepActId(step: TableStepAct): string | undefined {
  return actIds.get(step);
}

/** Records the act id of a step (the act feed does this; tests use it too). */
export function tagStepActId(step: TableStepAct, id: string): TableStepAct {
  if (id) actIds.set(step, id);
  return step;
}

function tableSteps(run: readonly Act[]): TableStepAct[] {
  const steps: TableStepAct[] = [];
  for (const act of run) {
    if (!act.refused && act.body?.case === 'tableStep') {
      steps.push(tagStepActId(act.body.value, act.id));
    }
  }
  return steps;
}

/**
 * The run's tables, read once with ListTables and then kept by the
 * `TableStepAct` acts, each of which carries the whole table after it.
 * Live steps show one at a time on a pace; catch-up applies at once.
 */
export function useTables(session: string, member: string): UseTablesResult {
  const key = `${session}\u0000${member}`;
  const keyRef = useRef(key);
  keyRef.current = key;

  const [tables, setTablesState] = useState<readonly GameTable[]>([]);
  // The tables as last put, readable at once (a state updater runs later).
  const tablesRef = useRef<readonly GameTable[]>([]);
  const setTables = useCallback((next: readonly GameTable[]) => {
    tablesRef.current = next;
    setTablesState(next);
  }, []);
  const [playing, setPlaying] = useState<TableStepAct | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // Each queued step is tagged with the order it arrived, so a refetch can
  // drop the steps older than the table it read and keep the newer ones.
  const queueRef = useRef<{ order: number; step: TableStepAct }[]>([]);
  const orderRef = useRef(0);
  // The arrival order of the last step applied to each table: a read sent
  // before it is older than that table's stepped state and must not undo it.
  const appliedRef = useRef(new Map<string, number>());
  const [behind, setBehind] = useState(false);
  const [caughtUp, setCaughtUp] = useState<readonly TableStepAct[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const applyStep = useCallback(
    (step: TableStepAct, order: number) => {
      if (step.table) {
        const table = step.table;
        appliedRef.current.set(table.id, order);
        setTables(replaceTable(tablesRef.current, table));
      }
      setPlaying(step);
    },
    [setTables]
  );

  // Applies the next queued step and arms the pace timer, or goes idle.
  const advance = useCallback(() => {
    timerRef.current = null;
    const next = queueRef.current.shift();
    setBehind(queueRef.current.length > 0);
    if (!next) return;
    applyStep(next.step, next.order);
    timerRef.current = setTimeout(advance, TABLE_STEP_PACE_MS);
  }, [applyStep]);

  // `followUp` is true only for the one read a stale read asks for; it never
  // asks for another. It belongs to this call, so a second read that lands
  // while a follow-up is out still gets its own.
  const read = useCallback(
    async (followUp: boolean): Promise<void> => {
      if (!session || !member) return;
      const requested = `${session}\u0000${member}`;
      // Steps that arrived before this read was sent are older than its answer.
      const sentAfter = orderRef.current;
      let again = false;
      setLoading(true);
      try {
        const response = await sessionClient.listTables({ session, member });
        if (keyRef.current !== requested) return;
        // A table whose last applied step arrived after this read was sent keeps
        // its stepped state (the read is older); the rest take the read. Arrival
        // order decides, never a clock.
        const newer = (id: string): boolean =>
          (appliedRef.current.get(id) ?? 0) > sentAfter;
        const previous = tablesRef.current;
        let kept = false;
        const next: GameTable[] = [];
        for (const read of response.tables) {
          const mine = newer(read.id)
            ? previous.find((t) => t.id === read.id)
            : undefined;
          if (mine) kept = true;
          next.push(mine ?? read);
        }
        // A table the read does not list is dropped unless a step added or
        // changed it after the read was sent.
        for (const had of previous) {
          if (!response.tables.some((t) => t.id === had.id) && newer(had.id)) {
            next.push(had);
            kept = true;
          }
        }
        setTables(next);
        // The read was older than a step: read once more so the list converges.
        // That read is sent after the step, so it cannot be held back again.
        again = kept && !followUp;
        queueRef.current = queueRef.current.filter((q) => q.order > sentAfter);
        setBehind(queueRef.current.length > 0);
        setError(null);
      } catch (err) {
        if (keyRef.current !== requested) return;
        setError(
          err instanceof Error ? err : new Error('ListTables RPC failed')
        );
      } finally {
        if (keyRef.current === requested) setLoading(false);
      }
      // One follow-up only: it is sent after the step, and never chains.
      if (again) await readRef.current(true);
    },
    [session, member, setTables]
  );
  const readRef = useRef<(followUp: boolean) => Promise<void>>(async () => {});
  readRef.current = read;
  const refetch = useCallback(() => read(false), [read]);

  useEffect(() => {
    queueRef.current = [];
    appliedRef.current.clear();
    setBehind(false);
    setCaughtUp([]);
    stopTimer();
    setTables([]);
    setPlaying(null);
    setError(null);
    if (session && member) void refetch();
    return stopTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const acceptActs = useCallback(
    (run: readonly Act[], source: 'live' | 'catchup') => {
      const steps = tableSteps(run);
      if (steps.length === 0) return;
      if (source === 'catchup') {
        stopTimer();
        const fresh = steps.map((step) => ({
          order: ++orderRef.current,
          step,
        }));
        const everything = [...queueRef.current, ...fresh];
        const all = everything.map((q) => q.step);
        for (const q of everything) {
          if (q.step.table) appliedRef.current.set(q.step.table.id, q.order);
        }
        queueRef.current = [];
        setBehind(false);
        setCaughtUp(all);
        setTables(
          all.reduce(
            (acc, step) => (step.table ? replaceTable(acc, step.table) : acc),
            tablesRef.current
          )
        );
        setPlaying(null);
        return;
      }
      for (const step of steps) {
        queueRef.current.push({ order: ++orderRef.current, step });
      }
      setBehind(true);
      if (timerRef.current === null) advance();
    },
    [advance, setTables, stopTimer]
  );

  return {
    tables,
    playing,
    behind,
    caughtUp,
    loading,
    error,
    refetch,
    acceptActs,
  };
}

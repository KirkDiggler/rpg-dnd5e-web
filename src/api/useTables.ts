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

  const [tables, setTables] = useState<readonly GameTable[]>([]);
  const [playing, setPlaying] = useState<TableStepAct | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // Each queued step is tagged with the order it arrived, so a refetch can
  // drop the steps older than the table it read and keep the newer ones.
  const queueRef = useRef<{ order: number; step: TableStepAct }[]>([]);
  const orderRef = useRef(0);
  const [behind, setBehind] = useState(false);
  const [caughtUp, setCaughtUp] = useState<readonly TableStepAct[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const applyStep = useCallback((step: TableStepAct) => {
    if (step.table) {
      const table = step.table;
      setTables((previous) => replaceTable(previous, table));
    }
    setPlaying(step);
  }, []);

  // Applies the next queued step and arms the pace timer, or goes idle.
  const advance = useCallback(() => {
    timerRef.current = null;
    const next = queueRef.current.shift();
    setBehind(queueRef.current.length > 0);
    if (!next) return;
    applyStep(next.step);
    timerRef.current = setTimeout(advance, TABLE_STEP_PACE_MS);
  }, [applyStep]);

  const refetch = useCallback(async () => {
    if (!session || !member) return;
    const requested = `${session}\u0000${member}`;
    // Steps that arrived before this read was sent are older than its answer.
    const sentAfter = orderRef.current;
    setLoading(true);
    try {
      const response = await sessionClient.listTables({ session, member });
      if (keyRef.current !== requested) return;
      setTables(response.tables);
      queueRef.current = queueRef.current.filter((q) => q.order > sentAfter);
      setBehind(queueRef.current.length > 0);
      setError(null);
    } catch (err) {
      if (keyRef.current !== requested) return;
      setError(err instanceof Error ? err : new Error('ListTables RPC failed'));
    } finally {
      if (keyRef.current === requested) setLoading(false);
    }
  }, [session, member]);

  useEffect(() => {
    queueRef.current = [];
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
        const all = [...queueRef.current.map((q) => q.step), ...steps];
        queueRef.current = [];
        setBehind(false);
        setCaughtUp(all);
        setTables((previous) =>
          all.reduce(
            (acc, step) => (step.table ? replaceTable(acc, step.table) : acc),
            previous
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
    [advance, stopTimer]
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

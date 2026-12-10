import type { ViewerAnswer } from '@/components/session/tables/tableOffers';
import { replaceTable } from '@/components/session/tables/tableState';
import { Code, ConnectError } from '@connectrpc/connect';
import type { TableRefused } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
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
  /** The tables the server could not read, with its words; none from an older server. */
  refused: readonly TableRefused[];
  /** The step being shown now, or null (none yet, or after a catch-up). */
  playing: TableStepAct | null;
  /** The shown table is behind the latest one received (steps still queued). */
  behind: boolean;
  /** The steps the last catch-up applied at once, in order, for lines of mine they carry. */
  caughtUp: readonly TableStepAct[];
  loading: boolean;
  error: Error | null;
  /**
   * What the server last said about each table to this viewer: its offers
   * and the server's time (see `ViewerAnswer`). Never touched by a step.
   */
  answers: ReadonlyMap<string, ViewerAnswer>;
  /** Takes a place in the order answers are sent; hand it back to `noteAnswer`. */
  ticket: () => number;
  /** Records the offers on a move's answer (the table itself reaches us as acts). */
  noteAnswer: (table: GameTable | undefined, ticket: number) => void;
  /**
   * Reads the tables again for the offers alone: tables and queued steps are
   * left as they are, so the pace of a played-out step is never cut short.
   */
  refreshOffers: () => Promise<void>;
  /**
   * The server's own sentence when the list was refused as a table saved
   * before the table changed (FailedPrecondition), else null.
   */
  listRefusal: string | null;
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

/** The server's own sentence when a list was refused as a saved-before-the-change table. */
function refusalOf(err: unknown): string | null {
  const connectErr = ConnectError.from(err);
  return connectErr.code === Code.FailedPrecondition
    ? connectErr.rawMessage
    : null;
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
  const [listRefusal, setListRefusal] = useState<string | null>(null);
  const [refused, setRefused] = useState<readonly TableRefused[]>([]);

  // What the server last said to this viewer about each table. A ticket is
  // taken when a question is sent, and the answer to an earlier question never
  // replaces the answer to a later one, whatever order they arrive in.
  const [answers, setAnswers] = useState<ReadonlyMap<string, ViewerAnswer>>(
    new Map()
  );
  const answersRef = useRef<ReadonlyMap<string, ViewerAnswer>>(new Map());
  const ticketsRef = useRef(new Map<string, number>());
  const sentRef = useRef(0);
  const seqRef = useRef(0);
  const ticket = useCallback(() => ++sentRef.current, []);
  const putAnswers = useCallback(
    (read: readonly GameTable[], sent: number, listed: boolean) => {
      const next = new Map(answersRef.current);
      const arrivedAt = Date.now();
      for (const t of read) {
        if ((ticketsRef.current.get(t.id) ?? 0) > sent) continue;
        ticketsRef.current.set(t.id, sent);
        next.set(t.id, {
          offers: t.offers,
          asOf: t.asOf,
          watchingNext: t.watchingNext,
          arrivedAt,
          seq: ++seqRef.current,
        });
      }
      if (listed) {
        // A list is every table the viewer sees: one it leaves out is gone.
        for (const id of [...next.keys()]) {
          if (
            !read.some((t) => t.id === id) &&
            (ticketsRef.current.get(id) ?? 0) <= sent
          ) {
            next.delete(id);
            ticketsRef.current.delete(id);
          }
        }
      }
      answersRef.current = next;
      setAnswers(next);
    },
    []
  );
  const noteAnswer = useCallback(
    (table: GameTable | undefined, sent: number) => {
      if (table) putAnswers([table], sent, false);
    },
    [putAnswers]
  );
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
      const sent = ++sentRef.current;
      let again = false;
      setLoading(true);
      try {
        const response = await sessionClient.listTables({ session, member });
        if (keyRef.current !== requested) return;
        putAnswers(response.tables, sent, true);
        setRefused(response.refused ?? []);
        setListRefusal(null);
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
        setListRefusal(refusalOf(err));
        setError(
          err instanceof Error ? err : new Error('ListTables RPC failed')
        );
      } finally {
        if (keyRef.current === requested) setLoading(false);
      }
      // One follow-up only: it is sent after the step, and never chains.
      if (again) await readRef.current(true);
    },
    [session, member, setTables, putAnswers]
  );
  const readRef = useRef<(followUp: boolean) => Promise<void>>(async () => {});
  readRef.current = read;
  const refetch = useCallback(() => read(false), [read]);

  const refreshOffers = useCallback(async (): Promise<void> => {
    if (!session || !member) return;
    const requested = `${session}\u0000${member}`;
    const sent = ++sentRef.current;
    try {
      const response = await sessionClient.listTables({ session, member });
      if (keyRef.current !== requested) return;
      putAnswers(response.tables, sent, true);
      setRefused(response.refused ?? []);
      setListRefusal(null);
    } catch (err) {
      if (keyRef.current !== requested) return;
      const refusal = refusalOf(err);
      setListRefusal(refusal);
      // The sentence of an old run is shown and is not retried; any other
      // failure is the caller's to retry.
      if (refusal === null) throw err;
    }
  }, [session, member, putAnswers]);

  useEffect(() => {
    queueRef.current = [];
    appliedRef.current.clear();
    setBehind(false);
    setCaughtUp([]);
    stopTimer();
    setTables([]);
    setPlaying(null);
    setError(null);
    setListRefusal(null);
    setRefused([]);
    answersRef.current = new Map();
    ticketsRef.current.clear();
    setAnswers(answersRef.current);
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
    refused,
    answers,
    ticket,
    noteAnswer,
    refreshOffers,
    listRefusal,
    refetch,
    acceptActs,
  };
}

import type { Act } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useCallback, useEffect, useRef } from 'react';
import type { SessionRefreshKey } from '../useCoalescedSessionRefreshes';

/**
 * Whether a delivered run of acts may have changed which game tables this
 * player can see, so the table list is read again. The server's list is the
 * truth (sight is never worked out here); this only says when to ask.
 *
 * - My own walk or relocation: my position changed, so what I can see may have.
 * - A door act: a door opening or closing changes what everyone can see.
 * - A step for a table that is not in my list: it is shown as it arrives, and
 *   one read confirms what the list holds.
 *
 * The read goes through the coalesced refresh, so a burst of acts (a long walk)
 * is one read, with at most one in flight.
 */
export function actsChangeTableSight(
  run: readonly Act[],
  member: string,
  listed: ReadonlySet<string>
): boolean {
  for (const act of run) {
    if (act.refused) continue;
    const body = act.body;
    switch (body.case) {
      case 'walk':
      case 'relocate':
        // Any act that moves me: what I can see may have changed.
        if (body.value.mover?.id === member) return true;
        break;
      case 'door':
        return true;
      case 'tableStep':
        if (!listed.has(body.value.tableId)) return true;
        break;
      default:
        break;
    }
  }
  return false;
}

/**
 * A key for who is in live sight (never a remembered sighting). When it
 * changes, someone came into or left my view and the table list may differ.
 */
export function sightKey(liveSighted: ReadonlySet<string>): string {
  return [...liveSighted].sort().join('\u0000');
}

/**
 * Asks for the table list again when what I can see may have changed: after
 * my own walk, a door, a step for a table I do not list, and when someone
 * comes into or leaves my live sight. Every ask goes through the coalesced
 * refresh, so a burst (a long walk) is one read with at most one in flight.
 */
export function useTableListRefresh(args: {
  scheduleRefresh: (keys: readonly SessionRefreshKey[]) => void;
  member: string;
  listed: readonly GameTable[];
  /** `sightKey` of who is in live sight now. */
  sightedAs: string;
}): (run: readonly Act[]) => void {
  const { scheduleRefresh, member, listed, sightedAs } = args;
  const listedRef = useRef<ReadonlySet<string>>(new Set());
  listedRef.current = new Set(listed.map((t) => t.id));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false; // the list was read when the scene opened
      return;
    }
    scheduleRefresh(['tables']);
  }, [sightedAs, scheduleRefresh]);
  return useCallback(
    (run: readonly Act[]) => {
      if (actsChangeTableSight(run, member, listedRef.current)) {
        scheduleRefresh(['tables']);
      }
    },
    [member, scheduleRefresh]
  );
}

/** Whether a delivered run holds a step of a table (one the server did not refuse). */
export function actsStepATable(run: readonly Act[]): boolean {
  return run.some((act) => !act.refused && act.body.case === 'tableStep');
}

/** Waits before each retry of a failed offers read; the bound is its length. */
export const OFFERS_RETRY_BACKOFF_MS: readonly number[] = [1000, 2000, 4000];

/**
 * Reads the viewer's offers again after a step of a table arrives. A step's
 * table never carries the viewer's offers (they ride only on the viewer's own
 * answers), so the offers are learned by asking, never worked out.
 *
 * A burst of steps (a long catch-up, or several in one run) is ONE read: the
 * ask waits one zero-delay task so the burst lands first, at most one read is
 * out at a time, and steps that arrive while it is out are one trailing read,
 * so nothing loops and no step is left unanswered.
 *
 * A failed read is tried again after `OFFERS_RETRY_BACKOFF_MS` (a bounded
 * schedule, 1 s, 2 s, 4 s: no step may come to ask again, for the table can be
 * waiting on me). When the bound is spent `onFailed(true)` says so, and the
 * returned function's `retry()` reads again (and says `onFailed(false)`).
 */
export function useStepOffersRefresh(
  refresh: () => Promise<void>,
  options: { onFailed?: (failed: boolean) => void } = {}
): ((run: readonly Act[]) => void) & { retry: () => void } {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const failedRef = useRef(options.onFailed);
  failedRef.current = options.onFailed;
  const state = useRef({
    pending: false,
    running: false,
    timer: null as ReturnType<typeof setTimeout> | null,
    wake: null as (() => void) | null,
    attempts: 0,
    disposed: false,
  });
  useEffect(() => {
    const s = state.current;
    s.disposed = false;
    return () => {
      s.disposed = true;
      s.pending = false;
      if (s.timer !== null) clearTimeout(s.timer);
      s.timer = null;
      s.wake?.();
    };
  }, []);
  const drain = useCallback(async () => {
    const s = state.current;
    if (s.running) return;
    s.running = true;
    try {
      while (s.pending && !s.disposed) {
        s.pending = false;
        try {
          await refreshRef.current();
          s.attempts = 0;
          failedRef.current?.(false);
        } catch {
          const wait = OFFERS_RETRY_BACKOFF_MS[s.attempts];
          s.attempts += 1;
          if (wait === undefined) {
            s.attempts = 0;
            failedRef.current?.(true);
          } else {
            await new Promise<void>((resolve) => {
              const t = setTimeout(resolve, wait);
              s.wake = () => {
                clearTimeout(t);
                resolve();
              };
            });
            s.wake = null;
            s.pending = true;
          }
        }
      }
    } finally {
      s.running = false;
    }
  }, []);
  const ask = useCallback(() => {
    const s = state.current;
    s.pending = true;
    if (s.running || s.timer !== null) return;
    s.timer = setTimeout(() => {
      s.timer = null;
      void drain();
    }, 0);
  }, [drain]);
  const note = useCallback(
    (run: readonly Act[]) => {
      if (actsStepATable(run)) ask();
    },
    [ask]
  );
  const retry = useCallback(() => {
    state.current.attempts = 0;
    failedRef.current?.(false);
    ask();
  }, [ask]);
  return Object.assign(note, { retry });
}

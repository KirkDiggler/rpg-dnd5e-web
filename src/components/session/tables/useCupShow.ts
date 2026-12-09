import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useEffect, useRef, useState } from 'react';
import { showPlan, type ViewerAnswer } from './tableOffers';

/** When my last Roll was sent and answered, so the beat is measured from the answer. */
export type RollAck = { at: number } | 'pending' | null;

/**
 * The refusal the server gives a Show that came too early: its sentence, its
 * sentinel words, or its code, so rewording one does not silence the retry.
 */
const TOO_EARLY = /long enough|beat not passed|beat_not_passed/i;
/** The refusal for a Show with no roll under the cup (another tab showed it). */
/** A table I no longer see: the Show has nowhere to go and is not tried again. */
const NO_TABLE = /no such table/i;
const NO_CUP = /no roll under the cup|no cup|no_cup/i;
/** The least wait before an early Show is tried again. */
export const SHOW_RETRY_MIN_MS = 600;

/**
 * A key for my roll while it is under the cup and I can see my faces, or
 * null. Only my own seat counts: another seat's cup is never mine to show.
 *
 * The key is what identifies the roll (the hand, the dice already kept, how
 * many dice were rolled), not its faces: turning a die changes a face but not
 * the roll, so a landed turn neither looks like a new roll nor sends a second
 * Show.
 */
export function myCupKey(table: GameTable, member: string): string | null {
  const seat = table.hand?.seats.find((s) => s.memberId === member);
  if (!seat?.underCup || seat.rolled.length === 0) return null;
  return `${table.handsPlayed}|${seat.kept.join(',')}|${seat.rolled.length}`;
}

export interface UseCupShowArgs {
  table: GameTable;
  viewerMember: string;
  /** Steps are still queued; the table shown is not the latest. */
  behind: boolean;
  rollAck: RollAck;
  /**
   * What the server last said about my table: its offers and its clock. With
   * offers, the Show waits `not_before - as_of` counted from when this answer
   * arrived and goes only while a show is listed; without `as_of` it falls back
   * to the beat from the roll's answer, and without offers it is as it was.
   */
  answer?: ViewerAnswer;
  /** A face picker is open: no Show is sent, even past the beat, until it closes. */
  hold?: boolean;
  /**
   * When a turn landed (or the picker was cancelled after one) while I may turn
   * another: the Show goes one beat after it, max(beat, 600 ms), whatever the
   * roll's own beat already did. Null when there is none.
   */
  restartAt?: number | null;
  /** Sends my Show; it is told how long it may take before it is given up on. */
  send: (options: { timeoutMs: number }) => Promise<void>;
  onFail: (error: unknown) => void;
  /** A Show settled (shown, or already shown elsewhere): drop its failure notice. */
  onSettled?: () => void;
}

/** The least a Show may take before it is given up on and tried again. */
export const SHOW_DEADLINE_MIN_MS = 5000;

/** A send that did not answer in time. */
export class ShowTimeout extends Error {
  constructor() {
    super('[deadline_exceeded] the Show did not answer in time');
  }
}

/**
 * An honest roll is Roll, then Show. There is no Show button: the client
 * sends it by itself once the game's beat has passed since my roll was
 * answered. The server judges the beat; this only waits, and sends no time
 * and no faces.
 *
 * Every exit from a send, and what happens next. An attempt only runs while
 * my seat is still under the cup at this table, the hook is mounted and no
 * steps are queued; a failed attempt tries again a beat later (at least
 * 600 ms), so there is at most one attempt per beat and nothing loops.
 *
 * | exit from a send                  | what happens next                                  |
 * |-----------------------------------|----------------------------------------------------|
 * | success                           | settled: the Shown step clears the cup and the failure notice |
 * | never answers                     | given up on after max(beat, 5 s); handled as a network error |
 * | too early (beat not passed)       | no notice; try again a beat later                  |
 * | no such table (out of sight)      | reported once; never tried again |
 * | no roll under the cup             | settled (another tab showed it): no notice, no retry |
 * | any other refusal, network error  | notice once per attempt; try again a beat later    |
 * | unmounted mid-flight              | nothing: no notice, no timer                       |
 * | cup cleared mid-flight (or at any time) | nothing sent or retried; the failure notice goes |
 * | steps queued when a retry is due  | the retry waits until the queue has played         |
 * | a turn landed (restartAt)         | the grace: the Show goes one beat after that turn's answer, a new grace for each turn; the queued keep or the last turn allowed ends it (the caller passes no restartAt then) |
 * | a face picker is open (hold)      | nothing is sent, even past the beat; when it closes the Show goes at once if the beat has passed, or at the beat |
 */
export function useCupShow({
  table,
  viewerMember,
  behind,
  rollAck,
  answer,
  hold = false,
  restartAt = null,
  send,
  onFail,
  onSettled,
}: UseCupShowArgs): void {
  const key = myCupKey(table, viewerMember);
  const beatMs = (table.game?.rollBeatSeconds ?? 0) * 1000;
  const waitMs = Math.max(beatMs, SHOW_RETRY_MIN_MS);
  const sentFor = useRef<string | null>(null);
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const liveKey = useRef<string | null>(key);
  liveKey.current = key;
  const mounted = useRef(true);
  const latest = useRef({ send, onFail, onSettled });
  latest.current = { send, onFail, onSettled };
  const deadlineMs = Math.max(beatMs, SHOW_DEADLINE_MIN_MS);
  const [rearm, setRearm] = useState(0);
  // The earliest due time any answer gave this roll: a second answer for the
  // same roll (a re-read) never pushes the Show later than the first did.
  const dueRef = useRef<{ key: string; at: number } | null>(null);

  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
  };
  const clearAll = () => {
    for (const t of timers.current) clearTimeout(t);
    timers.current.clear();
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearAll();
    };
  }, []);
  const hadKey = useRef(false);
  useEffect(() => {
    if (key) {
      hadKey.current = true;
      return;
    }
    sentFor.current = null;
    dueRef.current = null;
    clearAll();
    // A cup I was showing has cleared: whatever the Show's failure notice said,
    // nothing is trying any more.
    if (hadKey.current) {
      hadKey.current = false;
      latest.current.onSettled?.();
    }
  }, [key]);

  useEffect(() => {
    // Steps still queued may hold my own Shown, which would settle this.
    if (!key || behind || hold || rollAck === 'pending') return;
    if (sentFor.current === key) return;
    // The beat runs from the roll's answer. After a turn it is a grace of one
    // beat from that turn's answer, so another die can be turned unhurried; the
    // caller passes no restartAt once the player is done (Keep queued, or no
    // turns left), and the Show then goes at the original beat end. A grace
    // always ends at or after the original beat end. No answer on record is a
    // reload or a second tab: the beat may have passed.
    const wait =
      restartAt !== null ? Math.max(beatMs, SHOW_RETRY_MIN_MS) : beatMs;
    const since = restartAt ?? (rollAck ? rollAck.at : null);
    const waited = since !== null ? Date.now() - since : wait;
    let delay = Math.max(0, wait - waited);
    const plan = showPlan(answer);
    // Offers present and no show listed: the server has not offered one, so
    // none is sent (the next answer that lists it re-runs this).
    if (plan.kind === 'none') return;
    if (plan.kind === 'due') {
      const held = dueRef.current;
      const at =
        held && held.key === key ? Math.min(held.at, plan.at) : plan.at;
      dueRef.current = { key, at };
      const offered = Math.max(0, at - Date.now());
      // The grace after a turn only ever lengthens the wait.
      delay = restartAt !== null ? Math.max(delay, offered) : offered;
    }
    const stillMine = () => mounted.current && liveKey.current === key;

    const attempt = async (): Promise<void> => {
      if (!stillMine()) return;
      sentFor.current = key;
      try {
        let deadline: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            latest.current.send({ timeoutMs: deadlineMs }),
            new Promise<never>((_, reject) => {
              deadline = setTimeout(
                () => reject(new ShowTimeout()),
                deadlineMs
              );
            }),
          ]);
        } finally {
          clearTimeout(deadline);
        }
        if (stillMine()) latest.current.onSettled?.();
      } catch (error) {
        if (!stillMine()) return;
        const message = error instanceof Error ? error.message : String(error);
        if (NO_TABLE.test(message)) {
          // Reported once, never retried: there is no table to show at.
          latest.current.onFail(error);
          return;
        }
        // Another tab already showed it: the Shown step settles this one.
        if (NO_CUP.test(message)) {
          latest.current.onSettled?.();
          return;
        }
        if (!TOO_EARLY.test(message)) latest.current.onFail(error);
        // Clear the mark and try again a beat later, whatever the failure.
        sentFor.current = null;
        later(() => setRearm((n) => n + 1), waitMs);
      }
    };

    const timer = setTimeout(() => void attempt(), delay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, behind, hold, restartAt, rollAck, answer, beatMs, rearm]);
}

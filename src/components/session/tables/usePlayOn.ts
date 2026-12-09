import { useEffect, useRef, useState } from 'react';
import { playOnPlan, type ViewerAnswer } from './tableOffers';
import { isConnectionError } from './tableRefusal';
import { SHOW_DEADLINE_MIN_MS, SHOW_RETRY_MIN_MS } from './useCupShow';

/** The refusal for a table I no longer see: reported once, not tried again. */
const NO_TABLE = /no such table/i;

/** Refusals one offer gets before it is left alone (its notice stays up). */
export const PLAY_ON_MAX_REFUSALS = 5;

export interface UsePlayOnArgs {
  /** What the server last said about my table: its offers and its clock. */
  answer?: ViewerAnswer;
  /** Sends my `play_on`; it is told how long it may take before it is given up on. */
  send: (options: { timeoutMs: number }) => Promise<void>;
  onFail: (error: unknown) => void;
  /** A nudge settled: drop its failure notice. */
  onSettled?: () => void;
}

/**
 * The nudge that moves a table along once a guard's wait has ended. The
 * server lists `play_on` with a `not_before`; the client waits
 * `not_before - as_of` counted from when the answer arrived (never reading
 * `not_before` on its own clock), then sends `play_on` by itself.
 *
 * It sends nothing unless the server lists it. One nudge is sent for each
 * offer (told by its `not_before`): another answer that lists the same offer
 * is the same nudge and sends nothing more, because `play_on` sent when
 * nothing is due is a no-op on the server, not a refusal. A later
 * `not_before` is a new offer. It is tried again only when the server
 * refuses (or the connection fails), one attempt per beat, and never after
 * the table is out of sight. The move's own answer is read like any other
 * move's, so the next offers arrive with it.
 */
export function usePlayOn({
  answer,
  send,
  onFail,
  onSettled,
}: UsePlayOnArgs): void {
  const plan = playOnPlan(answer);
  const key = plan.kind === 'due' ? plan.key : null;
  const at = plan.kind === 'due' ? plan.at : 0;
  const sentFor = useRef<string | null>(null);
  const mounted = useRef(true);
  const latest = useRef({ send, onFail, onSettled });
  latest.current = { send, onFail, onSettled };
  const [rearm, setRearm] = useState(0);
  const refusals = useRef<{ key: string; n: number } | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (retry.current) clearTimeout(retry.current);
    };
  }, []);

  useEffect(() => {
    if (key === null) {
      // Not offered (any more): nothing is sent, and the next offer is new.
      sentFor.current = null;
      return;
    }
    if (sentFor.current === key) return;
    const attempt = async (): Promise<void> => {
      if (!mounted.current) return;
      sentFor.current = key;
      let deadline: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          latest.current.send({ timeoutMs: SHOW_DEADLINE_MIN_MS }),
          new Promise<never>((_, reject) => {
            deadline = setTimeout(
              () =>
                reject(
                  new Error('[deadline_exceeded] the nudge did not answer')
                ),
              SHOW_DEADLINE_MIN_MS
            );
          }),
        ]);
        if (mounted.current) latest.current.onSettled?.();
      } catch (error) {
        // A failure for an offer that is no longer the one in force (a newer
        // one was sent, or it was withdrawn) is not this hook's to report or
        // retry, and must not clear the newer offer's mark.
        if (!mounted.current || sentFor.current !== key) return;
        latest.current.onFail(error);
        const message = error instanceof Error ? error.message : String(error);
        if (NO_TABLE.test(message)) return;
        // Refused: try again a beat later, from the offer then in force.
        // Only a real refusal counts toward the cap: a lost connection is
        // paced (a beat) but never given up on, so an outage ends with the
        // nudge sent.
        if (!isConnectionError(error)) {
          const seen = refusals.current;
          const n = (seen && seen.key === key ? seen.n : 0) + 1;
          refusals.current = { key, n };
          // Past the cap the offer is left alone; the notice stays up. A new
          // offer (another not_before) starts fresh.
          if (n >= PLAY_ON_MAX_REFUSALS) return;
        }
        sentFor.current = null;
        retry.current = setTimeout(
          () => setRearm((n) => n + 1),
          SHOW_RETRY_MIN_MS
        );
      } finally {
        clearTimeout(deadline);
      }
    };
    const timer = setTimeout(
      () => void attempt(),
      Math.max(0, at - Date.now())
    );
    return () => clearTimeout(timer);
  }, [key, at, rearm]);
}

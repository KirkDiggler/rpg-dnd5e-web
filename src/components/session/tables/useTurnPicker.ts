import { useCallback, useEffect, useRef, useState } from 'react';
import { SHOW_DEADLINE_MIN_MS } from './useCupShow';

/** A Turn that did not answer in time. */
export class TurnTimeout extends Error {
  constructor() {
    super('[deadline_exceeded] the Turn did not answer in time');
  }
}

/** The longest a Turn may take: the beat, or 5 s if that is shorter. */
export function turnDeadlineMs(beatSeconds: number): number {
  return Math.max(beatSeconds * 1000, SHOW_DEADLINE_MIN_MS);
}

export interface UseTurnPickerArgs {
  /** My roll's key while it is under my cup, else null. */
  cupKey: string | null;
  deadlineMs: number;
  /** Sends the turn; it rejects on a refusal or a failure. */
  turn: (
    index: number,
    face: number,
    options: { timeoutMs: number }
  ) => Promise<void>;
  onFail: (error: unknown) => void;
}

/**
 * The face picker on one of my dice and the Turn it sends. While the picker
 * is open the auto-Show holds (`turning !== null`), so a Turn that never
 * answered would hold the cup; every Turn is therefore given up on after
 * `deadlineMs`.
 *
 * Every exit from a Turn, and what happens next:
 *
 * | exit from a Turn           | what happens next                                           |
 * |----------------------------|-------------------------------------------------------------|
 * | success                    | the picker closes; the hold stays while I may turn another die, until I am done or the cup clears; no notice |
 * | refusal                    | the picker closes (hold released), Turn is offered again; the sentence is reported |
 * | done turning               | the hold is released; the Show goes at once or at the beat |
 * | network error              | same as a refusal, reported as a connection error           |
 * | never answers              | given up on after `deadlineMs`, handled as a network error  |
 * | cup cleared mid-flight     | the picker closes at once; the late answer reports nothing  |
 * | unmounted mid-flight       | nothing: no state change, no report                         |
 *
 * Cancel is only held back while a Turn is in flight, so never for longer
 * than `deadlineMs`.
 */
export function useTurnPicker({
  cupKey,
  deadlineMs,
  turn,
  onFail,
}: UseTurnPickerArgs) {
  const [turning, setTurning] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // After a turn I may turn another die while the cup is down: the Show waits
  // until I say I am done (or the cup clears, or no turn is left).
  const [holding, setHolding] = useState(false);
  const call = useRef(0); // identifies the Turn whose answer still counts
  const latest = useRef({ turn, onFail, deadlineMs });
  latest.current = { turn, onFail, deadlineMs };

  useEffect(() => {
    if (!cupKey) {
      call.current += 1; // a late answer no longer counts
      setTurning(null);
      setBusy(false);
      setHolding(false);
    }
  }, [cupKey]);
  useEffect(
    () => () => {
      call.current += 1;
    },
    []
  );

  const start = useCallback((index: number) => setTurning(index), []);
  const done = useCallback(() => setHolding(false), []);
  const cancel = useCallback(() => {
    if (!busy) setTurning(null);
  }, [busy]);

  const choose = useCallback(
    (face: number) => {
      if (turning === null) return;
      const mine = ++call.current;
      const { turn: send, deadlineMs: ms } = latest.current;
      setBusy(true);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new TurnTimeout()), ms);
      });
      void Promise.race([
        send(turning, face, { timeoutMs: ms }),
        deadline,
      ]).then(
        () => {
          clearTimeout(timer);
          if (call.current !== mine) return;
          setBusy(false);
          setTurning(null);
          setHolding(true);
        },
        (error) => {
          clearTimeout(timer);
          if (call.current !== mine) return;
          setBusy(false);
          setTurning(null);
          setHolding(false);
          latest.current.onFail(error);
        }
      );
    },
    [turning]
  );

  return { turning, busy, holding, start, cancel, choose, done };
}

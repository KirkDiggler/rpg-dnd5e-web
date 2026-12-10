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
    options: { timeoutMs: number; move?: string }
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
 * | success                    | the picker closes; a grace of one beat starts from the answer (the Show goes then unless another turn, or Keep, or the limit, changes it); no notice |
 * | cancel                     | the picker closes; once a turn has landed a new grace starts |
 * | refusal                    | the picker closes (hold released), Turn is offered again; the sentence is reported |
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
  // The offer the open picker belongs to, by its move's name ('' when it has none).
  const [turningMove, setTurningMove] = useState('');
  const [busy, setBusy] = useState(false);
  // When the grace last started: a turn landed, or the picker was cancelled
  // after one. The Show goes one beat after it, unless something ends it.
  const [restartAt, setRestartAt] = useState<number | null>(null);
  const landed = useRef(0);
  const call = useRef(0); // identifies the Turn whose answer still counts
  const latest = useRef({ turn, onFail, deadlineMs });
  latest.current = { turn, onFail, deadlineMs };

  useEffect(() => {
    if (!cupKey) {
      call.current += 1; // a late answer no longer counts
      setTurning(null);
      setBusy(false);
      landed.current = 0;
      setRestartAt(null);
    }
  }, [cupKey]);
  useEffect(
    () => () => {
      call.current += 1;
    },
    []
  );

  const start = useCallback((index: number, move = '') => {
    setTurning(index);
    setTurningMove(move);
  }, []);
  const cancel = useCallback(() => {
    if (busy) return;
    setTurning(null);
    if (landed.current > 0) setRestartAt(Date.now());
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
        // The name goes only when the offer has one: an unnamed offer sends an unnamed turn.
        send(
          turning,
          face,
          turningMove ? { timeoutMs: ms, move: turningMove } : { timeoutMs: ms }
        ),
        deadline,
      ]).then(
        () => {
          clearTimeout(timer);
          if (call.current !== mine) return;
          setBusy(false);
          setTurning(null);
          landed.current += 1;
          setRestartAt(Date.now());
        },
        (error) => {
          clearTimeout(timer);
          if (call.current !== mine) return;
          setBusy(false);
          setTurning(null);
          latest.current.onFail(error);
        }
      );
    },
    [turning, turningMove]
  );

  return { turning, turningMove, busy, restartAt, start, cancel, choose };
}

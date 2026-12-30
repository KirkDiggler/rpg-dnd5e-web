import { useCallback, useEffect, useRef, useState } from 'react';
import type { Playback } from './TossTray';
import { recordedThrow, type RollPlan } from './recorded';
import type { Sides } from './shapes';
import { CockedDieError, fps, landOn, tossHandful } from './toss';

interface LocalThrow {
  sides: Sides;
  count: number;
  targets?: number[];
}
async function freeThrow({ sides, count, targets }: LocalThrow) {
  for (let attempt = 0; ; attempt++) {
    try {
      const rolls = await tossHandful(count, Math.random, sides);
      return {
        rolls: targets ? rolls.map((die, i) => landOn(die, targets[i])) : rolls,
      };
    } catch (error) {
      if (!(error instanceof CockedDieError) || attempt >= 2) throw error;
    }
  }
}

// The clock belongs to the roll, not the optional 3D surface.
export function useTrayPlayback() {
  const [playback, setPlayback] = useState<Playback>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const active = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const interrupted = useRef(false);
  const current = useRef<Playback | undefined>(undefined);
  const arm = useCallback((result: Playback) => {
    timer.current = window.setTimeout(
      () => {
        active.current = false;
        setBusy(false);
      },
      Math.max(0, result.start + result.duration - performance.now())
    );
  }, []);
  useEffect(() => {
    // Strict Mode may replay effects when keyed rows move. Resume their clock.
    if (interrupted.current) {
      active.current = true;
      if (current.current) arm(current.current);
      interrupted.current = false;
    }
    return () => {
      interrupted.current = active.current;
      active.current = false;
      window.clearTimeout(timer.current);
    };
  }, [arm]);
  function clear() {
    if (!active.current) {
      setPlayback(undefined);
      setError(false);
    }
  }
  const startPlayback = useCallback(
    (result: Playback) => {
      current.current = result;
      setPlayback(result);
      arm(result);
    },
    [arm]
  );
  function replay() {
    if (!playback || active.current) return;
    active.current = true;
    setBusy(true);
    startPlayback({ ...playback, start: performance.now() });
  }
  const play = useCallback(
    async (input: RollPlan | LocalThrow) => {
      if (active.current) return;
      active.current = true;
      current.current = undefined;
      setPlayback(undefined);
      setBusy(true);
      setError(false);
      try {
        const result =
          'dice' in input ? await recordedThrow(input) : await freeThrow(input);
        if (!active.current) return;
        const duration = window.matchMedia('(prefers-reduced-motion: reduce)')
          .matches
          ? 0
          : ((result.rolls[0].frames.length - 1) * 1000) / fps;
        startPlayback({ ...result, start: performance.now(), duration });
      } catch {
        if (active.current) {
          active.current = false;
          setBusy(false);
          setError(true);
          setPlayback(undefined);
        }
      }
    },
    [startPlayback]
  );
  return { playback, busy, error, play, clear, replay };
}

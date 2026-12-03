import { useMemo, useState } from 'react';
import { followStops, type FollowStop } from './followGuard';
import type { SavedRunReplay } from './useSavedRun';

export interface FollowControls {
  stops: readonly FollowStop[];
  active: FollowStop | null;
  pick: (stop: FollowStop) => void;
  close: () => void;
}
export function useFollowGuard({ run, opened }: SavedRunReplay) {
  // Follow owns the selected outcome (there can be two on one record).
  // The run owns the moment, including after Follow closes.
  const [highlight, setHighlight] = useState<{
    file: typeof opened;
    member: string;
    stop: FollowStop;
  } | null>(null);
  const close = () => setHighlight(null);
  const stops = useMemo(
    () =>
      opened && run.selected
        ? followStops(run.feed.rows, run.view.steps, run.selected)
        : [],
    [opened, run.selected, run.feed.rows, run.view.steps]
  );
  const controls: FollowControls = {
    stops,
    active:
      opened &&
      highlight?.file === opened &&
      highlight.member === run.selected &&
      highlight.stop.step === run.step &&
      highlight.stop.through === run.upTo
        ? highlight.stop
        : null,
    pick: (stop) => {
      const row = run.feed.rows[stop.through - 1];
      if (!run.selected || !row) return;
      run.seekRecord(row.id);
      setHighlight({ file: opened, member: run.selected, stop });
    },
    close,
  };
  return {
    controls,
    run: {
      ...run,
      seekRecord: (id: string) => {
        close();
        run.seekRecord(id);
      },
      setStep: (n: number | null) => {
        close();
        run.setStep(n);
      },
      setSelected: (id: string | null) => {
        if (id !== run.selected) close();
        run.setSelected(id);
      },
    },
  };
}

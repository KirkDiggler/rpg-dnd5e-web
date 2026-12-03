import { useMemo, useState } from 'react';
import { followStops, type FollowStop } from './followGuard';
import { foldRun } from './runView';
import type { SavedRunReplay } from './useSavedRun';

export interface FollowControls {
  stops: readonly FollowStop[];
  active: FollowStop | null;
  pick: (stop: FollowStop) => void;
  close: () => void;
}
export function useFollowGuard(replay: SavedRunReplay) {
  const { run, opened, draft, watch } = replay;
  const [cursor, setCursor] = useState<{
    file: typeof opened;
    member: string | null;
    stop: FollowStop;
  } | null>(null);
  const moment =
    cursor && opened && cursor.file === opened && cursor.stop.step === run.step
      ? cursor.stop
      : null;
  const active =
    cursor?.member && cursor.member === run.selected ? moment : null;
  const stops = useMemo(
    () =>
      opened && run.selected
        ? followStops(run.feed.rows, run.view.steps, run.selected)
        : [],
    [opened, run.selected, run.feed.rows, run.view.steps]
  );
  const view = useMemo(
    () =>
      moment
        ? foldRun(
            {
              creatures: draft.room.monsterDeclarations.map((m) => ({
                id: m.id,
                cell: m.startingCell.location,
              })),
              partyStart: draft.room.partyStart,
              self: watch?.member,
            },
            run.feed.rows,
            moment.through
          )
        : run.view,
    [moment, draft, watch?.member, run.feed.rows, run.view]
  );
  const close = () =>
    setCursor((current) => current && { ...current, member: null });
  const controls: FollowControls = {
    active,
    stops,
    pick: (stop) => {
      if (run.selected) {
        run.setStep(stop.step);
        setCursor({ file: opened, member: run.selected, stop });
      }
    },
    close,
  };
  return {
    controls,
    run: {
      ...run,
      view,
      upTo: moment?.through ?? run.upTo,
      setStep: (n: number | null) => {
        setCursor(null);
        run.setStep(n);
      },
      setSelected: (id: string | null) => {
        if (id !== run.selected) close();
        run.setSelected(id);
      },
    },
  };
}

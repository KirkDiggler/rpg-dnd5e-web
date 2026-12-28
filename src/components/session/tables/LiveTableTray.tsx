import {
  TossTray,
  type Playback,
} from '@/components/ui/dice/playground/TossTray';
import { cupLayout } from '@/components/ui/dice/playground/cupLayout';
import { supportedPool } from '@/components/ui/dice/playground/poolLimits';
import { useTrayPlayback } from '@/components/ui/dice/playground/useTrayPlayback';
import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import styles from './TableThrow.module.css';
import skin from './TavernTable.module.css';

interface Props {
  sides: number;
  count: number;
  rolled: number[];
  kept: number[];
  compact: boolean;
  atRest: boolean;
  tabletop: boolean;
  onCompact: (value: boolean) => void;
  selection?: ComponentProps<typeof TossTray>['selection'];
}

// The panel retains its keyboard controls and cup clock even when physics is
// slow or unavailable. No offers, commands or undisclosed seat data enter here.
export default function LiveTableTray({
  sides: faces,
  count,
  rolled,
  kept,
  compact,
  atRest,
  tabletop,
  onCompact,
  selection,
}: Props) {
  const sides = supportedPool(faces, count);
  const supported =
    sides &&
    rolled.length + kept.length <= count &&
    [...rolled, ...kept].every(
      (n) => Number.isInteger(n) && n >= 1 && n <= sides
    );
  const { play, playback, busy, error, replay } = useTrayPlayback();
  // The picker is keyed by hand, seat and keeps; TableDice adds the faces.
  // A fresh snapshot (including Show) is not another throw.
  const [targets] = useState(() => [...rolled]);
  const [parked] = useState(() => [...kept]);
  const previous = useMemo<Playback[]>(
    () =>
      sides && parked.length
        ? [
            {
              start: 0,
              duration: 0,
              rolls: parked.map((value) => ({ sides, value, frames: [] })),
            },
          ]
        : [],
    [sides, parked]
  );
  const displayed = useMemo(
    () =>
      atRest && supported && sides && targets.length
        ? cupLayout(sides, targets)
        : playback,
    [atRest, supported, sides, targets, playback]
  );
  useEffect(() => {
    if (atRest || !supported || !sides || !targets.length) return;
    const timer = window.setTimeout(
      () => void play({ sides, count: targets.length, targets }),
      0
    );
    return () => window.clearTimeout(timer);
  }, [atRest, play, sides, supported, targets]);
  if (!supported || !sides || error) return null;
  if (tabletop)
    return !compact && displayed ? (
      <div className={skin.throw} data-open={!atRest}>
        <TossTray
          tabletop
          sides={sides}
          playback={displayed}
          selection={!busy ? selection : undefined}
        />
      </div>
    ) : null;
  return (
    <>
      <div className={styles.toolbar}>
        {!compact && playback && (
          <button type="button" disabled={busy} onClick={replay}>
            Replay
          </button>
        )}
        <button type="button" onClick={() => onCompact(!compact)}>
          {compact ? '3D tray' : 'Compact'}
        </button>
      </div>
      {!compact && (
        <div className={`${styles.surface} ${styles.liveSurface}`}>
          <TossTray
            sides={sides}
            previous={previous}
            empty={!displayed}
            playback={displayed}
            selection={displayed && !busy ? selection : undefined}
          />
        </div>
      )}
    </>
  );
}

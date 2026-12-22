import { Dices, X } from 'lucide-react';
import { useState } from 'react';
import { CompactRoll } from './CompactRoll';
import { RollReadout } from './RollReadout';
import styles from './TableDiceDrawer.module.css';
import { TossTray, type Playback } from './TossTray';

interface Props {
  playback?: Playback;
  busy: boolean;
  error: boolean;
  onRoll: () => void;
  label?: string;
}
/** Single-roll test harness for switching between the real compact and expanded
 * readouts without the live session or the Concepts multi-roller fixture. */
export function TableDiceDrawer({
  playback,
  busy,
  error,
  onRoll,
  label,
}: Props) {
  const [open, setOpen] = useState(false);
  const result = error ? (
    'Roll unavailable'
  ) : playback ? (
    <RollReadout key={playback.start} playback={playback} />
  ) : busy ? (
    'Rolling…'
  ) : null;
  return (
    <div
      className={styles.anchor}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      {open && (
        <section aria-label="Dice tray" className={styles.drawer}>
          <div className={styles.heading}>
            <Dices size={18} />
            {label || 'My dice'}
            <button
              type="button"
              aria-label="Close dice tray"
              onClick={() => setOpen(false)}
            >
              <X size={17} />
            </button>
          </div>
          <div className={styles.surface}>
            <TossTray sides={20} playback={playback} />
          </div>
          <div className={styles.row}>
            <output aria-live="polite">{result ?? 'd20'}</output>
            <button type="button" disabled={busy} onClick={onRoll}>
              Roll d20
            </button>
          </div>
        </section>
      )}
      {!open && (
        <div className={styles.closed}>
          {result && (
            <output aria-live="polite" title={label}>
              {playback && !error ? (
                <CompactRoll
                  key={playback.start}
                  playback={playback}
                  label={label}
                />
              ) : (
                result
              )}
            </output>
          )}
          <button
            type="button"
            title="Open dice tray"
            aria-label="Open dice tray"
            onClick={() => setOpen(true)}
          >
            <Dices size={21} />
          </button>
        </div>
      )}
    </div>
  );
}

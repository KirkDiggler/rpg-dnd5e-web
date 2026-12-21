import type {
  LiveDiceDrawerProps,
  LiveThrow,
  ThrowExit,
} from '@/playback/liveDice';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from '../Feedback/ErrorBoundary';
import { accent, liveRollPlan } from './liveRollPlan';
import { CompactRoll } from './playground/CompactRoll';
import { RollReadout } from './playground/RollReadout';
import { TossTray } from './playground/TossTray';
import { useTrayPlayback } from './playground/useTrayPlayback';
import styles from './RollStack.module.css';

// Playback owns ordering. Retain only the last completed row for each roller,
// keeping its keyed component (and therefore its frames) alive for replay.
export function LiveDiceDrawer({ active }: LiveDiceDrawerProps) {
  const [open, setOpen] = useState<string>();
  const [previous, setPrevious] = useState(active);
  const [rows, setRows] = useState(() =>
    active.map((cue) => ({ cue, done: false }))
  );
  // Preserve first-seen order: even a keyed DOM move can reconnect effects
  // (and restart the simulation) under Strict Mode. A replacement retires
  // the previous result permanently, even if the replacement is cancelled.
  if (previous !== active) {
    setPrevious(active);
    const incoming = new Map(active.map((cue) => [cue.roller.id, cue]));
    // Opening a tray opts into 3D for the next release too. Don't interrupt
    // an active roller or switch views merely because the array reordered.
    if (open !== undefined && !incoming.has(open)) {
      const fresh = active.find(
        (cue) => !previous.some((prior) => prior.id === cue.id)
      );
      if (fresh) setOpen(fresh.roller.id);
    }
    const next = rows.flatMap((row) => {
      const replacement = incoming.get(row.cue.roller.id);
      if (!replacement) return row.done ? [row] : [];
      incoming.delete(row.cue.roller.id);
      return [
        replacement.id === row.cue.id ? row : { cue: replacement, done: false },
      ];
    });
    setRows([
      ...next,
      ...Array.from(incoming.values(), (cue) => ({ cue, done: false })),
    ]);
  }
  const remember = useCallback(
    (id: string) =>
      setRows((prev) =>
        prev.map((row) => (row.cue.id === id ? { ...row, done: true } : row))
      ),
    []
  );
  const forget = useCallback(
    (id: string) => setRows((prev) => prev.filter((row) => row.cue.id !== id)),
    []
  );
  if (!rows.length) return null;
  return (
    <div
      role="group"
      aria-label="Table rolls"
      className={styles.stack}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.stopPropagation();
          setOpen(undefined);
        }
      }}
    >
      {rows.map(({ cue }) => (
        <LiveRow
          key={cue.id}
          cue={cue}
          expanded={open === cue.roller.id}
          toggle={() =>
            setOpen(open === cue.roller.id ? undefined : cue.roller.id)
          }
          retained={!active.some((t) => t.id === cue.id)}
          remember={remember}
          forget={forget}
        />
      ))}
    </div>
  );
}

interface RowProps {
  cue: LiveThrow;
  expanded: boolean;
  toggle: () => void;
  retained: boolean;
  remember: (id: string) => void;
  forget: (id: string) => void;
}
function LiveRow({
  cue: original,
  expanded,
  toggle,
  remember,
  retained,
  forget,
}: RowProps) {
  const { play, playback, busy, error, replay } = useTrayPlayback();
  const [exit, setExit] = useState<ThrowExit>();
  const reported = useRef(false);
  const [inspecting, setInspecting] = useState(false);
  const { roller, label, total } = original;
  useEffect(() => {
    if (!retained || expanded || inspecting || busy) return;
    const timer = window.setTimeout(() => forget(original.id), 15000);
    return () => window.clearTimeout(timer);
  }, [retained, expanded, inspecting, busy, forget, original]);
  const finish = useCallback(
    (reason: ThrowExit) => {
      if (reported.current) return;
      reported.current = true;
      setExit(reason);
      remember(original.id);
      original.finish(reason);
    },
    [remember, original]
  );
  useEffect(() => {
    // A keyed remount cancels the clock and any outstanding simulation. Defer
    // starting the simulation through the Strict Mode mount/cleanup probe.
    const timer = window.setTimeout(() => {
      let plan;
      try {
        plan = liveRollPlan(original);
      } catch {
        finish('unavailable');
        return;
      }
      void play(plan);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [original, play, finish]);
  useEffect(() => {
    if (exit) return;
    if (error) finish('unavailable');
    else if (playback && !busy) finish('settled');
  }, [exit, error, playback, busy, finish]);
  const visible = exit && exit !== 'settled' ? undefined : playback;
  const settled = !!exit && (!visible || !busy);
  const colour = accent(roller.id).edge;
  const name = roller.name || 'Unknown roller';
  return (
    <section
      className={styles.lane}
      style={{ borderLeftColor: colour }}
      onMouseEnter={() => setInspecting(true)}
      onMouseLeave={() => setInspecting(false)}
      onFocus={() => setInspecting(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setInspecting(false);
      }}
    >
      {expanded && (
        <section className={styles.drawer} aria-label={`${name} dice tray`}>
          <div>
            {name} · {label}
          </div>
          {visible && (
            <div className={styles.surface}>
              <ErrorBoundary
                fallback={<span>3D unavailable</span>}
                onError={() => finish('unavailable')}
              >
                <TossTray sides={20} playback={visible} />
              </ErrorBoundary>
            </div>
          )}
          <div className={styles.tools}>
            <output>
              {visible ? (
                <RollReadout key={visible.start} playback={visible} />
              ) : settled ? (
                'No recorded animation'
              ) : (
                'Rolling…'
              )}
            </output>
            {settled &&
              original.rolls.flatMap((roll, i) =>
                roll.modifiers.map((mod, j) => (
                  <span key={`${i}:${j}`} title={mod.source || mod.sourceLabel}>
                    {mod.value >= 0 ? '+' : ''}
                    {mod.value}
                  </span>
                ))
              )}
            {!exit && (
              <button type="button" onClick={() => finish('skipped')}>
                Skip animation
              </button>
            )}
            {visible && exit && (
              <button type="button" disabled={busy} onClick={replay}>
                <RotateCcw size={15} />
                Replay
              </button>
            )}
          </div>
        </section>
      )}
      <button
        className={styles.bar}
        type="button"
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Collapse' : 'Watch'} ${name} · ${label}`}
        onClick={toggle}
      >
        <span className={styles.identity}>
          <b style={{ color: colour }}>{name}</b>
          <span>{label}</span>
        </span>
        {visible ? (
          <CompactRoll key={visible.start} playback={visible} />
        ) : settled ? (
          'Result'
        ) : (
          'Rolling…'
        )}
        <strong aria-live="polite">{settled ? total : '…'}</strong>
        {expanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
      </button>
    </section>
  );
}

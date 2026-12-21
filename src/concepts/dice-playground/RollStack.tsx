import { ChevronDown, ChevronUp, Dices, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CompactRoll } from '../../components/ui/dice/playground/CompactRoll';
import { RollReadout } from '../../components/ui/dice/playground/RollReadout';
import { TossTray } from '../../components/ui/dice/playground/TossTray';
import { useTrayPlayback } from '../../components/ui/dice/playground/useTrayPlayback';
import styles from '../../components/ui/dice/RollStack.module.css';
import type { Beat } from './hudRolls';

const self = 'aldric';
type Entry =
  | Beat
  | {
      roller: string;
      name: string;
      label: string;
      plan?: undefined;
      total?: undefined;
      local: boolean;
    };
const idle: Entry = {
  roller: self,
  name: 'Aldric',
  label: 'My dice',
  local: false,
};

// Each delivery is a new array. Keep a FIFO per actor, not a single global
// animation lock. The selected actor is independent of the newest delivery.
export function RollStack({ incoming }: { incoming: readonly Beat[] }) {
  const [queues, setQueues] = useState(() => new Map<string, Entry[]>());
  const [open, setOpen] = useState<string>();
  const last = useRef<readonly Beat[] | undefined>(undefined);
  const enqueue = useCallback((batch: readonly Entry[]) => {
    setQueues((previous) => {
      const next = new Map(previous);
      for (const beat of batch)
        next.set(beat.roller, [...(next.get(beat.roller) ?? []), { ...beat }]);
      return next;
    });
  }, []);
  useEffect(() => {
    if (last.current === incoming) return;
    last.current = incoming;
    // An individual fixture button advances the viewing lane. A simultaneous
    // batch leaves the chosen roller in view.
    if (incoming.length === 1)
      setOpen((current) =>
        current === undefined ? undefined : incoming[0].roller
      );
    enqueue(incoming);
  }, [incoming, enqueue]);
  const advance = useCallback((beat: Entry) => {
    setQueues((previous) => {
      const queue = previous.get(beat.roller);
      if (queue?.[0] !== beat) return previous;
      const next = new Map(previous);
      if (queue.length > 1) next.set(beat.roller, queue.slice(1));
      else next.delete(beat.roller);
      return next;
    });
  }, []);
  const ids = [...queues.keys()].filter((id) => id !== self).reverse();
  return (
    <div
      className={styles.stack}
      aria-label="Table rolls"
      role="group"
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.stopPropagation();
          setOpen(undefined);
        }
      }}
    >
      {[...ids, self].map((id) => {
        const queue = queues.get(id) ?? [];
        return (
          <Lane
            key={id}
            beat={queue[0] ?? idle}
            pending={queue.length - 1}
            freeRoll={() =>
              enqueue([
                { roller: self, name: 'Aldric', label: 'My dice', local: true },
              ])
            }
            expanded={open === id}
            toggle={() => setOpen(open === id ? undefined : id)}
            advance={advance}
          />
        );
      })}
    </div>
  );
}

function Lane({
  beat,
  pending,
  expanded,
  toggle,
  advance,
  freeRoll,
}: {
  beat: Entry;
  pending: number;
  expanded: boolean;
  toggle: () => void;
  advance: (beat: Entry) => void;
  freeRoll: () => void;
}) {
  const { play, playback, busy, error, replay } = useTrayPlayback();
  const [inspecting, setInspecting] = useState(false);
  const mine = beat.roller === self;
  const queued = pending > 0;
  const [started, setStarted] = useState<Entry>();
  const local = 'local' in beat && beat.local;
  useEffect(() => {
    const input = local ? { sides: 20 as const, count: 1 } : beat.plan;
    if (!input) return;
    // Defer one tick so Strict Mode's mount probe cannot issue a second throw.
    const timer = window.setTimeout(() => {
      setStarted(beat);
      void play(input);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [beat, play, local]);
  const visible = started === beat ? playback : undefined;
  const settled =
    !busy &&
    ((!beat.plan && !local) || (started === beat && (!!visible || error)));
  useEffect(() => {
    if (!settled || (!queued && (mine || expanded || inspecting))) return;
    const dwell = visible
      ? Math.max(0, visible.start + visible.duration + 1350 - performance.now())
      : 1350;
    const timer = window.setTimeout(
      () => advance(beat),
      queued ? dwell : 15000
    );
    return () => window.clearTimeout(timer);
  }, [advance, beat, settled, queued, expanded, inspecting, mine, visible]);
  const colour = beat.plan?.dice[0]?.presentation?.appearance?.edge;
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
        <section
          className={styles.drawer}
          aria-label={`${beat.name} dice tray`}
        >
          <div>
            {beat.name} · {beat.label}
          </div>
          <div className={styles.surface}>
            <TossTray
              sides={20}
              playback={visible}
              empty={!visible && beat !== idle}
            />
          </div>
          <div className={styles.tools}>
            <output>
              {visible ? (
                <RollReadout key={visible.start} playback={visible} />
              ) : beat === idle ? (
                'd20'
              ) : settled ? (
                'No recorded animation'
              ) : (
                'Rolling…'
              )}
            </output>
            {visible && (
              <button
                type="button"
                disabled={busy}
                onClick={replay}
                title="Replay recorded throw"
                aria-label="Replay"
              >
                <RotateCcw size={15} />
                Replay
              </button>
            )}
            {mine && (
              <button
                type="button"
                disabled={busy || queued}
                onClick={freeRoll}
              >
                Roll d20
              </button>
            )}
          </div>
        </section>
      )}
      <button
        className={styles.bar}
        type="button"
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Collapse' : 'Watch'} ${beat.name} · ${beat.label}`}
        onClick={toggle}
      >
        <span className={styles.identity}>
          <b style={{ color: colour }}>{mine ? 'You' : beat.name}</b>
          <span>
            {beat.label}
            {queued ? ` · +${pending}` : ''}
          </span>
        </span>
        {visible ? (
          <CompactRoll key={visible.start} playback={visible} />
        ) : beat === idle ? (
          <Dices size={20} />
        ) : settled ? (
          'No trace'
        ) : (
          'Rolling…'
        )}
        <strong aria-live="polite">
          {settled ? (beat.total ?? visible?.rolls[0]?.value) : '…'}
        </strong>
        {expanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
      </button>
    </section>
  );
}

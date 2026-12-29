import type {
  LiveDiceDrawerProps,
  LiveThrow,
  ThrowCue,
  ThrowExit,
} from '@/playback/liveDice';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { ErrorBoundary } from '../Feedback/ErrorBoundary';
import { accent, liveRollPlan } from './liveRollPlan';
import { CompactRoll } from './playground/CompactRoll';
import { RollReadout } from './playground/RollReadout';
import { TossTray, type Playback } from './playground/TossTray';
import { useTrayPlayback } from './playground/useTrayPlayback';
import styles from './RollStack.module.css';

interface Snapshot {
  cue: ThrowCue;
  playback?: Playback;
}
interface Entry {
  id: string;
  history: Snapshot[];
  activeId?: string;
}

// Keep only the identities of live work. History owns frames, never finish().
function reconcile(entries: Entry[], active: readonly LiveThrow[]) {
  const incoming = new Map(active.map((t) => [t.experienceId, t]));
  const next: Entry[] = [];
  for (const entry of entries) {
    const current = incoming.get(entry.id);
    if (current || entry.history.length) {
      next.push({ ...entry, activeId: current?.id });
      incoming.delete(entry.id);
    } else {
      // Reuse the position of a cancelled row, not its history or its identity.
      const replacement = active.find(
        (t) =>
          !entries.some((e) => e.id === t.experienceId) &&
          incoming.has(t.experienceId)
      );
      if (replacement) {
        next.push({
          id: replacement.experienceId,
          history: [],
          activeId: replacement.id,
        });
        incoming.delete(replacement.experienceId);
      }
    }
  }
  for (const t of incoming.values())
    next.push({ id: t.experienceId, history: [], activeId: t.id });
  return next;
}

export function LiveDiceDrawer({
  active,
  openExperienceIds,
}: LiveDiceDrawerProps) {
  const [open, setOpen] = useState<string>();
  const [entries, setEntries] = useState(() => reconcile([], active));
  const changed =
    active.some((t) => !entries.some((e) => e.activeId === t.id)) ||
    entries.some(
      (e) =>
        e.activeId !== undefined && !active.some((t) => t.id === e.activeId)
    );
  if (changed) {
    const fresh = active.find((t) => !entries.some((e) => e.activeId === t.id));
    if (
      open !== undefined &&
      fresh &&
      !active.some((t) => t.experienceId === open)
    )
      setOpen(fresh.experienceId);
    setEntries(reconcile(entries, active));
  }
  const remember = useCallback(
    (snapshot: Snapshot) =>
      setEntries((prev) =>
        prev.map((entry) =>
          entry.id === snapshot.cue.experienceId
            ? { ...entry, history: [...entry.history, snapshot] }
            : entry
        )
      ),
    []
  );
  const forget = useCallback(
    (id: string) => setEntries((prev) => prev.filter((e) => e.id !== id)),
    []
  );
  if (!entries.length) return null;
  return (
    <div
      role="group"
      aria-label="Table rolls"
      className={styles.stack}
      onKeyDown={(e) => {
        if (open !== undefined && e.key === 'Escape') {
          e.stopPropagation();
          setOpen(undefined);
        }
      }}
    >
      {entries.map((entry) => {
        const live = active.find((t) => t.id === entry.activeId);
        const pending =
          live && !entry.history.some((s) => s.cue.id === live.id)
            ? live
            : undefined;
        return (
          <Experience
            key={entry.id}
            entry={entry}
            live={pending}
            retained={!live && !openExperienceIds.has(entry.id)}
            expanded={open === entry.id}
            toggle={() => setOpen(open === entry.id ? undefined : entry.id)}
            remember={remember}
            forget={forget}
          />
        );
      })}
    </div>
  );
}

interface EntryProps {
  entry: Entry;
  live?: LiveThrow;
  expanded: boolean;
  retained: boolean;
  toggle: () => void;
  remember: (snapshot: Snapshot) => void;
  forget: (id: string) => void;
}

function Experience({
  entry,
  live,
  expanded,
  retained,
  toggle,
  remember,
  forget,
}: EntryProps) {
  const [inspecting, setInspecting] = useState(false);
  const lane = useRef<HTMLElement>(null);
  const { history, id } = entry;
  const root = history[0]?.cue ?? live!;
  const name = root.roller.name || 'Unknown roller';
  const colour = accent(root.roller.id).edge;
  const [replay, setReplay] = useState<{ index: number; start: number }>();
  const playing = live || !expanded ? undefined : replay;
  useEffect(() => {
    if (live || !expanded) {
      setReplay(undefined);
      return;
    }
    if (!replay) return;
    const duration = history[replay.index].playback?.duration ?? 0;
    const timer = window.setTimeout(() => {
      const index = replay.index + 1;
      setReplay(
        index < history.length ? { index, start: performance.now() } : undefined
      );
    }, duration);
    return () => window.clearTimeout(timer);
  }, [live, expanded, replay, history]);
  useEffect(() => {
    if (!retained || expanded || inspecting || playing) return;
    const timer = window.setTimeout(() => forget(id), 15000);
    return () => window.clearTimeout(timer);
  }, [retained, expanded, inspecting, playing, forget, id]);
  const settled = playing ? history.slice(0, playing.index) : history;
  const frame = playing ? history[playing.index] : undefined;
  const replayFrame =
    frame?.playback && playing
      ? { ...frame.playback, start: playing.start }
      : undefined;
  const [prepared, setPrepared] = useState<{
    id: string;
    playback: Playback;
  }>();
  const reporter = useRef<((reason: ThrowExit) => void) | null>(null);
  const current = live
    ? {
        cue: live,
        playback: prepared?.id === live.id ? prepared.playback : undefined,
      }
    : frame
      ? { cue: frame.cue, playback: replayFrame }
      : undefined;
  const focus = current ?? settled.at(-1)!;
  const visible = focus.playback;
  const liveId = live?.id;
  useEffect(() => {
    if (expanded || liveId !== undefined)
      lane.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [expanded, liveId, visible?.start]);
  const replayable = history.some((s) => s.playback);
  return (
    <section
      ref={lane}
      className={styles.lane}
      style={{ borderLeftColor: colour }}
      onMouseEnter={() => setInspecting(true)}
      onMouseLeave={() => setInspecting(false)}
      onFocus={() => setInspecting(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setInspecting(false);
      }}
    >
      {live && (
        <Original
          key={live.id}
          live={live}
          remember={remember}
          reporter={reporter}
          prepared={setPrepared}
        />
      )}
      {expanded && (
        <section className={styles.drawer} aria-label={`${name} dice tray`}>
          <div className={styles.trayTitle}>
            {name} · {labels[focus.cue.kind]}
          </div>
          {visible && (
            <div className={styles.surface}>
              <ErrorBoundary
                key={focus.cue.id}
                fallback={<span>3D unavailable</span>}
                onError={() => reporter.current?.('unavailable')}
              >
                <TossTray sides={20} playback={visible} />
              </ErrorBoundary>
            </div>
          )}
          <div className={styles.tools}>
            <output>
              {visible ? (
                <RollReadout
                  key={focus.cue.id + ':' + visible.start}
                  playback={visible}
                />
              ) : current ? (
                'Rolling…'
              ) : (
                'No recorded animation'
              )}
            </output>
            {!current &&
              focus.cue.rolls.flatMap((roll, i) =>
                roll.modifiers.map((mod, j) => (
                  <span key={`${i}:${j}`} title={mod.source || mod.sourceLabel}>
                    {mod.value >= 0 ? '+' : ''}
                    {mod.value}
                  </span>
                ))
              )}
            {live ? (
              <button
                type="button"
                onClick={() => reporter.current?.('skipped')}
              >
                Skip animation
              </button>
            ) : (
              replayable && (
                <button
                  type="button"
                  disabled={!!playing}
                  onClick={() =>
                    setReplay({ index: 0, start: performance.now() })
                  }
                >
                  <RotateCcw size={15} />
                  Replay
                </button>
              )
            )}
          </div>
        </section>
      )}
      <button
        type="button"
        className={styles.entry}
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Collapse' : 'Watch'} ${name} · ${root.label}`}
        onClick={toggle}
      >
        <span className={styles.heading}>
          <b style={{ color: colour }}>{name}</b>
          <span>{root.label !== labels[root.kind] ? root.label : ''}</span>
          {expanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </span>
        <RollLines settled={settled} current={current} />
      </button>
    </section>
  );
}

const labels = {
  attack: 'Attack',
  damage: 'Damage',
  save: 'Save',
  contribution: 'Contribution',
};
function RollLines({
  settled,
  current,
}: {
  settled: Snapshot[];
  current?: Snapshot;
}) {
  const groups = new Map<string, Snapshot[]>();
  for (const part of current ? [...settled, current] : settled) {
    const key = part.cue.rollId;
    const group = groups.get(key) ?? [];
    group.push(part);
    groups.set(key, group);
  }
  return (
    <>
      {[...groups].map(([id, parts]) => {
        const pending = !!current && current.cue.rollId === id;
        const total = parts.at(pending ? -2 : -1)?.cue.total;
        return (
          <span key={id} className={styles.rollLine} data-active={pending}>
            <span>{labels[parts[0].cue.kind]}</span>
            <span className={styles.pools}>
              {parts.map((part) =>
                part.playback ? (
                  <CompactRoll
                    key={JSON.stringify([part.cue.id, part.playback.start])}
                    playback={part.playback}
                  />
                ) : (
                  <span key={part.cue.id}>
                    {part === current ? 'Rolling…' : 'Result'}
                  </span>
                )
              )}
            </span>
            <strong aria-live="polite">{total ?? '…'}</strong>
          </span>
        );
      })}
    </>
  );
}

// Only this keyed component has reporting rights. Cancelling it tears down
// preparation and the clock; history and replay never receive its callback.
// Remembering unmounts it; reported is defence in depth until that commit.
function Original({
  live,
  remember,
  reporter,
  prepared,
}: {
  live: LiveThrow;
  remember: EntryProps['remember'];
  reporter: React.RefObject<((reason: ThrowExit) => void) | null>;
  prepared: (data: { id: string; playback: Playback }) => void;
}) {
  const [original] = useState(live);
  const { play, playback, busy, error } = useTrayPlayback();
  const reported = useRef(false);
  const finish = useCallback(
    (reason: ThrowExit) => {
      if (reported.current) return;
      reported.current = true;
      const { finish: notify, ...cue } = original;
      remember({ cue, playback: reason === 'settled' ? playback : undefined });
      notify(reason);
    },
    [original, playback, remember]
  );
  useEffect(() => {
    if (playback || error) return;
    const timer = window.setTimeout(() => {
      try {
        void play(liveRollPlan(original));
      } catch {
        finish('unavailable');
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [original, play, finish, playback, error]);
  useEffect(() => {
    if (error) finish('unavailable');
    else if (playback && !busy) finish('settled');
  }, [error, playback, busy, finish]);
  useImperativeHandle(reporter, () => finish, [finish]);
  useEffect(() => {
    if (playback) prepared({ id: original.id, playback });
  }, [original, playback, prepared]);
  return null;
}

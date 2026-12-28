import { DieFace } from '@/components/session/tables/DieFace';
import { useEffect, useState } from 'react';
import type { Entry } from './tavernHand';
import s from './TavernTable.module.css';

export function ShowRing({
  readyAt,
  beat,
  witness,
  onShow,
}: {
  readyAt: number;
  beat: number;
  witness: boolean;
  onShow: () => void;
}) {
  const [remaining] = useState(() => Math.max(0, readyAt - Date.now()));
  const [ready, setReady] = useState(remaining === 0);
  useEffect(() => {
    const timer = window.setTimeout(
      () => setReady(true),
      Math.max(0, readyAt - Date.now())
    );
    return () => window.clearTimeout(timer);
  }, [readyAt]);
  return (
    <button
      className={s.show}
      disabled={!ready}
      onClick={() => {
        if (Date.now() >= readyAt) onShow();
      }}
      aria-label={witness ? 'Advance to Show' : 'Show'}
    >
      <svg aria-hidden="true" viewBox="0 0 64 64">
        <circle
          cx="32"
          cy="32"
          r="29"
          pathLength="1"
          style={{
            animationDuration: `${beat}ms`,
            animationDelay: `${remaining - beat}ms`,
          }}
        />
      </svg>
      {witness ? 'Advance' : 'Show'}
    </button>
  );
}
export function TurnPicker({
  faces,
  current,
  choose,
  close,
}: {
  faces: readonly number[];
  current: number;
  choose: (face: number) => void;
  close: () => void;
}) {
  const options = faces.filter((f) => f !== current);
  return (
    <div
      className={s.radial}
      role="group"
      aria-label="Turn die"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      {options.map((face, i) => {
        const angle = (i * 2 * Math.PI) / options.length;
        return (
          <button
            key={face}
            aria-label={`Turn to ${face}`}
            style={{
              left: `${50 + 35 * Math.sin(angle)}%`,
              top: `${50 - 35 * Math.cos(angle)}%`,
            }}
            onClick={() => choose(face)}
          >
            <DieFace size="small" face={face} sides={6} />
          </button>
        );
      })}
      <button aria-label="Cancel turn" onClick={close}>
        ×
      </button>
    </div>
  );
}
export function CupRow({ entry }: { entry: Entry }) {
  return (
    <span className={s.cupRow}>
      {entry.prior.map((face, i) => (
        <span key={i} aria-label="Held before this cup" className={s.prior}>
          <DieFace face={face} size="small" sides={6} />
        </span>
      ))}
      {entry.prior.length > 0 && <i aria-hidden="true" />}
      {entry.faces.map((face, i) => {
        const picked = entry.selected.includes(i);
        return (
          <span
            key={i}
            aria-label={picked ? 'Kept this cup' : undefined}
            className={picked ? s.chosen : undefined}
          >
            <DieFace face={face} size="small" sides={6} />
          </span>
        );
      })}
    </span>
  );
}

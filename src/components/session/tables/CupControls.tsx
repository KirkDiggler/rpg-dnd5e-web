import { DieFace } from '@/components/session/tables/DieFace';
import { useEffect, useState } from 'react';
import s from './CupControls.module.css';

export function ShowRing({
  readyAt,
  beat,
  witness = false,
  disabled = false,
  onShow,
}: {
  readyAt: number;
  beat: number;
  witness?: boolean;
  disabled?: boolean;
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
      type="button"
      className={s.show}
      disabled={disabled || !ready}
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
  sides,
  faces,
  current,
  inline = false,
  overTray = false,
  disabled = false,
  choose,
  close,
}: {
  sides: number;
  faces: readonly number[];
  current: number;
  inline?: boolean;
  overTray?: boolean;
  disabled?: boolean;
  choose: (face: number) => void;
  close: () => void;
}) {
  // Keep every slot fixed even when the current offer excludes a face.
  const options = Array.from({ length: sides }, (_, i) => i + 1);
  return (
    <div
      className={s.radial}
      data-inline={inline}
      data-tray={overTray && !inline}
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
            type="button"
            key={face}
            aria-label={`Turn to ${face}`}
            disabled={disabled || face === current || !faces.includes(face)}
            style={{
              left: `${50 + 35 * Math.sin(angle)}%`,
              top: `${50 - 35 * Math.cos(angle)}%`,
            }}
            onClick={() => choose(face)}
          >
            <DieFace size="small" face={face} sides={sides} />
          </button>
        );
      })}
      <button
        type="button"
        disabled={disabled}
        aria-label="Cancel turn"
        onClick={close}
      >
        ×
      </button>
    </div>
  );
}

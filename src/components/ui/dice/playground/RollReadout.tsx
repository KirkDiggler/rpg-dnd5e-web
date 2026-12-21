import { Fragment, useEffect, useState } from 'react';
import type { Playback } from './TossTray';
import { fps } from './toss';

// Uses the same clock as the mesh, including when the tray is closed.
export function RollReadout({ playback }: { playback: Playback }) {
  const { start, duration, cues, rolls, kept } = playback;
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!duration) return;
    const times = [
      ...(cues ?? []).map((c) => (c.start * 1000) / fps),
      duration,
    ];
    const timers = times.map((time) =>
      window.setTimeout(
        () => setNow(Math.max(performance.now(), start + time)),
        Math.max(0, start + time - performance.now())
      )
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [start, duration, cues]);
  if (now < start + duration) {
    const cue = cues?.find(
      (c) =>
        now >= start + (c.start * 1000) / fps &&
        now < start + (c.end * 1000) / fps
    );
    return cue ? (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        {cue.icon}
        {cue.label || 'Reroll'} · {cue.before} → …
      </span>
    ) : (
      <>
        <i /> Rolling…
      </>
    );
  }
  return (
    <>
      {rolls.map((die, index) => {
        const history = cues?.filter((c) => c.index === index) ?? [];
        const text = [...history.map((c) => c.before), die.value].join(' → ');
        const reasons = history.map((c) => c.label || 'Reroll').join(' → ');
        return (
          <Fragment key={index}>
            {index > 0 ? ' · ' : ''}d{die.sides}{' '}
            {duration === 0 && reasons && `${reasons}: `}
            {kept?.[index] === false ? (
              <s aria-label={`${text} discarded`}>{text}</s>
            ) : (
              <span title={reasons || undefined}>{text}</span>
            )}
          </Fragment>
        );
      })}
    </>
  );
}

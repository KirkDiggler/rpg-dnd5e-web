import { Fragment, useEffect, useState } from 'react';
import { describeDie } from './presentation';
import { fps } from './toss';
import type { Playback } from './TossTray';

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
        const identity = describeDie(die.presentation);
        const title =
          [identity, reasons].filter(Boolean).join(' · ') || undefined;
        const description = [text, identity].filter(Boolean).join(' · ');
        return (
          <Fragment key={index}>
            {die.subtract ? (index ? ' − ' : '−') : index ? ' · ' : ''}d
            {die.sides} {duration === 0 && reasons && `${reasons}: `}
            {kept?.[index] === false ? (
              <s title={title} aria-label={`${description} discarded`}>
                {' '}
                {text}
              </s>
            ) : (
              <span
                title={title}
                aria-label={identity ? description : undefined}
                style={{ color: die.presentation?.appearance?.ink }}
              >
                {text}
              </span>
            )}
          </Fragment>
        );
      })}
    </>
  );
}

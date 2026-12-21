import { useEffect, useState } from 'react';
import styles from './CompactRoll.module.css';
import { describeDie } from './presentation';
import type { Sides } from './shapes';
import { fps } from './toss';
import type { Playback } from './TossTray';

// An outline and the edges of the facets facing the player.
const glyphs: Record<Sides, [string, string]> = {
  4: ['M18 1 35 32H1Z', 'M18 1V23L1 32M18 23 35 32'],
  6: ['M3 3H33V33H3Z', 'M3 3 7 7H29L33 3M7 7V29L3 33M7 29H29L33 33M29 29V7'],
  8: [
    'M18 1 34 13V23L18 35 2 23V13Z',
    'M2 13 18 5 34 13 18 31ZM2 23 18 31 34 23',
  ],
  10: [
    'M18 1 34 15 30 25 18 35 6 25 2 15Z',
    'M18 1 6 25 18 29 30 25 18 1M18 29V35',
  ],
  12: [
    'M18 1 28 4 35 14 33 25 24 34H12L3 25 1 14 8 4Z',
    'M18 6 30 15 25 28H11L6 15ZM1 14 6 15M18 1V6M35 14 30 15M11 28 12 34M25 28 24 34',
  ],
  20: [
    'M18 1 33 9V27L18 35 3 27V9Z',
    'M3 9 18 6 33 9 30 26H6ZM6 26 18 6 30 26 18 35ZM3 27 6 26M30 26 33 27M18 1V6',
  ],
};
const ms = (frame: number) => (frame * 1000) / fps;

// Sample only at reveal boundaries. CSS handles the motion between them;
// a remount seeks into the current throw rather than starting another one.
export function CompactRoll({
  playback,
  label,
}: {
  playback: Playback;
  label?: string;
}) {
  const { start, duration, cues = [], rolls, kept } = playback;
  const [elapsed, setElapsed] = useState(() =>
    Math.max(0, performance.now() - start)
  );
  useEffect(() => {
    if (!duration) return;
    const times = new Set([
      duration,
      ...(playback.cues?.flatMap((c) => [ms(c.start), ms(c.lift), ms(c.end)]) ??
        []),
    ]);
    const timers = [...times]
      .filter((t) => t > elapsed)
      .map((t) =>
        window.setTimeout(
          () => setElapsed(Math.max(t, performance.now() - start)),
          Math.max(0, start + t - performance.now())
        )
      );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [playback, duration, start, elapsed]);
  const done = !duration || elapsed >= duration;
  const initial = cues.length ? ms(cues[0].start) : duration;
  const active = done
    ? undefined
    : cues.find((c) => ms(c.start) <= elapsed && elapsed < ms(c.end));
  const caption = active ? active.label || 'Reroll' : label;
  return (
    <span className={styles.line}>
      {caption && (
        <span className={styles.caption} title={caption}>
          {caption}
        </span>
      )}
      {rolls.map(({ sides, value, presentation, subtract }, index) => {
        const identity = describeDie(presentation);
        const appearance = presentation?.appearance;
        const history = cues.filter((c) => c.index === index);
        const past = history.filter((c) => done || elapsed >= ms(c.end));
        const face = history[past.length]?.before ?? value;
        const hop =
          active?.index === index && elapsed >= ms(active.lift)
            ? active
            : undefined;
        const moving = !done && (elapsed < initial || !!hop);
        const from = hop ? ms(hop.lift) : 0;
        const until = hop ? ms(hop.end) : initial;
        const discarded = done && kept?.[index] === false;
        const kind = `${subtract ? 'minus ' : ''}d${sides}`;
        const text = moving
          ? `${kind} rolling`
          : `${kind}: ${[...past.map((c) => c.before), face].join(' → ')}${discarded ? ' discarded' : ''}`;
        const [outline, facets] = glyphs[sides];
        return (
          <span
            key={index}
            role="img"
            aria-label={[text, identity].filter(Boolean).join(' · ')}
            title={[identity, text, ...past.map((c) => c.label)]
              .filter(Boolean)
              .join(' · ')}
            className={styles.die}
            data-discarded={discarded}
            data-active={active?.index === index}
          >
            {subtract && <span>−</span>}
            {past.length > 0 && <small>{past[past.length - 1].before}→</small>}
            <span
              className={styles.token}
              data-motion={moving ? (hop ? 'hop' : 'roll') : undefined}
              style={
                moving
                  ? {
                      animationDuration: `${until - from}ms`,
                      animationDelay: `${from - elapsed}ms`,
                    }
                  : undefined
              }
            >
              <svg aria-hidden="true" viewBox="0 0 36 36">
                <path
                  d={outline}
                  style={{ fill: appearance?.body, stroke: appearance?.edge }}
                />
                <path
                  d={facets}
                  style={{ stroke: appearance?.edge }}
                  fill="none"
                  opacity=".38"
                />
              </svg>
              {!moving && (
                <span
                  style={{ color: appearance?.ink }}
                  className={sides === 4 ? styles.vertex : undefined}
                >
                  {face}
                </span>
              )}
            </span>
          </span>
        );
      })}
    </span>
  );
}

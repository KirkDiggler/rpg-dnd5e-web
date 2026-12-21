import { useState } from 'react';
import { RollReadout } from '../../components/ui/dice/playground/RollReadout';
import { TossTray } from '../../components/ui/dice/playground/TossTray';
import type { RollPlan } from '../../components/ui/dice/playground/recorded';
import { kinds, type Sides } from '../../components/ui/dice/playground/shapes';
import { maxDice } from '../../components/ui/dice/playground/toss';
import { useTrayPlayback } from '../../components/ui/dice/playground/useTrayPlayback';
import styles from './DicePlayground.module.css';
import { examples } from './examples';

export default function DicePlayground() {
  const [sides, setSides] = useState<Sides>(20);
  const mixed =
    sides === 20 ? [1, 7, 17, 20] : [1, Math.ceil(sides / 3), sides - 1, sides];
  const [count, setCount] = useState(3);
  const [target, setTarget] = useState('');
  const [open, setOpen] = useState(true);
  const [width, setWidth] = useState(740);
  const { playback, busy, error, play, clear } = useTrayPlayback();
  function roll(plan?: RollPlan) {
    return play(
      plan ?? {
        sides,
        count,
        targets:
          target === 'mixed'
            ? mixed
            : target
              ? Array<number>(count).fill(Number(target))
              : undefined,
      }
    );
  }
  return (
    <section className={styles.lab} aria-label="Dice Playground">
      <header>
        <h2>Dice Playground</h2>
        <label>
          Shape
          <select
            disabled={busy}
            value={sides}
            onChange={(e) => {
              setSides(Number(e.target.value) as Sides);
              setTarget('');
              clear();
            }}
          >
            {kinds.map((n) => (
              <option value={n} key={n}>
                d{n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Dice{' '}
          <select
            value={count}
            disabled={busy}
            onChange={(e) => {
              setCount(Number(e.target.value));
              if (target === 'mixed') setTarget('');
            }}
          >
            {Array.from({ length: maxDice }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}d{sides}
              </option>
            ))}
          </select>
        </label>
        <label>
          Land on
          <select
            value={target}
            disabled={busy}
            onChange={(event) => setTarget(event.target.value)}
          >
            <option value="">Natural</option>
            {count > 1 && (
              <option value="mixed">{mixed.slice(0, count).join(', ')}</option>
            )}
            {Array.from({ length: sides }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tray width{' '}
          <input
            type="range"
            min={300}
            max={980}
            step={20}
            value={width}
            onChange={(e) => setWidth(Number(e.target.value))}
          />
        </label>
        <button disabled={busy} onClick={() => roll()}>
          Simulate passive roll
        </button>
      </header>
      <div className={styles.examples}>
        Recorded rolls{' '}
        {examples.map((example) => (
          <button
            key={example.name}
            disabled={busy}
            onClick={() => roll(example.plan)}
          >
            {example.name}
          </button>
        ))}
      </div>
      <div className={styles.space}>
        <div className={styles.drawer} style={{ width }}>
          {open && (
            <div className={styles.tray} id="toss-tray">
              <TossTray sides={sides} playback={playback} />
            </div>
          )}
          <footer>
            <output aria-live="polite">
              {error ? (
                'Could not settle. Roll again.'
              ) : playback ? (
                <RollReadout key={playback.start} playback={playback} />
              ) : busy ? (
                'Rolling…'
              ) : (
                `d${sides}`
              )}
            </output>
            {open && (
              <button
                className={styles.roll}
                disabled={busy}
                onClick={() => roll()}
              >
                Roll {count === 1 ? '' : count}d{sides}
              </button>
            )}
            <button aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? 'Close tray' : 'Open tray'}
            </button>
          </footer>
        </div>
      </div>
    </section>
  );
}

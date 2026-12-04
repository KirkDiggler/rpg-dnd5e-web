import styles from './TablePanel.module.css';

export interface DieFaceProps {
  face: number;
  sides: number;
  size: 'small' | 'large';
  selected?: boolean;
  onToggle?: () => void;
}

// Pip centres on a 3x3 grid (viewBox 0..30, cells 5/15/25).
const L = 7;
const C = 15;
const R = 23;
const T = 7;
const B = 23;
const PIPS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[C, C]],
  2: [
    [L, T],
    [R, B],
  ],
  3: [
    [L, T],
    [C, C],
    [R, B],
  ],
  4: [
    [L, T],
    [R, T],
    [L, B],
    [R, B],
  ],
  5: [
    [L, T],
    [R, T],
    [C, C],
    [L, B],
    [R, B],
  ],
  6: [
    [L, T],
    [R, T],
    [L, C],
    [R, C],
    [L, B],
    [R, B],
  ],
};

/**
 * One die face as the server sent it. A d6 draws its pips; any other die
 * shows its number. No animation, no random number.
 */
export function DieFace({
  face,
  sides,
  size,
  selected = false,
  onToggle,
}: DieFaceProps) {
  const pips = sides === 6 ? PIPS[face] : undefined;
  const className = [
    styles.die,
    size === 'large' ? styles.dieLarge : styles.dieSmall,
    selected ? styles.dieSelected : '',
  ].join(' ');
  const body = pips ? (
    <svg viewBox="0 0 30 30" aria-hidden="true" focusable="false">
      {pips.map(([cx, cy], i) => (
        <circle key={i} data-pip cx={cx} cy={cy} r={3} fill="currentColor" />
      ))}
    </svg>
  ) : (
    <span className={styles.dieNumber}>{face}</span>
  );
  const label = `Die showing ${face}`;
  if (onToggle) {
    return (
      <button
        type="button"
        className={className}
        aria-label={label}
        aria-pressed={selected}
        onClick={onToggle}
      >
        {body}
      </button>
    );
  }
  return (
    <span className={className} role="img" aria-label={label}>
      {body}
    </span>
  );
}

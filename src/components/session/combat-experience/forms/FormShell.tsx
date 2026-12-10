import styles from './ActForm.module.css';

export type FormSize = 'toast' | 'log';

export interface FormLines {
  /** The family's label above the line (log size only). */
  readonly eyebrow: string;
  /** The describer's line, who and what: `Captain strikes Alice`. */
  readonly headline: string;
  /** The rest of the line, its outcome with no roll: `Longsword: hit`. */
  readonly outcome?: string;
  /** The roll as a formula: `Longsword 20 vs AC 13 — hit`. */
  readonly formula?: string;
  /** The roll's terms and modifiers, each source named once. */
  readonly breakdown?: string;
  /**
   * Whether the breakdown starts open. Only a table step's does (the dice are
   * the point of its working); every other form folds it. Set in `formLines`.
   */
  readonly breakdownOpen?: boolean;
  /** One line per roll when a row carries several: a fight's initiative rolls. */
  readonly rolls?: readonly string[];
}

/**
 * The one renderer every form draws through, at two sizes (#1301). A toast is
 * the describer line alone. A log row is that same line under its eyebrow,
 * then the formula line, then the breakdown folded behind a toggle.
 */
/** The describer's one line: the headline and its outcome. */
function Line({ lines }: { lines: FormLines }) {
  return (
    <>
      <span>{lines.headline}</span>
      {lines.outcome && (
        <>
          {' — '}
          <span>{lines.outcome}</span>
        </>
      )}
    </>
  );
}

/**
 * A roll's breakdown folded behind a toggle: the one place the word and the
 * markup live. The story log folds it; a surface that wants the dice in plain
 * sight (the table panel) opens it.
 */
export function RollBreakdown({
  text,
  open = false,
}: {
  text: string;
  open?: boolean;
}) {
  return (
    <details className={styles.breakdown} open={open}>
      <summary>Breakdown</summary>
      <small data-testid="story-roll-breakdown">{text}</small>
    </details>
  );
}

export function FormShell({
  size,
  lines,
  kind,
}: {
  size: FormSize;
  lines: FormLines;
  /** Which form drew it, for tests and styling: `act:attack`, `clock`. */
  kind: string;
}) {
  if (size === 'toast') {
    return (
      <strong className={styles.toastLine} data-form={kind} data-size="toast">
        <Line lines={lines} />
      </strong>
    );
  }
  return (
    <div className={styles.logForm} data-form={kind} data-size="log">
      {lines.eyebrow && <span>{lines.eyebrow}</span>}
      <strong>
        <Line lines={lines} />
      </strong>
      {lines.formula && (
        <p className={styles.formula} data-testid="act-form-formula">
          {lines.formula}
        </p>
      )}
      {lines.rolls?.map((line, i) => (
        <p
          className={styles.formula}
          data-testid="act-form-roll-line"
          key={`${i}-${line}`}
        >
          {line}
        </p>
      ))}
      {lines.breakdown && (
        <RollBreakdown text={lines.breakdown} open={lines.breakdownOpen} />
      )}
    </div>
  );
}

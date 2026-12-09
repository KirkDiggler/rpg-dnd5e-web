import styles from './TablePanel.module.css';

/**
 * A refused table move shown where a player not yet seated will see it. Once
 * seated the notice lives in the panel itself, so this stays out of its way.
 */
export function TableNotice({
  notice,
  seated,
}: {
  notice: string | null;
  seated: boolean;
}) {
  if (!notice || seated) return null;
  return (
    <span
      className={styles.hint}
      role="alert"
      data-testid="table-notice-unseated"
    >
      {notice}
    </span>
  );
}

/**
 * The table's offers could not be read again after a step, past the retries.
 * The controls are drawn as "no move offered" until a read succeeds, and the
 * button reads again.
 */
export function TableRefreshNotice({
  failed,
  onRetry,
}: {
  failed: boolean;
  onRetry: () => void;
}) {
  if (!failed) return null;
  return (
    <span
      className={styles.hint}
      role="alert"
      data-testid="table-refresh-failed"
    >
      The table could not be refreshed.{' '}
      <button type="button" className="verb-btn" onClick={onRetry}>
        Try again
      </button>
    </span>
  );
}

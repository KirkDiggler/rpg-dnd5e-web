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

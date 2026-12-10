import type { TableRefused } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import styles from './TablePanel.module.css';

/**
 * The tables the server could not read, each with its words as given and no
 * controls: a table that vanished from the list would leave the player
 * wondering where it went. The words are the server's; nothing here branches on
 * them.
 */
export function TablesRefused({
  refused,
}: {
  refused: readonly TableRefused[];
}) {
  if (refused.length === 0) return null;
  return (
    <ul className={styles.hint} data-testid="tables-refused">
      {refused.map((r, i) => (
        <li
          key={`${i}:${r.tableId}`}
          data-testid={`table-refused-${r.tableId}`}
        >
          {r.tableId}: {r.words}
        </li>
      ))}
    </ul>
  );
}

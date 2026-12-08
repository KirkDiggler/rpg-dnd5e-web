/**
 * ONE ROW OF A LIST, SAID (rpg-project#1583, slice S8): the line both the
 * Timeline's landing panel and the Machine tab's per-state lists draw, so a
 * row reads the same wherever it is shown.
 *
 * Everything on it is served: the sentence or conditions, the draw's own
 * `held` and `loaded`. A mark is only ever the engine's; nothing is worked out
 * here. The picked row says "picked" in words, not only in colour.
 */
import type { ListRow } from './answeredRow';

export function ListRowLine({ row }: { row: ListRow }): React.JSX.Element {
  const state =
    row.held === undefined
      ? ''
      : row.held
        ? `held${row.loaded !== undefined ? `, loaded ${row.loaded}` : ''}`
        : 'not held';
  return (
    <li
      className={`es-list-row${row.picked ? ' es-list-row-picked' : ''}${row.holdsPick ? ' es-list-row-holds' : ''}`}
      data-testid="list-row"
      data-picked={row.picked || undefined}
      data-held={row.held === undefined ? undefined : String(row.held)}
    >
      <span className="es-list-row-head">
        {row.place && <strong>{row.place}</strong>}
        {row.picked && (
          <span className="es-list-row-flag" data-testid="list-row-picked">
            picked
          </span>
        )}
        {row.holdsPick && (
          <span className="es-list-row-flag" data-testid="list-row-holds">
            the pick is in this one
          </span>
        )}
        {state && (
          <span className="es-list-row-state" data-testid="list-row-state">
            {state}
          </span>
        )}
      </span>
      {row.bundle ? (
        <span className="es-list-row-text">
          places the bundle <code>{row.bundle}</code>
        </span>
      ) : (
        row.text && <span className="es-list-row-text">{row.text}</span>
      )}
      {row.whole && (
        <details>
          <summary>The engine’s sentence for it, whole</summary>
          <span className="es-list-row-text">{row.whole}</span>
        </details>
      )}
      {row.rows && row.rows.length > 0 && (
        <ol className="es-list-rows">
          {row.rows.map((inner) => (
            <ListRowLine key={inner.place} row={inner} />
          ))}
        </ol>
      )}
    </li>
  );
}

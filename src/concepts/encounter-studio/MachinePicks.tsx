/**
 * WHAT EACH STATE PICKS FROM (rpg-project#1583, slice S8): under a machine's
 * drawing, for each state, one line per step that picks a list, and behind it
 * the list's rows in the engine's words.
 *
 * Every piece is served: the moment's `label` from the machine words, "(the
 * table)" only when the words say that moment has a `sender`, and the list
 * name from the step's `{table, <list>, picks}` connection. The rows are the
 * read-back's own `routine.row` sentences, unchanged. Where a piece is not
 * served the line shows the engine's id for it; nothing is guessed.
 */
import { plainRow } from './answeredRow';
import { ListRowLine } from './ListRows';
import type { MachineView } from './machineView';
import { momentWordsOf, type MachineWords } from './machineWords';

export function MachinePicks({
  view,
  words,
  current,
}: {
  /** The state the creature is in at the step being looked at (the drawing's
   * own `live` state): that state's lists are marked and open. */
  current?: string;
  view: MachineView;
  words: MachineWords | null;
}): React.JSX.Element | null {
  const states = view.states
    .map((state) => ({
      state: state.id,
      lines: view.steps
        .filter((step) => step.from === state.id && step.picks.length > 0)
        .flatMap((step) =>
          step.picks.map((list) => ({
            beat: step.beat,
            list,
            ...momentWordsOf(words, step.beat),
          }))
        ),
    }))
    .filter((s) => s.lines.length > 0);
  if (states.length === 0) return null;
  return (
    <div data-testid="machine-picks">
      {states.map(({ state, lines }) => (
        <div
          key={state}
          data-picks-state={state}
          data-current={state === current ? 'true' : undefined}
          className={state === current ? 'es-picks-current' : undefined}
        >
          {/* Placeholder wording. */}
          <p className="es-help">
            <strong>
              In <code>{state}</code>
            </strong>
            {state === current && (
              <span className="es-list-row-flag" data-testid="picks-now">
                now
              </span>
            )}
          </p>
          <ul className="es-help">
            {lines.map(({ beat, list, label, sender }) => (
              <li key={`${beat}>${list}`} data-pick-line={`${beat}>${list}`}>
                <span data-testid="machine-pick-says">
                  {label}
                  {sender ? ` (the ${sender})` : ''}: picks from{' '}
                  <code>{list}</code>
                </span>
                <details
                  data-testid="machine-pick-rows"
                  open={state === current || undefined}
                >
                  <summary>
                    Rows of <code>{list}</code>
                  </summary>
                  <ol className="es-list-rows">
                    {view.tableRows
                      .filter((row) => row.key === list)
                      .map((row) => (
                        <ListRowLine
                          key={row.path || row.sentence}
                          row={plainRow(
                            row.index === null ? '' : `row ${row.index + 1}`,
                            row.sentence
                          )}
                        />
                      ))}
                  </ol>
                </details>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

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
import type { MachineView } from './machineView';
import { beatWordOf, type MachineWords } from './machineWords';

/** The moment a step wakes on, in the engine's words: its label, and the
 * sender when the words say it is a sender's moment. */
export function momentWords(
  words: MachineWords | null,
  beat: string
): { label: string; sender: string } {
  const found = words ? beatWordOf(words, beat) : null;
  return {
    label: found?.word.label || beat,
    sender: found?.word.sender ?? '',
  };
}

export function MachinePicks({
  view,
  words,
}: {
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
            ...momentWords(words, step.beat),
          }))
        ),
    }))
    .filter((s) => s.lines.length > 0);
  if (states.length === 0) return null;
  return (
    <div data-testid="machine-picks">
      {states.map(({ state, lines }) => (
        <div key={state} data-picks-state={state}>
          {/* Placeholder wording. */}
          <p className="es-help">
            <strong>In `{state}`</strong>
          </p>
          <ul className="es-help">
            {lines.map(({ beat, list, label, sender }) => (
              <li key={`${beat}>${list}`} data-pick-line={`${beat}>${list}`}>
                <span data-testid="machine-pick-says">
                  {label}
                  {sender ? ` (the ${sender})` : ''}: picks from `{list}`
                </span>
                <details data-testid="machine-pick-rows">
                  <summary>Rows of `{list}`</summary>
                  <ul>
                    {view.tableRows
                      .filter((row) => row.key === list)
                      .map((row) => (
                        <li key={row.path || row.index}>{row.sentence}</li>
                      ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

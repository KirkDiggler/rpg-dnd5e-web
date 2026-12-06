/**
 * The play-list sections' source and headings (rpg-project#1458, ruling 20):
 * the part of a machine view they draw, and each list's heading. Pure; the
 * sections themselves are `MachinePlayLists`.
 */
import type { MachineTableRow, MachineView } from './machineView';

/** What of a machine the play-list sections draw. */
export interface PlayListsSource {
  /** The rows a game table asks it from (`table`) and of any list a state
   * names, in the engine's order. */
  tableRows: MachineTableRow[];
  /** How many states the routine has. */
  stateCount: number;
  /** The list each state plays from, for the states that name one. */
  stateLists: { state: string; list: string }[];
}

/** The part of a machine view the play-list sections draw: the routine's own
 * `table` list, and every list a state names; every other list (a gate
 * guard's) is drawn as before, by the drawing's own "acts from the … list". */
export function playListsSourceOf(view: MachineView): PlayListsSource {
  return {
    tableRows: view.tableRows.filter(
      (r) =>
        r.key === 'table' || view.states.some((st) => st.playList === r.key)
    ),
    stateCount: view.states.length,
    stateLists: view.states.flatMap((st) =>
      st.playList ? [{ state: st.id, list: st.playList }] : []
    ),
  };
}

/** The lists a routine answers a game's ask from, each with its rows in the
 * engine's order and its heading: the routine's own `table` list (as before),
 * then every list a state names, headed by the state(s) that play from it. */
export function playListsOf(
  machine: Pick<PlayListsSource, 'tableRows' | 'stateLists'>
): {
  key: string;
  heading: string;
  rows: MachineTableRow[];
}[] {
  const keys = [...new Set(machine.tableRows.map((r) => r.key))];
  return keys.map((key) => {
    const states = machine.stateLists
      .filter((s) => s.list === key)
      .map((s) => `\`${s.state}\``);
    return {
      key,
      heading:
        key === 'table'
          ? 'His play list: how he plays at a game table'
          : states.length > 0
            ? `His play list \`${key}\`: how he plays at a game table while he is ${states.join(' or ')}`
            : `His play list \`${key}\``,
      rows: machine.tableRows.filter((r) => r.key === key),
    };
  });
}

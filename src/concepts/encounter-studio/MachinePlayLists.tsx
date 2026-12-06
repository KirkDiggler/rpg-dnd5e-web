/**
 * THE PLAY LISTS OF A MACHINE (rpg-project#1458, ruling 20): the lists a
 * routine answers a game table's ask from, each headed by the state(s) that
 * play from it, each row in the engine's words, and what the ways those rows
 * name do. One component for the run view's Machine tab and the Behaviours
 * page, so the two say it the same way.
 */
import type { ReadBack } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';
import { Fragment } from 'react';
import { wayStatementOf } from './gameWays';
import { playListsOf, type PlayListsSource } from './playLists';

export function MachinePlayLists({
  machine,
  ways,
  readBack,
  game = null,
}: {
  machine: PlayListsSource;
  /** The ways the rows name, in row order, without repeats. */
  ways: readonly string[];
  readBack: ReadBack | null;
  /** The game the creature sits at, when known. */
  game?: string | null;
}): React.JSX.Element | null {
  if (machine.tableRows.length === 0) return null;
  return (
    <div data-testid="machine-table-rows">
      {machine.stateCount === 1 && (
        <p className="es-help" data-testid="machine-one-state">
          {/* Placeholder wording. */}
          One state: this routine never changes what it is doing. Its choices
          are in its lists below.
        </p>
      )}
      {playListsOf(machine).map((list) => (
        <Fragment key={list.key}>
          {/* Placeholder headings. */}
          <p className="es-help">
            <strong>{list.heading}</strong>
          </p>
          <ul className="es-help" data-play-list={list.key}>
            {list.rows.map((r) => (
              <li key={r.path || r.index}>{r.sentence}</li>
            ))}
          </ul>
        </Fragment>
      ))}
      {ways.length > 0 && (
        <div data-testid="machine-ways">
          <p className="es-help">
            <strong>What these ways do</strong>
          </p>
          <ul className="es-help">
            {ways.map((way) => (
              <li key={way}>
                {wayStatementOf(readBack, way, game) ??
                  `\`${way}\`: the read-back does not yet say what this way does.`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

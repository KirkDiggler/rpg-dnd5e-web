/**
 * THE ENGINE'S READ-BACK OF THE TABLE GAMES WALK SITE'S TWO GAMBLERS (rpg-project#1458),
 * recorded from rpg-api `dev` (encounter v0.322.0) on 2026-12-06: `PutDungeon{validate_only}` on the
 * deployment's `content/table-games-walk.yaml` (its key changed so the studio
 * does not refuse it as a reference): the Creatures section's `creature.routine`
 * statements (each creature's binding order, `behaviors[N]`), the Routines
 * section's groups for `gambler-one` and `gambler-two`, and the Table games
 * section's `game.way` statements. The statements are the engine's, unedited,
 * EXCEPT the connections rpg-toolkit#2825 adds (branch `feat/builtin-ways-said`,
 * 278d00df, `readback/game_ways.go`, `routinewords.go` and
 * `game_ways_builtin_test.go`), which the live API (v0.322.0) does not write yet
 * and which are added here in that shape: `{game-way, <name>, plays}` on each
 * `routine.row` that plays a way; `{game-way, <name>, is}` on an authored `game.way`;
 * and the three built-in `game.way` statements (path `games.<id>`,
 * `{game-way, <name>, is-built-in}`, sentence "…built into the table rules: …")
 * with the sentences that branch's tests pin for this game (Lady's Favor).
 */
import { fromJson, type JsonValue } from '@bufbuild/protobuf';
import {
  ReadBackSchema,
  type ReadBack,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';

export const guardTablesReadBackJson = {
  key: 'table-games-walk',
  name: 'Table games walk',
  sections: [
    {
      title: 'Creatures',
      groups: [
        {
          title: 'Off-duty gambler (off-duty-gambler-1)',
          about: {
            kind: 'creature',
            id: 'off-duty-gambler-1',
          },
          statements: [
            {
              kind: 'creature.routine',
              about: {
                kind: 'creature',
                id: 'off-duty-gambler-1',
              },
              sentence:
                'Off-duty gambler (off-duty-gambler-1) runs the routine `gambler-one` (as `gambler-one`).',
              path: 'room.room.monsterBindings.off-duty-gambler-1.behaviors[0]',
              connects: [
                {
                  kind: 'routine',
                  id: 'gambler-one',
                  role: 'uses',
                },
              ],
            },
          ],
        },
        {
          title: 'Off-duty gambler (off-duty-gambler-2)',
          about: {
            kind: 'creature',
            id: 'off-duty-gambler-2',
          },
          statements: [
            {
              kind: 'creature.routine',
              about: {
                kind: 'creature',
                id: 'off-duty-gambler-2',
              },
              sentence:
                'Off-duty gambler (off-duty-gambler-2) runs the routine `gambler-two` (as `gambler-two`).',
              path: 'room.room.monsterBindings.off-duty-gambler-2.behaviors[0]',
              connects: [
                {
                  kind: 'routine',
                  id: 'gambler-two',
                  role: 'uses',
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'Routines',
      groups: [
        {
          title: 'gambler-one',
          about: {
            kind: 'routine',
            id: 'gambler-one',
          },
          statements: [
            {
              kind: 'routine',
              about: {
                kind: 'routine',
                id: 'gambler-one',
              },
              sentence:
                'The routine `gambler-one` is run by Off-duty gambler (off-duty-gambler-1); it starts in the state `ready`; its recipe is `site:behaviors:gambler-one`. When it acts from a set of rows, one row whose conditions are true is picked by weight.',
              path: 'behaviorDefinitions.gambler-one',
              connects: [
                {
                  kind: 'creature',
                  id: 'off-duty-gambler-1',
                  role: 'runs',
                },
                {
                  kind: 'state',
                  id: 'ready',
                  role: 'starts',
                },
              ],
            },
            {
              kind: 'routine.state',
              about: {
                kind: 'routine',
                id: 'gambler-one',
              },
              sentence:
                'In the state `ready`, Off-duty gambler (off-duty-gambler-1) listens for 1 beat.',
              path: 'behaviorDefinitions.gambler-one.recipe.states.ready',
              connects: [
                {
                  kind: 'state',
                  id: 'ready',
                  role: 'is',
                },
              ],
            },
            {
              kind: 'routine.wake',
              about: {
                kind: 'routine',
                id: 'gambler-one',
              },
              sentence:
                "In the state `ready`, on Off-duty gambler (off-duty-gambler-1)'s own time (each round Off-duty gambler (off-duty-gambler-1) is due, out of a fight), Off-duty gambler (off-duty-gambler-1) acts from its own `time` rows.",
              path: 'behaviorDefinitions.gambler-one.recipe.states.ready.transitions[0]',
              connects: [
                {
                  kind: 'state',
                  id: 'ready',
                  role: 'from',
                },
                {
                  kind: 'beat',
                  id: 'time',
                  role: 'on',
                },
                {
                  kind: 'table',
                  id: 'time',
                  role: 'picks',
                },
                {
                  kind: 'act',
                  id: 'pick:time',
                  role: 'does',
                },
              ],
            },
            {
              kind: 'routine.row',
              about: {
                kind: 'routine',
                id: 'gambler-one',
              },
              sentence:
                '`table` row 1 of `gambler-one`: if Off-duty gambler (off-duty-gambler-1) holds the status `drunk`, Off-duty gambler (off-duty-gambler-1) plays the way \u201creckless\u201d when a table asks how it plays (weight 3).',
              path: 'behaviorDefinitions.gambler-one.table.table[0]',
              connects: [
                {
                  kind: 'table',
                  id: 'table',
                  role: 'row-of',
                },
                {
                  kind: 'game-way',
                  id: 'reckless',
                  role: 'plays',
                },
              ],
            },
            {
              kind: 'routine.row',
              about: {
                kind: 'routine',
                id: 'gambler-one',
              },
              sentence:
                '`table` row 2 of `gambler-one`: if Off-duty gambler (off-duty-gambler-1) holds the status `drunk`, Off-duty gambler (off-duty-gambler-1) plays the way \u201conly-threes\u201d when a table asks how it plays (weight 2).',
              path: 'behaviorDefinitions.gambler-one.table.table[1]',
              connects: [
                {
                  kind: 'table',
                  id: 'table',
                  role: 'row-of',
                },
                {
                  kind: 'game-way',
                  id: 'only-threes',
                  role: 'plays',
                },
              ],
            },
            {
              kind: 'routine.row',
              about: {
                kind: 'routine',
                id: 'gambler-one',
              },
              sentence:
                '`table` row 3 of `gambler-one`: if Off-duty gambler (off-duty-gambler-1) holds the status `drunk`, Off-duty gambler (off-duty-gambler-1) plays the way \u201cbest-two\u201d when a table asks how it plays.',
              path: 'behaviorDefinitions.gambler-one.table.table[2]',
              connects: [
                {
                  kind: 'table',
                  id: 'table',
                  role: 'row-of',
                },
                {
                  kind: 'game-way',
                  id: 'best-two',
                  role: 'plays',
                },
              ],
            },
            {
              kind: 'routine.row',
              about: {
                kind: 'routine',
                id: 'gambler-one',
              },
              sentence:
                '`table` row 4 of `gambler-one`: if NOT (Off-duty gambler (off-duty-gambler-1) holds the status `drunk`), Off-duty gambler (off-duty-gambler-1) plays the way \u201ccareful\u201d when a table asks how it plays.',
              path: 'behaviorDefinitions.gambler-one.table.table[3]',
              connects: [
                {
                  kind: 'table',
                  id: 'table',
                  role: 'row-of',
                },
                {
                  kind: 'game-way',
                  id: 'careful',
                  role: 'plays',
                },
              ],
            },
            {
              kind: 'routine.row',
              about: {
                kind: 'routine',
                id: 'gambler-one',
              },
              sentence:
                '`time` row 1 of `gambler-one`: Off-duty gambler (off-duty-gambler-1) holds where it stands.',
              path: 'behaviorDefinitions.gambler-one.table.time[0]',
              connects: [
                {
                  kind: 'table',
                  id: 'time',
                  role: 'row-of',
                },
              ],
            },
          ],
        },
        {
          title: 'gambler-two',
          about: {
            kind: 'routine',
            id: 'gambler-two',
          },
          statements: [
            {
              kind: 'routine',
              about: {
                kind: 'routine',
                id: 'gambler-two',
              },
              sentence:
                'The routine `gambler-two` is run by Off-duty gambler (off-duty-gambler-2); it starts in the state `ready`; its recipe is `site:behaviors:gambler-two`. When it acts from a set of rows, one row whose conditions are true is picked by weight.',
              path: 'behaviorDefinitions.gambler-two',
              connects: [
                {
                  kind: 'creature',
                  id: 'off-duty-gambler-2',
                  role: 'runs',
                },
                {
                  kind: 'state',
                  id: 'ready',
                  role: 'starts',
                },
              ],
            },
            {
              kind: 'routine.state',
              about: {
                kind: 'routine',
                id: 'gambler-two',
              },
              sentence:
                'In the state `ready`, Off-duty gambler (off-duty-gambler-2) listens for 1 beat.',
              path: 'behaviorDefinitions.gambler-two.recipe.states.ready',
              connects: [
                {
                  kind: 'state',
                  id: 'ready',
                  role: 'is',
                },
              ],
            },
            {
              kind: 'routine.wake',
              about: {
                kind: 'routine',
                id: 'gambler-two',
              },
              sentence:
                "In the state `ready`, on Off-duty gambler (off-duty-gambler-2)'s own time (each round Off-duty gambler (off-duty-gambler-2) is due, out of a fight), Off-duty gambler (off-duty-gambler-2) acts from its own `time` rows.",
              path: 'behaviorDefinitions.gambler-two.recipe.states.ready.transitions[0]',
              connects: [
                {
                  kind: 'state',
                  id: 'ready',
                  role: 'from',
                },
                {
                  kind: 'beat',
                  id: 'time',
                  role: 'on',
                },
                {
                  kind: 'table',
                  id: 'time',
                  role: 'picks',
                },
                {
                  kind: 'act',
                  id: 'pick:time',
                  role: 'does',
                },
              ],
            },
            {
              kind: 'routine.row',
              about: {
                kind: 'routine',
                id: 'gambler-two',
              },
              sentence:
                "`table` row 1 of `gambler-two`: if the asker's `pot` is at least 40, Off-duty gambler (off-duty-gambler-2) plays the way \u201cwatcher\u201d when a table asks how it plays.",
              path: 'behaviorDefinitions.gambler-two.table.table[0]',
              connects: [
                {
                  kind: 'table',
                  id: 'table',
                  role: 'row-of',
                },
                {
                  kind: 'game-way',
                  id: 'watcher',
                  role: 'plays',
                },
              ],
            },
            {
              kind: 'routine.row',
              about: {
                kind: 'routine',
                id: 'gambler-two',
              },
              sentence:
                '`table` row 2 of `gambler-two`: Off-duty gambler (off-duty-gambler-2) plays the way \u201cbest-two\u201d when a table asks how it plays.',
              path: 'behaviorDefinitions.gambler-two.table.table[1]',
              connects: [
                {
                  kind: 'table',
                  id: 'table',
                  role: 'row-of',
                },
                {
                  kind: 'game-way',
                  id: 'best-two',
                  role: 'plays',
                },
              ],
            },
            {
              kind: 'routine.row',
              about: {
                kind: 'routine',
                id: 'gambler-two',
              },
              sentence:
                '`time` row 1 of `gambler-two`: Off-duty gambler (off-duty-gambler-2) holds where it stands.',
              path: 'behaviorDefinitions.gambler-two.table.time[0]',
              connects: [
                {
                  kind: 'table',
                  id: 'time',
                  role: 'row-of',
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'Table games',
      groups: [
        {
          title: "Lady's Favor (ladys-favor)",
          about: {
            kind: 'game',
            id: 'ladys-favor',
          },
          statements: [
            {
              kind: 'game.way',
              about: {
                kind: 'game',
                id: 'ladys-favor',
              },
              sentence:
                "Lady's Favor has a way of playing named `best-two`, built into the table rules: it keeps every die showing 3 or 1, the two best faces in this game, or its one best die if none does. It is how a guard plays when no `play:` row says otherwise",
              path: 'games.ladys-favor',
              connects: [
                {
                  kind: 'game-way',
                  id: 'best-two',
                  role: 'is-built-in',
                },
              ],
            },
            {
              kind: 'game.way',
              about: {
                kind: 'game',
                id: 'ladys-favor',
              },
              sentence:
                "Lady's Favor has a way of playing named `careful`, built into the table rules: it keeps every die showing 3, 1 or 2, the three best faces in this game, or its one best die if none does",
              path: 'games.ladys-favor',
              connects: [
                {
                  kind: 'game-way',
                  id: 'careful',
                  role: 'is-built-in',
                },
              ],
            },
            {
              kind: 'game.way',
              about: {
                kind: 'game',
                id: 'ladys-favor',
              },
              sentence:
                "Lady's Favor has a way of playing named `reckless`, built into the table rules: it keeps only its best die and rolls the rest again",
              path: 'games.ladys-favor',
              connects: [
                {
                  kind: 'game-way',
                  id: 'reckless',
                  role: 'is-built-in',
                },
              ],
            },
            {
              kind: 'game.way',
              about: {
                kind: 'game',
                id: 'ladys-favor',
              },
              sentence:
                "Lady's Favor has a way of playing named `only-threes`: it keeps every die showing 3, and tops up with the best die only when the game requires more kept",
              path: 'games.ladys-favor.ways.only-threes',
              connects: [
                {
                  kind: 'game-way',
                  id: 'only-threes',
                  role: 'is',
                },
              ],
            },
            {
              kind: 'game.way',
              about: {
                kind: 'game',
                id: 'ladys-favor',
              },
              sentence:
                "Lady's Favor has a way of playing named `watcher`: it keeps the way `best-two` does, and it watches every hand",
              path: 'games.ladys-favor.ways.watcher',
              connects: [
                {
                  kind: 'game-way',
                  id: 'watcher',
                  role: 'is',
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

export function guardTablesReadBack(): ReadBack {
  return fromJson(
    ReadBackSchema,
    guardTablesReadBackJson as unknown as JsonValue
  );
}

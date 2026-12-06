/**
 * THE LIVE READ-BACK OF THE STATES VERSION OF THE TABLE GAMES WALK SITE
 * (rpg-project#1458, ruling 20), recorded on 2026-12-06 from rpg-api `dev`
 * (rpg-toolkit encounter v0.324.0, rpg-api da3245e8): `PutDungeon{validate_only}`
 * on the deployment's `content/table-games-walk.yaml` (the states site: gambler-1
 * is two states, `sober` playing from `steady` and `drunk` from `wild`, moved by
 * the topic `had-a-drink`; its key changed so the studio does not refuse it as a
 * reference). The Creatures, Conversations, Routines and Table games sections'
 * statements, unedited: kind, subject, sentence, path and connections.
 */
import { fromJson, type JsonValue } from '@bufbuild/protobuf';
import {
  ReadBackSchema,
  type ReadBack,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';

export const guardStatesReadBackJson = {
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
              kind: 'creature',
              about: {
                kind: 'creature',
                id: 'off-duty-gambler-1',
              },
              sentence:
                'Off-duty gambler (off-duty-gambler-1) is a dnd5e:monsters:guard of the faction `off-duty`, standing at q -1, r 0 in Mess hall (mess).',
              path: 'room.room.monsterDeclarations[0]',
              connects: [
                {
                  kind: 'faction',
                  id: 'off-duty',
                  role: 'member-of',
                },
              ],
            },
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
            {
              kind: 'shared-lines.use',
              about: {
                kind: 'creature',
                id: 'off-duty-gambler-1',
              },
              sentence:
                "Off-duty gambler (off-duty-gambler-1) carries the conversation `the-rounds`: it offers that conversation's lines `pour`, each said once under the conversation.",
              path: 'room.room.monsterBindings.off-duty-gambler-1.options[0]',
              connects: [
                {
                  kind: 'shared-lines',
                  id: 'the-rounds',
                  role: 'speaks-lines-of',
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
              kind: 'creature',
              about: {
                kind: 'creature',
                id: 'off-duty-gambler-2',
              },
              sentence:
                'Off-duty gambler (off-duty-gambler-2) is a dnd5e:monsters:guard of the faction `off-duty`, standing at q 1, r 0 in Mess hall (mess).',
              path: 'room.room.monsterDeclarations[1]',
              connects: [
                {
                  kind: 'faction',
                  id: 'off-duty',
                  role: 'member-of',
                },
              ],
            },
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
      title: 'Conversations',
      groups: [
        {
          title: 'The lines of `the-rounds`',
          about: {
            kind: 'shared-lines',
            id: 'the-rounds',
          },
          statements: [
            {
              kind: 'shared-lines',
              about: {
                kind: 'shared-lines',
                id: 'the-rounds',
              },
              sentence:
                'The conversation `the-rounds` is lines written once: `pour`. It is carried by 1 carrier, Off-duty gambler (off-duty-gambler-1); each offers these lines as if they were written on it, beside any lines of its own.',
              path: 'conversations.the-rounds',
              connects: [
                {
                  kind: 'creature',
                  id: 'off-duty-gambler-1',
                  role: 'carries',
                },
              ],
            },
            {
              kind: 'line',
              about: {
                kind: 'shared-lines',
                id: 'the-rounds',
              },
              sentence:
                "The speaker can say the line \u201cHave one on the house.\u201d (`pour`) to the carrier. It is said at `speak` (the default): its words reach everyone in the speaker's room (the wall partition the speaker stands in), and anyone in the next room within 30 feet of the speaker by the way through an open doorway (a closed door stops them), and whoever it is said to, wherever they stand. Whoever sees the speaker is told who said it; whoever the words reach and does not see the speaker hears the words \u2014 and which line it was, the roll, whether it worked and what it taught \u2014 from someone unnamed; whoever only sees it said learns neither the words, which line it was, whether it worked, nor what it taught; whoever the words do not reach may still notice a voice by passive Perception, never a whisper; the one it is said to is named only to those who see them. It is a plain line: it rolls nothing, cannot be missed, and costs nothing on either clock.",
              path: 'conversations.the-rounds.lines[0]',
              connects: [
                {
                  kind: 'shared-lines',
                  id: 'the-rounds',
                  role: 'said-to',
                },
                {
                  kind: 'option',
                  id: 'pour',
                  role: 'of',
                },
              ],
            },
            {
              kind: 'line.row',
              about: {
                kind: 'shared-lines',
                id: 'the-rounds',
              },
              sentence:
                "When the line \u201cHave one on the house.\u201d (`pour`) is said, the carrier answers \u201cCheers.\u201d, at `speak`: its words reach everyone in the carrier's room (the wall partition the carrier stands in), and anyone in the next room within 30 feet of the carrier by the way through an open doorway (a closed door stops them), and whoever it is said to, wherever they stand and whoever sees the carrier answer and caught none of the line is told only that the carrier answered and what the carrier is seen doing, and, if they see the speaker, sees the line said without its words.",
              path: 'conversations.the-rounds.lines[0].success[0]',
              connects: [],
            },
            {
              kind: 'line.grant',
              about: {
                kind: 'shared-lines',
                id: 'the-rounds',
              },
              sentence:
                'When the line \u201cHave one on the house.\u201d (`pour`) is said, the carrier \u2014 the creature the line is said to \u2014 is given the topic `had-a-drink`, and notes it about the speaker alone, if the carrier sees the speaker (not whoever stands beside the speaker). Nobody else notes it.',
              path: 'conversations.the-rounds.lines[0].success[0].give',
              connects: [
                {
                  kind: 'topic',
                  id: 'had-a-drink',
                  role: 'grants',
                },
                {
                  kind: 'who',
                  id: 'speaker',
                  role: 'about',
                },
                {
                  kind: 'who',
                  id: 'spoken_to',
                  role: 'takes',
                },
                {
                  kind: 'creature',
                  id: 'off-duty-gambler-1',
                  role: 'may-note',
                },
                {
                  kind: 'option',
                  id: 'pour',
                  role: 'on',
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
          title: 'Routine `gambler-one`',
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
                'The routine `gambler-one` is run by Off-duty gambler (off-duty-gambler-1); it starts in the state `sober`; its recipe is `site:behaviors:gambler-one`. When it acts from a set of rows, one row whose conditions are true is picked by weight.',
              path: 'behaviorDefinitions.gambler-one',
              connects: [
                {
                  kind: 'creature',
                  id: 'off-duty-gambler-1',
                  role: 'runs',
                },
                {
                  kind: 'state',
                  id: 'sober',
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
                'In the state `sober`, Off-duty gambler (off-duty-gambler-1) listens for 2 beats. When a game asks how Off-duty gambler (off-duty-gambler-1) plays, it rolls the list `steady`.',
              path: 'behaviorDefinitions.gambler-one.recipe.states.sober',
              connects: [
                {
                  kind: 'state',
                  id: 'sober',
                  role: 'is',
                },
                {
                  kind: 'table',
                  id: 'steady',
                  role: 'answers-from',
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
                "In the state `sober`, on Off-duty gambler (off-duty-gambler-1)'s own time (each round Off-duty gambler (off-duty-gambler-1) is due, out of a fight), Off-duty gambler (off-duty-gambler-1) acts from its own `time` rows.",
              path: 'behaviorDefinitions.gambler-one.recipe.states.sober.transitions[0]',
              connects: [
                {
                  kind: 'state',
                  id: 'sober',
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
              kind: 'routine.wake',
              about: {
                kind: 'routine',
                id: 'gambler-one',
              },
              sentence:
                'In the state `sober`, when Off-duty gambler (off-duty-gambler-1) is told `had-a-drink` about someone, once for each telling, however many the note is about, even a note already held; the one named is the speaker when the note is about them, otherwise the first it is about, Off-duty gambler (off-duty-gambler-1) moves to the state `drunk` (\u201che has had a drink\u201d); the change and its reason reach every member of the run, wherever they are, whether or not they saw or heard what caused it.',
              path: 'behaviorDefinitions.gambler-one.recipe.states.sober.transitions[1]',
              connects: [
                {
                  kind: 'state',
                  id: 'sober',
                  role: 'from',
                },
                {
                  kind: 'state',
                  id: 'drunk',
                  role: 'to',
                },
                {
                  kind: 'beat',
                  id: 'topic:had-a-drink',
                  role: 'on',
                },
                {
                  kind: 'act',
                  id: 'to:drunk',
                  role: 'does',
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
                'In the state `drunk`, Off-duty gambler (off-duty-gambler-1) listens for 1 beat. When a game asks how Off-duty gambler (off-duty-gambler-1) plays, it rolls the list `wild`.',
              path: 'behaviorDefinitions.gambler-one.recipe.states.drunk',
              connects: [
                {
                  kind: 'state',
                  id: 'drunk',
                  role: 'is',
                },
                {
                  kind: 'table',
                  id: 'wild',
                  role: 'answers-from',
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
                "In the state `drunk`, on Off-duty gambler (off-duty-gambler-1)'s own time (each round Off-duty gambler (off-duty-gambler-1) is due, out of a fight), Off-duty gambler (off-duty-gambler-1) acts from its own `time` rows.",
              path: 'behaviorDefinitions.gambler-one.recipe.states.drunk.transitions[0]',
              connects: [
                {
                  kind: 'state',
                  id: 'drunk',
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
                '`steady` row 1 of `gambler-one`: Off-duty gambler (off-duty-gambler-1) plays the way \u201ccareful\u201d when a table asks how it plays.',
              path: 'behaviorDefinitions.gambler-one.table.steady[0]',
              connects: [
                {
                  kind: 'game-way',
                  id: 'careful',
                  role: 'plays',
                },
                {
                  kind: 'table',
                  id: 'steady',
                  role: 'row-of',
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
            {
              kind: 'routine.row',
              about: {
                kind: 'routine',
                id: 'gambler-one',
              },
              sentence:
                '`wild` row 1 of `gambler-one`: Off-duty gambler (off-duty-gambler-1) plays the way \u201creckless\u201d when a table asks how it plays (weight 3).',
              path: 'behaviorDefinitions.gambler-one.table.wild[0]',
              connects: [
                {
                  kind: 'game-way',
                  id: 'reckless',
                  role: 'plays',
                },
                {
                  kind: 'table',
                  id: 'wild',
                  role: 'row-of',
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
                '`wild` row 2 of `gambler-one`: Off-duty gambler (off-duty-gambler-1) plays the way \u201conly-threes\u201d when a table asks how it plays (weight 2).',
              path: 'behaviorDefinitions.gambler-one.table.wild[1]',
              connects: [
                {
                  kind: 'game-way',
                  id: 'only-threes',
                  role: 'plays',
                },
                {
                  kind: 'table',
                  id: 'wild',
                  role: 'row-of',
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
                '`wild` row 3 of `gambler-one`: Off-duty gambler (off-duty-gambler-1) plays the way \u201cbest-two\u201d when a table asks how it plays.',
              path: 'behaviorDefinitions.gambler-one.table.wild[2]',
              connects: [
                {
                  kind: 'game-way',
                  id: 'best-two',
                  role: 'plays',
                },
                {
                  kind: 'table',
                  id: 'wild',
                  role: 'row-of',
                },
              ],
            },
          ],
        },
        {
          title: 'Routine `gambler-two`',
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
                  kind: 'game-way',
                  id: 'watcher',
                  role: 'plays',
                },
                {
                  kind: 'table',
                  id: 'table',
                  role: 'row-of',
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
                  kind: 'game-way',
                  id: 'best-two',
                  role: 'plays',
                },
                {
                  kind: 'table',
                  id: 'table',
                  role: 'row-of',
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

export function guardStatesReadBack(): ReadBack {
  return fromJson(
    ReadBackSchema,
    guardStatesReadBackJson as unknown as JsonValue
  );
}

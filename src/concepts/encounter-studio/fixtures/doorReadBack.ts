/**
 * THE LIVE READ-BACK OF THE ONE-DOOR VERSION OF THE TABLE GAMES WALK SITE
 * (rpg-project#1583), recorded on 2026-12-08 from the play stack (rpg-api#1366,
 * encounter v0.331.1): `PutDungeon{validate_only}` on the deployment's
 * `content/table-games-walk.yaml` (its key changed so the studio does not refuse
 * it as a reference). Unedited.
 */
import { fromJson, type JsonValue } from '@bufbuild/protobuf';
import {
  ReadBackSchema,
  type ReadBack,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';

export const doorReadBackJson = {
  key: 'my-walk-copy',
  name: 'Table games walk',
  sections: [
    {
      title: 'The place',
      groups: [
        {
          title: 'Table games walk (my-walk-copy)',
          about: { kind: 'site', id: 'my-walk-copy' },
          statements: [
            {
              kind: 'place',
              about: { kind: 'site', id: 'my-walk-copy' },
              sentence:
                'The site `my-walk-copy` is \u201cTable games walk\u201d, a version 5 site document; its void is transparent, its lighting bright and its standing rule centre-covered.',
              path: 'key',
            },
            {
              kind: 'place.regions',
              about: { kind: 'site', id: 'my-walk-copy' },
              sentence:
                'The floor is 1 region with cells: Mess hall (mess). Summarised: their cells, lighting and ground are not said one by one.',
              path: 'room.room.regions',
            },
            {
              kind: 'place.geometry',
              about: { kind: 'site', id: 'my-walk-copy' },
              sentence:
                'Summarised: the coordinate frame, 0 wall lines with 0 doors in their openings, 0 scene items, 0 prop footprints and 0 arrangements. Their positions and shapes are not said one by one.',
              path: 'room.room.walls',
            },
            {
              kind: 'place.start',
              about: { kind: 'site', id: 'my-walk-copy' },
              sentence: 'The party starts at q 0, r 0, in Mess hall (mess).',
              path: 'room.room.partyStart',
            },
            {
              kind: 'place.sharing',
              about: { kind: 'site', id: 'my-walk-copy' },
              sentence:
                "The party's sharing is not set, so it is shared view, the default.",
              path: '(engine rule)',
            },
            {
              kind: 'place.status',
              about: { kind: 'status', id: 'drunk' },
              sentence:
                "The status `drunk`, named \u201cDrunk\u201d, is a status effect a line's row can give. What it changes and what ends it are written in its own words under `statuses.drunk`, and the rules judge them when it is given.",
              path: 'statuses.drunk',
            },
            {
              kind: 'place.template',
              about: { kind: 'template', id: 'guard' },
              sentence:
                'The stat block `guard` (Off-duty gambler) is built on dnd5e:monsters:human; hit dice 2d8; armour dnd5e:armor:chain-shirt; abilities con 12, str 13, wis 11; skills perception; arms dnd5e:weapons:spear.',
              path: 'templates.guard',
            },
            {
              kind: 'place.bundle',
              about: { kind: 'bundle', id: 'steady-gambler' },
              sentence:
                "The bundle `steady-gambler` is a group of rows used as one row of a routine's table; each use is said in full where it is used.",
              path: 'bundles.steady-gambler',
            },
            {
              kind: 'place.bundle',
              about: { kind: 'bundle', id: 'wild-gambler' },
              sentence:
                "The bundle `wild-gambler` is a group of rows used as one row of a routine's table; each use is said in full where it is used.",
              path: 'bundles.wild-gambler',
            },
          ],
        },
        {
          title: 'Where the places join',
          about: { kind: 'site', id: 'my-walk-copy' },
          statements: [
            {
              kind: 'place.region.unjoined',
              about: { kind: 'region', id: 'mess' },
              sentence:
                'Mess hall (mess) joins no other region: no door, open floor or passage leads from Mess hall to another region.',
              path: 'room.room.regions[0]',
            },
          ],
        },
      ],
    },
    {
      title: 'Sides',
      groups: [
        {
          title: 'Faction `off-duty`',
          about: { kind: 'faction', id: 'off-duty' },
          statements: [
            {
              kind: 'side.faction',
              about: { kind: 'faction', id: 'off-duty' },
              sentence:
                'The faction `off-duty` is Off-duty gambler (off-duty-gambler-1) and Off-duty gambler (off-duty-gambler-2).',
              path: 'factions[0]',
            },
          ],
        },
        {
          title: 'How the sides stand',
          about: { kind: 'site', id: 'my-walk-copy' },
          statements: [
            {
              kind: 'side.disposition',
              about: { kind: 'disposition', id: 'off-duty-party' },
              sentence: 'The factions `off-duty` and `party` start neutral.',
              path: 'dispositions[0]',
            },
          ],
        },
      ],
    },
    {
      title: 'Creatures',
      groups: [
        {
          title: 'Off-duty gambler (off-duty-gambler-1)',
          about: { kind: 'creature', id: 'off-duty-gambler-1' },
          statements: [
            {
              kind: 'creature',
              about: { kind: 'creature', id: 'off-duty-gambler-1' },
              sentence:
                'Off-duty gambler (off-duty-gambler-1) is a dnd5e:monsters:guard of the faction `off-duty`, standing at q -1, r 0 in Mess hall (mess).',
              path: 'room.room.monsterDeclarations[0]',
              connects: [
                { kind: 'faction', id: 'off-duty', role: 'member-of' },
              ],
            },
            {
              kind: 'creature.routine',
              about: { kind: 'creature', id: 'off-duty-gambler-1' },
              sentence:
                'Off-duty gambler (off-duty-gambler-1) runs the routine `gambler-one` (as `gambler-one`).',
              path: 'room.room.monsterBindings.off-duty-gambler-1.behaviors[0]',
              connects: [{ kind: 'routine', id: 'gambler-one', role: 'uses' }],
            },
            {
              kind: 'shared-lines.use',
              about: { kind: 'creature', id: 'off-duty-gambler-1' },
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
          about: { kind: 'creature', id: 'off-duty-gambler-2' },
          statements: [
            {
              kind: 'creature',
              about: { kind: 'creature', id: 'off-duty-gambler-2' },
              sentence:
                'Off-duty gambler (off-duty-gambler-2) is a dnd5e:monsters:guard of the faction `off-duty`, standing at q 1, r 0 in Mess hall (mess).',
              path: 'room.room.monsterDeclarations[1]',
              connects: [
                { kind: 'faction', id: 'off-duty', role: 'member-of' },
              ],
            },
            {
              kind: 'creature.routine',
              about: { kind: 'creature', id: 'off-duty-gambler-2' },
              sentence:
                'Off-duty gambler (off-duty-gambler-2) runs the routine `gambler-two` (as `gambler-two`).',
              path: 'room.room.monsterBindings.off-duty-gambler-2.behaviors[0]',
              connects: [{ kind: 'routine', id: 'gambler-two', role: 'uses' }],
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
          about: { kind: 'shared-lines', id: 'the-rounds' },
          statements: [
            {
              kind: 'shared-lines',
              about: { kind: 'shared-lines', id: 'the-rounds' },
              sentence:
                'The conversation `the-rounds` is lines written once: `pour`. It is carried by 1 carrier, Off-duty gambler (off-duty-gambler-1); each offers these lines as if they were written on it, beside any lines of its own.',
              path: 'conversations.the-rounds',
              connects: [
                { kind: 'creature', id: 'off-duty-gambler-1', role: 'carries' },
              ],
            },
            {
              kind: 'line',
              about: { kind: 'shared-lines', id: 'the-rounds' },
              sentence:
                "The speaker can say the line \u201cHave one on the house.\u201d (`pour`) to the carrier. It is said at `speak` (the default): its words reach everyone in the speaker's room (the wall partition the speaker stands in), and anyone in the next room within 30 feet of the speaker by the way through an open doorway (a closed door stops them), and whoever it is said to, wherever they stand. Whoever sees the speaker is told who said it; whoever the words reach and does not see the speaker hears the words \u2014 and which line it was, the roll, whether it worked and what it taught \u2014 from someone unnamed; whoever only sees it said learns neither the words, which line it was, whether it worked, nor what it taught; whoever the words do not reach may still notice a voice by passive Perception, never a whisper; the one it is said to is named only to those who see them. It is a plain line: it rolls nothing, cannot be missed, and costs nothing on either clock.",
              path: 'conversations.the-rounds.lines[0]',
              connects: [
                { kind: 'shared-lines', id: 'the-rounds', role: 'said-to' },
                { kind: 'option', id: 'pour', role: 'of' },
              ],
            },
            {
              kind: 'line.row',
              about: { kind: 'shared-lines', id: 'the-rounds' },
              sentence:
                "When the line \u201cHave one on the house.\u201d (`pour`) is said, the carrier answers \u201cCheers.\u201d, at `speak`: its words reach everyone in the carrier's room (the wall partition the carrier stands in), and anyone in the next room within 30 feet of the carrier by the way through an open doorway (a closed door stops them), and whoever it is said to, wherever they stand and whoever sees the carrier answer and caught none of the line is told only that the carrier answered and what the carrier is seen doing, and, if they see the speaker, sees the line said without its words.",
              path: 'conversations.the-rounds.lines[0].success[0]',
            },
            {
              kind: 'line.grant',
              about: { kind: 'shared-lines', id: 'the-rounds' },
              sentence:
                'When the line \u201cHave one on the house.\u201d (`pour`) is said, the carrier \u2014 the creature the line is said to \u2014 is given the topic `had-a-drink`, and notes it about the speaker alone, if the carrier sees the speaker (not whoever stands beside the speaker). Nobody else notes it.',
              path: 'conversations.the-rounds.lines[0].success[0].give',
              connects: [
                { kind: 'topic', id: 'had-a-drink', role: 'grants' },
                {
                  kind: 'who',
                  id: 'speaker',
                  role: 'about',
                  at: 'had-a-drink',
                },
                {
                  kind: 'who',
                  id: 'spoken_to',
                  role: 'takes',
                  is: 'judgement',
                  at: 'had-a-drink',
                },
                {
                  kind: 'creature',
                  id: 'off-duty-gambler-1',
                  role: 'may-note',
                  is: 'judgement',
                  at: 'had-a-drink',
                },
                { kind: 'option', id: 'pour', role: 'on', is: 'said' },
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
          about: { kind: 'routine', id: 'gambler-one' },
          statements: [
            {
              kind: 'routine',
              about: { kind: 'routine', id: 'gambler-one' },
              sentence:
                'The routine `gambler-one` is run by Off-duty gambler (off-duty-gambler-1); it starts in the state `sober`; its recipe is `site:behaviors:gambler-one`. When it acts from a set of rows, one row whose conditions are true is picked by weight.',
              path: 'behaviorDefinitions.gambler-one',
              connects: [
                { kind: 'creature', id: 'off-duty-gambler-1', role: 'runs' },
                { kind: 'state', id: 'sober', role: 'starts' },
              ],
            },
            {
              kind: 'routine.state',
              about: { kind: 'routine', id: 'gambler-one' },
              sentence:
                'In the state `sober`, Off-duty gambler (off-duty-gambler-1) listens for 3 beats.',
              path: 'behaviorDefinitions.gambler-one.recipe.states.sober',
              connects: [{ kind: 'state', id: 'sober', role: 'is' }],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-one' },
              sentence:
                "In the state `sober`, on Off-duty gambler (off-duty-gambler-1)'s own time (each round Off-duty gambler (off-duty-gambler-1) is due, out of a fight), Off-duty gambler (off-duty-gambler-1) acts from its own `time` rows.",
              path: 'behaviorDefinitions.gambler-one.recipe.states.sober.transitions[0]',
              connects: [
                { kind: 'state', id: 'sober', role: 'from' },
                { kind: 'beat', id: 'time', role: 'on' },
                { kind: 'table', id: 'time', role: 'picks' },
                { kind: 'act', id: 'pick:time', role: 'does', at: 'do[0]' },
              ],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-one' },
              sentence:
                'In the state `sober`, on the beat `rolled`, Off-duty gambler (off-duty-gambler-1) acts from its own `sober-hand` rows.',
              path: 'behaviorDefinitions.gambler-one.recipe.states.sober.transitions[1]',
              connects: [
                { kind: 'state', id: 'sober', role: 'from' },
                { kind: 'beat', id: 'rolled', role: 'on' },
                { kind: 'table', id: 'sober-hand', role: 'picks' },
                {
                  kind: 'act',
                  id: 'pick:sober-hand',
                  role: 'does',
                  at: 'do[0]',
                },
              ],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-one' },
              sentence:
                'In the state `sober`, when Off-duty gambler (off-duty-gambler-1) is told `had-a-drink` about someone, once for each telling, however many the note is about, even a note already held; the one named is the speaker when the note is about them, otherwise the first it is about, Off-duty gambler (off-duty-gambler-1) moves to the state `drunk` (\u201che has had a drink\u201d); the change and its reason reach every member of the run, wherever they are, whether or not they saw or heard what caused it.',
              path: 'behaviorDefinitions.gambler-one.recipe.states.sober.transitions[2]',
              connects: [
                { kind: 'state', id: 'sober', role: 'from' },
                { kind: 'state', id: 'drunk', role: 'to' },
                { kind: 'beat', id: 'topic:had-a-drink', role: 'on' },
                { kind: 'act', id: 'to:drunk', role: 'does', at: 'to' },
              ],
            },
            {
              kind: 'routine.state',
              about: { kind: 'routine', id: 'gambler-one' },
              sentence:
                'In the state `drunk`, Off-duty gambler (off-duty-gambler-1) listens for 2 beats.',
              path: 'behaviorDefinitions.gambler-one.recipe.states.drunk',
              connects: [{ kind: 'state', id: 'drunk', role: 'is' }],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-one' },
              sentence:
                "In the state `drunk`, on Off-duty gambler (off-duty-gambler-1)'s own time (each round Off-duty gambler (off-duty-gambler-1) is due, out of a fight), Off-duty gambler (off-duty-gambler-1) acts from its own `time` rows.",
              path: 'behaviorDefinitions.gambler-one.recipe.states.drunk.transitions[0]',
              connects: [
                { kind: 'state', id: 'drunk', role: 'from' },
                { kind: 'beat', id: 'time', role: 'on' },
                { kind: 'table', id: 'time', role: 'picks' },
                { kind: 'act', id: 'pick:time', role: 'does', at: 'do[0]' },
              ],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-one' },
              sentence:
                'In the state `drunk`, on the beat `rolled`, Off-duty gambler (off-duty-gambler-1) acts from its own `drunk-hand` rows.',
              path: 'behaviorDefinitions.gambler-one.recipe.states.drunk.transitions[1]',
              connects: [
                { kind: 'state', id: 'drunk', role: 'from' },
                { kind: 'beat', id: 'rolled', role: 'on' },
                { kind: 'table', id: 'drunk-hand', role: 'picks' },
                {
                  kind: 'act',
                  id: 'pick:drunk-hand',
                  role: 'does',
                  at: 'do[0]',
                },
              ],
            },
            {
              kind: 'routine.row',
              about: { kind: 'routine', id: 'gambler-one' },
              sentence:
                "`drunk-hand` row 1 of `gambler-one`: Off-duty gambler (off-duty-gambler-1) does one of the bundle `wild-gambler`'s rows, by weight: [if the asker's `showing.3` is at least 2, Off-duty gambler (off-duty-gambler-1) keeps every die showing 3 and rolls the rest again; if the asker's `showing.3` is at most 0 and the asker's `turns_left` is at least 1, Off-duty gambler (off-duty-gambler-1) turns the worst die under the cup to the best face; if the asker's `showing.3` is at least 1 and at most 1, Off-duty gambler (off-duty-gambler-1) keeps the best die showing and rolls the rest again; if the asker's `showing.3` is at most 0 and the asker's `turns_left` is at most 0, Off-duty gambler (off-duty-gambler-1) keeps the best die showing and rolls the rest again].",
              path: 'behaviorDefinitions.gambler-one.table.drunk-hand[0]',
              connects: [
                { kind: 'bundle', id: 'wild-gambler', role: 'uses' },
                { kind: 'table', id: 'drunk-hand', role: 'row-of' },
              ],
            },
            {
              kind: 'routine.row',
              about: { kind: 'routine', id: 'gambler-one' },
              sentence:
                "`sober-hand` row 1 of `gambler-one`: Off-duty gambler (off-duty-gambler-1) does one of the bundle `steady-gambler`'s rows, by weight: [Off-duty gambler (off-duty-gambler-1) keeps every die at the best 3 scores a die can score, or the best die when none is].",
              path: 'behaviorDefinitions.gambler-one.table.sober-hand[0]',
              connects: [
                { kind: 'bundle', id: 'steady-gambler', role: 'uses' },
                { kind: 'table', id: 'sober-hand', role: 'row-of' },
              ],
            },
            {
              kind: 'routine.row',
              about: { kind: 'routine', id: 'gambler-one' },
              sentence:
                '`time` row 1 of `gambler-one`: Off-duty gambler (off-duty-gambler-1) holds where it stands.',
              path: 'behaviorDefinitions.gambler-one.table.time[0]',
              connects: [{ kind: 'table', id: 'time', role: 'row-of' }],
            },
          ],
        },
        {
          title: 'Routine `gambler-two`',
          about: { kind: 'routine', id: 'gambler-two' },
          statements: [
            {
              kind: 'routine',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                'The routine `gambler-two` is run by Off-duty gambler (off-duty-gambler-2); it starts in the state `ready`; its recipe is `site:behaviors:gambler-two`. When it acts from a set of rows, one row whose conditions are true is picked by weight.',
              path: 'behaviorDefinitions.gambler-two',
              connects: [
                { kind: 'creature', id: 'off-duty-gambler-2', role: 'runs' },
                { kind: 'state', id: 'ready', role: 'starts' },
              ],
            },
            {
              kind: 'routine.state',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                'In the state `ready`, Off-duty gambler (off-duty-gambler-2) listens for 4 beats.',
              path: 'behaviorDefinitions.gambler-two.recipe.states.ready',
              connects: [{ kind: 'state', id: 'ready', role: 'is' }],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                "In the state `ready`, on Off-duty gambler (off-duty-gambler-2)'s own time (each round Off-duty gambler (off-duty-gambler-2) is due, out of a fight), Off-duty gambler (off-duty-gambler-2) acts from its own `time` rows.",
              path: 'behaviorDefinitions.gambler-two.recipe.states.ready.transitions[0]',
              connects: [
                { kind: 'state', id: 'ready', role: 'from' },
                { kind: 'beat', id: 'time', role: 'on' },
                { kind: 'table', id: 'time', role: 'picks' },
                { kind: 'act', id: 'pick:time', role: 'does', at: 'do[0]' },
              ],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                'In the state `ready`, on the beat `dealt`, Off-duty gambler (off-duty-gambler-2) acts from its own `deal-hand` rows.',
              path: 'behaviorDefinitions.gambler-two.recipe.states.ready.transitions[1]',
              connects: [
                { kind: 'state', id: 'ready', role: 'from' },
                { kind: 'beat', id: 'dealt', role: 'on' },
                { kind: 'table', id: 'deal-hand', role: 'picks' },
                {
                  kind: 'act',
                  id: 'pick:deal-hand',
                  role: 'does',
                  at: 'do[0]',
                },
              ],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                'In the state `ready`, on the beat `rolled`, Off-duty gambler (off-duty-gambler-2) acts from its own `keep-hand` rows.',
              path: 'behaviorDefinitions.gambler-two.recipe.states.ready.transitions[2]',
              connects: [
                { kind: 'state', id: 'ready', role: 'from' },
                { kind: 'beat', id: 'rolled', role: 'on' },
                { kind: 'table', id: 'keep-hand', role: 'picks' },
                {
                  kind: 'act',
                  id: 'pick:keep-hand',
                  role: 'does',
                  at: 'do[0]',
                },
              ],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                'In the state `ready`, on the beat `caught`, Off-duty gambler (off-duty-gambler-2) moves to the state `wary` (\u201che caught a cheat\u201d); the change and its reason reach every member of the run, wherever they are, whether or not they saw or heard what caused it.',
              path: 'behaviorDefinitions.gambler-two.recipe.states.ready.transitions[3]',
              connects: [
                { kind: 'state', id: 'ready', role: 'from' },
                { kind: 'state', id: 'wary', role: 'to' },
                { kind: 'beat', id: 'caught', role: 'on' },
                { kind: 'act', id: 'to:wary', role: 'does', at: 'to' },
              ],
            },
            {
              kind: 'routine.state',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                'In the state `wary`, Off-duty gambler (off-duty-gambler-2) listens for 3 beats.',
              path: 'behaviorDefinitions.gambler-two.recipe.states.wary',
              connects: [{ kind: 'state', id: 'wary', role: 'is' }],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                "In the state `wary`, on Off-duty gambler (off-duty-gambler-2)'s own time (each round Off-duty gambler (off-duty-gambler-2) is due, out of a fight), Off-duty gambler (off-duty-gambler-2) acts from its own `time` rows.",
              path: 'behaviorDefinitions.gambler-two.recipe.states.wary.transitions[0]',
              connects: [
                { kind: 'state', id: 'wary', role: 'from' },
                { kind: 'beat', id: 'time', role: 'on' },
                { kind: 'table', id: 'time', role: 'picks' },
                { kind: 'act', id: 'pick:time', role: 'does', at: 'do[0]' },
              ],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                'In the state `wary`, on the beat `dealt`, Off-duty gambler (off-duty-gambler-2) acts from its own `watch-hand` rows.',
              path: 'behaviorDefinitions.gambler-two.recipe.states.wary.transitions[1]',
              connects: [
                { kind: 'state', id: 'wary', role: 'from' },
                { kind: 'beat', id: 'dealt', role: 'on' },
                { kind: 'table', id: 'watch-hand', role: 'picks' },
                {
                  kind: 'act',
                  id: 'pick:watch-hand',
                  role: 'does',
                  at: 'do[0]',
                },
              ],
            },
            {
              kind: 'routine.wake',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                'In the state `wary`, on the beat `rolled`, Off-duty gambler (off-duty-gambler-2) acts from its own `keep-hand` rows.',
              path: 'behaviorDefinitions.gambler-two.recipe.states.wary.transitions[2]',
              connects: [
                { kind: 'state', id: 'wary', role: 'from' },
                { kind: 'beat', id: 'rolled', role: 'on' },
                { kind: 'table', id: 'keep-hand', role: 'picks' },
                {
                  kind: 'act',
                  id: 'pick:keep-hand',
                  role: 'does',
                  at: 'do[0]',
                },
              ],
            },
            {
              kind: 'routine.outcome',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                'Entering `wary`, it notes `cheat` about the one who turned a die.',
              path: 'behaviorDefinitions.gambler-two.outcomes.wary[0]',
              connects: [
                { kind: 'topic', id: 'cheat', role: 'grants' },
                {
                  kind: 'who',
                  id: 'the_one_named',
                  role: 'about',
                  at: 'cheat',
                },
                {
                  kind: 'who',
                  id: 'itself',
                  role: 'takes',
                  is: 'judgement',
                  at: 'cheat',
                },
                {
                  kind: 'creature',
                  id: 'off-duty-gambler-2',
                  role: 'may-note',
                  is: 'judgement',
                  at: 'cheat',
                },
                { kind: 'state', id: 'wary', role: 'enters' },
              ],
            },
            {
              kind: 'routine.row',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                "`deal-hand` row 1 of `gambler-two`: if the asker's `pot` is at least 40, Off-duty gambler (off-duty-gambler-2) watches the hand.",
              path: 'behaviorDefinitions.gambler-two.table.deal-hand[0]',
              connects: [{ kind: 'table', id: 'deal-hand', role: 'row-of' }],
            },
            {
              kind: 'routine.row',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                '`keep-hand` row 1 of `gambler-two`: Off-duty gambler (off-duty-gambler-2) keeps every die at the best 2 scores a die can score, or the best die when none is.',
              path: 'behaviorDefinitions.gambler-two.table.keep-hand[0]',
              connects: [{ kind: 'table', id: 'keep-hand', role: 'row-of' }],
            },
            {
              kind: 'routine.row',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                '`time` row 1 of `gambler-two`: Off-duty gambler (off-duty-gambler-2) holds where it stands.',
              path: 'behaviorDefinitions.gambler-two.table.time[0]',
              connects: [{ kind: 'table', id: 'time', role: 'row-of' }],
            },
            {
              kind: 'routine.row',
              about: { kind: 'routine', id: 'gambler-two' },
              sentence:
                '`watch-hand` row 1 of `gambler-two`: Off-duty gambler (off-duty-gambler-2) watches the hand.',
              path: 'behaviorDefinitions.gambler-two.table.watch-hand[0]',
              connects: [{ kind: 'table', id: 'watch-hand', role: 'row-of' }],
            },
          ],
        },
      ],
    },
    {
      title: 'Topics',
      groups: [
        {
          title: 'Topic `cheat`',
          about: { kind: 'topic', id: 'cheat' },
          statements: [
            {
              kind: 'topic',
              about: { kind: 'topic', id: 'cheat' },
              sentence:
                'The file does not say what the topic `cheat` means: topics carry no declared meaning yet. It is granted in 1 place and asked for or woken on in 0 places.',
              path: 'behaviorDefinitions.gambler-two.outcomes.wary[0]',
            },
            {
              kind: 'topic.grant',
              about: { kind: 'topic', id: 'cheat' },
              sentence:
                'Entering `wary`, it notes `cheat` about the one who turned a die.',
              path: 'behaviorDefinitions.gambler-two.outcomes.wary[0]',
              connects: [
                { kind: 'topic', id: 'cheat', role: 'grants' },
                {
                  kind: 'who',
                  id: 'the_one_named',
                  role: 'about',
                  at: 'cheat',
                },
                {
                  kind: 'who',
                  id: 'itself',
                  role: 'takes',
                  is: 'judgement',
                  at: 'cheat',
                },
                {
                  kind: 'creature',
                  id: 'off-duty-gambler-2',
                  role: 'may-note',
                  is: 'judgement',
                  at: 'cheat',
                },
                { kind: 'state', id: 'wary', role: 'enters' },
              ],
            },
          ],
        },
        {
          title: 'Topic `had-a-drink`',
          about: { kind: 'topic', id: 'had-a-drink' },
          statements: [
            {
              kind: 'topic',
              about: { kind: 'topic', id: 'had-a-drink' },
              sentence:
                'The file does not say what the topic `had-a-drink` means: topics carry no declared meaning yet. It is granted in 1 place and asked for or woken on in 0 places.',
              path: 'conversations.the-rounds.lines[0].success[0].give',
            },
            {
              kind: 'topic.grant',
              about: { kind: 'topic', id: 'had-a-drink' },
              sentence:
                'When the line \u201cHave one on the house.\u201d (`pour`) is said, the carrier \u2014 the creature the line is said to \u2014 is given the topic `had-a-drink`, and notes it about the speaker alone, if the carrier sees the speaker (not whoever stands beside the speaker). Nobody else notes it.',
              path: 'conversations.the-rounds.lines[0].success[0].give',
              connects: [
                { kind: 'topic', id: 'had-a-drink', role: 'grants' },
                {
                  kind: 'who',
                  id: 'speaker',
                  role: 'about',
                  at: 'had-a-drink',
                },
                {
                  kind: 'who',
                  id: 'spoken_to',
                  role: 'takes',
                  is: 'judgement',
                  at: 'had-a-drink',
                },
                {
                  kind: 'creature',
                  id: 'off-duty-gambler-1',
                  role: 'may-note',
                  is: 'judgement',
                  at: 'had-a-drink',
                },
                { kind: 'option', id: 'pour', role: 'on', is: 'said' },
              ],
            },
          ],
        },
      ],
    },
    { title: 'Facts' },
    { title: 'Records' },
    { title: 'Secrets' },
  ],
  notYetSaid: [
    {
      path: 'games',
      kind: 'root.games',
      why: 'the read-back cannot say this yet',
    },
    {
      path: 'gameTables',
      kind: 'root.gameTables',
      why: 'the read-back cannot say this yet',
    },
  ],
  folded: [
    {
      title: 'The place',
      items: [
        {
          text: 'Table games walk (my-walk-copy)',
          items: [
            {
              text: 'The site `my-walk-copy` is \u201cTable games walk\u201d, a version 5 site document; its void is transparent, its lighting bright and its standing rule centre-covered.',
              paths: ['key'],
            },
            {
              text: 'The floor is 1 region with cells: Mess hall (mess). Summarised: their cells, lighting and ground are not said one by one.',
              paths: ['room.room.regions'],
            },
            {
              text: 'Summarised: the coordinate frame, 0 wall lines with 0 doors in their openings, 0 scene items, 0 prop footprints and 0 arrangements. Their positions and shapes are not said one by one.',
              paths: ['room.room.walls'],
            },
            {
              text: 'The party starts at q 0, r 0, in Mess hall (mess).',
              paths: ['room.room.partyStart'],
            },
            {
              text: "The party's sharing is not set, so it is shared view, the default.",
              paths: ['(engine rule)'],
            },
            {
              text: "The status `drunk`, named \u201cDrunk\u201d, is a status effect a line's row can give. What it changes and what ends it are written in its own words under `statuses.drunk`, and the rules judge them when it is given.",
              paths: ['statuses.drunk'],
            },
            {
              text: 'The stat block `guard` (Off-duty gambler) is built on dnd5e:monsters:human; hit dice 2d8; armour dnd5e:armor:chain-shirt; abilities con 12, str 13, wis 11; skills perception; arms dnd5e:weapons:spear.',
              paths: ['templates.guard'],
            },
            {
              text: "Bundles, each a group of rows used as one row of a routine's table and said in full where used: `steady-gambler` `wild-gambler`",
              paths: ['bundles.steady-gambler', 'bundles.wild-gambler'],
            },
          ],
        },
        {
          text: 'Where the places join',
          items: [
            {
              text: 'Mess hall (mess) joins no other region: no door, open floor or passage leads from Mess hall to another region.',
              paths: ['room.room.regions[0]'],
            },
          ],
        },
      ],
    },
    {
      title: 'Sides',
      items: [
        {
          text: 'Faction `off-duty`',
          items: [
            {
              text: 'The faction `off-duty` is Off-duty gambler (off-duty-gambler-1) and Off-duty gambler (off-duty-gambler-2).',
              paths: ['factions[0]'],
            },
          ],
        },
        {
          text: 'How the sides stand',
          items: [
            {
              text: 'The factions `off-duty` and `party` start neutral.',
              paths: ['dispositions[0]'],
            },
          ],
        },
      ],
    },
    {
      title: 'Creatures',
      items: [
        {
          text: 'Off-duty gambler (off-duty-gambler-1): a dnd5e:monsters:guard of `off-duty` at q -1, r 0 in Mess hall',
          paths: ['room.room.monsterDeclarations[0]'],
          base: 'room.room.monsterBindings.off-duty-gambler-1',
          items: [
            {
              text: 'Runs the routine `gambler-one` (as `gambler-one`).',
              paths: [
                'room.room.monsterBindings.off-duty-gambler-1.behaviors[0]',
              ],
            },
            {
              text: 'Carries the conversation `the-rounds`: its lines `pour` (said under that conversation).',
              paths: [
                'room.room.monsterBindings.off-duty-gambler-1.options[0]',
              ],
            },
          ],
        },
        {
          text: 'Off-duty gambler (off-duty-gambler-2): a dnd5e:monsters:guard of `off-duty` at q 1, r 0 in Mess hall',
          paths: ['room.room.monsterDeclarations[1]'],
          base: 'room.room.monsterBindings.off-duty-gambler-2',
          items: [
            {
              text: 'Runs the routine `gambler-two` (as `gambler-two`).',
              paths: [
                'room.room.monsterBindings.off-duty-gambler-2.behaviors[0]',
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'Conversations',
      items: [
        {
          text: 'The lines of `the-rounds` \u2014 Lines written once: `pour`. Carried by 1 carrier (Off-duty gambler (off-duty-gambler-1)).',
          paths: ['conversations.the-rounds'],
          items: [
            {
              text: "At `speak`, the carrier's words reach everyone in the carrier's room (the wall partition the carrier stands in), and anyone in the next room within 30 feet of the carrier by the way through an open doorway (a closed door stops them), and whoever it is said to, wherever they stand.",
              paths: ['conversations.the-rounds.lines[0].success[0]'],
            },
            {
              text: '\u201cHave one on the house.\u201d (`pour`), said to the carrier; plain: rolls nothing, cannot be missed, free',
              paths: ['conversations.the-rounds.lines[0]'],
              base: 'conversations.the-rounds.lines[0]',
              items: [
                {
                  text: 'When said: the carrier answers \u201cCheers.\u201d, at `speak`; the carrier notes `had-a-drink` about the speaker alone, if the carrier sees the speaker; nobody else notes it',
                  paths: [
                    'conversations.the-rounds.lines[0].success[0]',
                    'conversations.the-rounds.lines[0].success[0].give',
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'Routines',
      items: [
        {
          text: 'Routine `gambler-one` \u2014 run by Off-duty gambler (off-duty-gambler-1); starts in `sober`; recipe `site:behaviors:gambler-one`.',
          paths: ['behaviorDefinitions.gambler-one'],
          base: 'behaviorDefinitions.gambler-one',
          items: [
            {
              text: 'States (it is the runner):',
              base: 'behaviorDefinitions.gambler-one.recipe.states.',
              items: [
                {
                  text: 'In `sober` or `drunk`, on its time (out of a fight) \u2192 acts from its `time` rows.',
                  paths: [
                    'behaviorDefinitions.gambler-one.recipe.states.sober',
                    'behaviorDefinitions.gambler-one.recipe.states.sober.transitions[0]',
                    'behaviorDefinitions.gambler-one.recipe.states.drunk',
                    'behaviorDefinitions.gambler-one.recipe.states.drunk.transitions[0]',
                  ],
                },
                {
                  text: 'In `sober`, on the beat `rolled` \u2192 acts from its `sober-hand` rows.',
                  paths: [
                    'behaviorDefinitions.gambler-one.recipe.states.sober.transitions[1]',
                  ],
                },
                {
                  text: 'In `sober`, on being told `had-a-drink` about someone, once for each telling \u2192 to `drunk` (\u201che has had a drink\u201d).',
                  paths: [
                    'behaviorDefinitions.gambler-one.recipe.states.sober.transitions[2]',
                  ],
                },
                {
                  text: 'In `drunk`, on the beat `rolled` \u2192 acts from its `drunk-hand` rows.',
                  paths: [
                    'behaviorDefinitions.gambler-one.recipe.states.drunk.transitions[1]',
                  ],
                },
              ],
            },
            {
              text: 'Rows (one whose conditions are true is picked by weight):',
              base: 'behaviorDefinitions.gambler-one.table.',
              items: [
                {
                  text: "`drunk-hand`: one of the bundle `wild-gambler`'s rows by weight: [if the asker's `showing.3` is at least 2 \u2192 keeps every die showing 3; if the asker's `showing.3` is at most 0 and the asker's `turns_left` is at least 1 \u2192 turns the worst die; if the asker's `showing.3` is at least 1 and at most 1 \u2192 keeps the best die; if the asker's `showing.3` is at most 0 and the asker's `turns_left` is at most 0 \u2192 keeps the best die].",
                  paths: [
                    'behaviorDefinitions.gambler-one.table.drunk-hand[0]',
                  ],
                },
                {
                  text: "`sober-hand`: one of the bundle `steady-gambler`'s rows by weight: [keeps the best 3 scores].",
                  paths: [
                    'behaviorDefinitions.gambler-one.table.sober-hand[0]',
                  ],
                },
                {
                  text: '`time`: holds where it stands.',
                  paths: ['behaviorDefinitions.gambler-one.table.time[0]'],
                },
              ],
            },
          ],
        },
        {
          text: 'Routine `gambler-two` \u2014 run by Off-duty gambler (off-duty-gambler-2); starts in `ready`; recipe `site:behaviors:gambler-two`.',
          paths: ['behaviorDefinitions.gambler-two'],
          base: 'behaviorDefinitions.gambler-two',
          items: [
            {
              text: 'States (it is the runner):',
              base: 'behaviorDefinitions.gambler-two.recipe.states.',
              items: [
                {
                  text: 'In `ready` or `wary`, on its time (out of a fight) \u2192 acts from its `time` rows.',
                  paths: [
                    'behaviorDefinitions.gambler-two.recipe.states.ready',
                    'behaviorDefinitions.gambler-two.recipe.states.ready.transitions[0]',
                    'behaviorDefinitions.gambler-two.recipe.states.wary',
                    'behaviorDefinitions.gambler-two.recipe.states.wary.transitions[0]',
                  ],
                },
                {
                  text: 'In `ready`, on the beat `dealt` \u2192 acts from its `deal-hand` rows.',
                  paths: [
                    'behaviorDefinitions.gambler-two.recipe.states.ready.transitions[1]',
                  ],
                },
                {
                  text: 'In `ready` or `wary`, on the beat `rolled` \u2192 acts from its `keep-hand` rows.',
                  paths: [
                    'behaviorDefinitions.gambler-two.recipe.states.ready.transitions[2]',
                    'behaviorDefinitions.gambler-two.recipe.states.wary.transitions[2]',
                  ],
                },
                {
                  text: 'In `ready`, on the beat `caught` \u2192 to `wary` (\u201che caught a cheat\u201d).',
                  paths: [
                    'behaviorDefinitions.gambler-two.recipe.states.ready.transitions[3]',
                  ],
                },
                {
                  text: 'In `wary`, on the beat `dealt` \u2192 acts from its `watch-hand` rows.',
                  paths: [
                    'behaviorDefinitions.gambler-two.recipe.states.wary.transitions[1]',
                  ],
                },
              ],
            },
            {
              text: 'What entering a state gives:',
              base: 'behaviorDefinitions.gambler-two.outcomes.',
              items: [
                {
                  text: 'Entering `wary`, it notes `cheat` about the one who turned a die.',
                  paths: ['behaviorDefinitions.gambler-two.outcomes.wary[0]'],
                },
              ],
            },
            {
              text: 'Rows (one whose conditions are true is picked by weight):',
              base: 'behaviorDefinitions.gambler-two.table.',
              items: [
                {
                  text: "`deal-hand`: if the asker's `pot` is at least 40 \u2192 watches the hand.",
                  paths: ['behaviorDefinitions.gambler-two.table.deal-hand[0]'],
                },
                {
                  text: '`keep-hand`: keeps the best 2 scores.',
                  paths: ['behaviorDefinitions.gambler-two.table.keep-hand[0]'],
                },
                {
                  text: '`time`: holds where it stands.',
                  paths: ['behaviorDefinitions.gambler-two.table.time[0]'],
                },
                {
                  text: '`watch-hand`: watches the hand.',
                  paths: [
                    'behaviorDefinitions.gambler-two.table.watch-hand[0]',
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'Topics',
      items: [
        {
          text: '`cheat` \u2014 its meaning is not declared in the file.',
          paths: ['behaviorDefinitions.gambler-two.outcomes.wary[0]'],
          items: [
            {
              text: 'Granted by: the routine `gambler-two`.',
              paths: ['behaviorDefinitions.gambler-two.outcomes.wary[0]'],
            },
          ],
        },
        {
          text: '`had-a-drink` \u2014 its meaning is not declared in the file.',
          paths: ['conversations.the-rounds.lines[0].success[0].give'],
          items: [
            {
              text: 'Granted by: saying `pour` (the-rounds).',
              paths: ['conversations.the-rounds.lines[0].success[0].give'],
            },
          ],
        },
      ],
    },
  ],
} as const;

export function doorReadBack(): ReadBack {
  return fromJson(ReadBackSchema, doorReadBackJson as unknown as JsonValue);
}

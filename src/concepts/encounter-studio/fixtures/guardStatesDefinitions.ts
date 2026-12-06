/**
 * THE STATES VERSION OF THE TABLE GAMES WALK SITE'S BEHAVIOUR DEFINITIONS, as
 * the file writes them (`behaviorDefinitions` of `content/table-games-walk.yaml`,
 * the states site of rpg-project#1458, ruling 20), parsed and unedited:
 * gambler-one is two states, `sober` playing from `steady` and `drunk` from
 * `wild`; gambler-two has one state and his play rows in the list `table`,
 * no state naming it, one row carrying a `when`.
 */
export const guardStatesDefinitions: Record<string, Record<string, unknown>> = {
  'gambler-one': {
    recipe: {
      ref: 'site:behaviors:gambler-one',
      initial: 'sober',
      states: {
        sober: {
          play: 'steady',
          transitions: [
            { on: 'time', do: [{ pick: 'time' }] },
            {
              on: 'topic:had-a-drink',
              to: 'drunk',
              reason: 'he has had a drink',
            },
          ],
        },
        drunk: {
          play: 'wild',
          transitions: [{ on: 'time', do: [{ pick: 'time' }] }],
        },
      },
    },
    table: {
      time: [{ hold: {} }],
      steady: [{ play: 'careful' }],
      wild: [
        { play: 'reckless', weight: 3 },
        { play: 'only-threes', weight: 2 },
        { play: 'best-two', weight: 1 },
      ],
    },
  },
  'gambler-two': {
    recipe: {
      ref: 'site:behaviors:gambler-two',
      initial: 'ready',
      states: {
        ready: { transitions: [{ on: 'time', do: [{ pick: 'time' }] }] },
      },
    },
    table: {
      time: [{ hold: {} }],
      table: [
        {
          when: [{ number: { name: 'pot', at_least: 40 } }],
          play: 'watcher',
        },
        { play: 'best-two' },
      ],
    },
  },
};

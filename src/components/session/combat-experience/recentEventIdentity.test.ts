import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  AttackOutcome,
  ClockMark,
  Family,
  PartyKind,
  StateKind,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { describe, expect, it } from 'vitest';
import { recentEventIdentity } from './recentEventIdentity';
const context = {
  viewerMember: 'player',
  memberNames: { guard: 'Skeleton guard', player: 'Aldric', mira: 'Mira' },
};
const member = (id: string) => ({ kind: PartyKind.MEMBER, id });
describe('recent event what/who', () => {
  it('names the attacking actor on a miss, not the defender named first by narration', () => {
    const act = create(ActSchema, {
      family: Family.ACT,
      body: {
        case: 'attack',
        value: {
          by: member('guard'),
          to: member('player'),
          outcome: AttackOutcome.MISS,
        },
      },
    });
    expect(recentEventIdentity(act, context)).toMatchObject({
      what: 'Miss',
      who: 'Skeleton guard',
    });
  });
  it('uses the supplied result instead of comparing roll numbers', () => {
    const act = create(ActSchema, {
      family: Family.ACT,
      body: {
        case: 'attack',
        value: {
          by: member('player'),
          outcome: AttackOutcome.HIT,
          roll: { total: 1, against: 20 },
        },
      },
    });
    expect(recentEventIdentity(act, context)).toMatchObject({
      what: 'Attack',
      who: 'Aldric',
    });
  });
  it('names the saver on a standalone save', () => {
    const act = create(ActSchema, {
      family: Family.ACT,
      body: {
        case: 'save',
        value: {
          saver: member('player'),
          ability: 'wis',
          source: { name: 'Frightened' },
          roll: { total: 2, against: 13, beaten: false },
        },
      },
    });
    const identity = recentEventIdentity(act, context);
    expect(identity.who).toBe('Aldric');
    expect(identity.who).not.toBe('Unknown actor');
    expect(identity.what).toBe('Save');
  });
  it('names the answerer and the subject of state changes from their typed fields', () => {
    expect(
      recentEventIdentity(
        create(ActSchema, {
          family: Family.TABLE_ANSWER,
          body: {
            case: 'tableAnswer',
            value: { who: member('guard'), word: 'hello' },
          },
        }),
        context
      )
    ).toMatchObject({ what: 'Answer', who: 'Skeleton guard' });
    expect(
      recentEventIdentity(
        create(ActSchema, {
          family: Family.STATE,
          body: {
            case: 'state',
            value: {
              party: member('mira'),
              change: StateKind.CONCENTRATION_ENDED,
            },
          },
        }),
        context
      )
    ).toMatchObject({ what: 'Concentration ended', who: 'Mira' });
    expect(
      recentEventIdentity(
        create(ActSchema, {
          family: Family.STATE,
          body: {
            case: 'state',
            value: {
              party: member('mira'),
              change: StateKind.MACHINE,
              machine: { from: 'posted', to: 'alert' },
            },
          },
        }),
        context
      )
    ).toMatchObject({ what: 'State', who: 'Mira' });
  });
  it('names a table step for its seat, its mover, or the table', () => {
    const step = (value: object) =>
      recentEventIdentity(
        create(ActSchema, {
          family: Family.ACT,
          body: {
            case: 'tableStep',
            value: { tableId: 't', kind: TableStepKind.ROLLED, ...value },
          },
        }),
        context
      );
    expect(step({ seatMemberId: 'player' })).toMatchObject({
      what: 'Table',
      who: 'Aldric',
    });
    expect(step({ seatMemberId: '', by: member('mira') })).toMatchObject({
      who: 'Mira',
    });
    expect(step({})).toMatchObject({ who: 'The table' });
  });
  it('does not invent an initiator for encounter events or an absent actor', () => {
    expect(
      recentEventIdentity(
        create(ActSchema, {
          family: Family.CLOCK,
          body: { case: 'clock', value: { mark: ClockMark.FIGHT_FORMED } },
        }),
        context
      )
    ).toMatchObject({ what: 'Fight begins', who: 'Encounter' });
    expect(
      recentEventIdentity(
        create(ActSchema, {
          family: Family.ACT,
          body: { case: 'attack', value: {} },
        }),
        context
      ).who
    ).toBe('Unknown actor');
  });
});

describe('a change of hands says so (rpg-project#1517)', () => {
  const key = { kind: PartyKind.PROP, id: 'iron-key' };
  const hold = (by: string, from?: string) =>
    create(ActSchema, {
      family: Family.ACT,
      body: {
        case: 'hold',
        value: {
          by: member(by),
          prop: key,
          from: from ? member(from) : undefined,
        },
      },
    });
  const seenBy = (viewerMember: string) => ({
    viewerMember,
    memberNames: { guard: 'Goblin', player: 'Aldric', mira: 'Mira' },
  });

  it('a change of hands to the viewer: tag "Changed hands", headed by the one who holds it now', () => {
    expect(
      recentEventIdentity(hold('player', 'guard'), seenBy('player'))
    ).toMatchObject({
      what: 'Changed hands',
      who: 'Aldric',
    });
  });

  it('a change of hands from the viewer, and one between two others, read the same way', () => {
    expect(
      recentEventIdentity(hold('guard', 'player'), seenBy('player'))
    ).toMatchObject({
      what: 'Changed hands',
      who: 'Goblin',
    });
    expect(
      recentEventIdentity(hold('mira', 'guard'), seenBy('player'))
    ).toMatchObject({
      what: 'Changed hands',
      who: 'Mira',
    });
  });

  it('a pick-up keeps its tag and its name, beside the hand-over that changed', () => {
    expect(
      recentEventIdentity(hold('player', 'guard'), seenBy('player')).what
    ).toBe('Changed hands');
    expect(recentEventIdentity(hold('player'), seenBy('player'))).toMatchObject(
      {
        what: 'Pick up',
        who: 'Aldric',
      }
    );
    expect(recentEventIdentity(hold('mira'), seenBy('player'))).toMatchObject({
      what: 'Pick up',
      who: 'Mira',
    });
  });
});
describe('a status that is given (rpg-project#1604)', () => {
  it('is a given effect, not an ability (rpg-project#1604)', () => {
    const activation = (results: object[], abilityName = '') =>
      create(ActSchema, {
        family: Family.ACT,
        body: {
          case: 'activate',
          value: {
            by: member('player'),
            ability: abilityName ? { name: abilityName } : {},
            results,
          },
        },
      });
    const applied = {
      kind: 'condition-applied',
      target: member('player'),
      name: 'Drunk',
    };
    expect(recentEventIdentity(activation([applied]), context)).toMatchObject({
      what: 'Effect given',
      who: 'Aldric',
    });
    expect(
      recentEventIdentity(activation([applied], 'Second Wind'), context)
    ).toMatchObject({ what: 'Ability', who: 'Aldric' });
  });
});

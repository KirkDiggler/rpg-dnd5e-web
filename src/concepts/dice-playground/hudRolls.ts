import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  AttackOutcome,
  PartyKind,
  RollSchema,
  type Act,
  type Roll,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import type { ActDeliveryMetadata } from '../../components/session/actFeed';
import {
  readRoll,
  type RollPlan,
} from '../../components/ui/dice/playground/recorded';
import { attack, fighting, iconForSource } from './examples';

function single(sides: number, value: number) {
  return create(RollSchema, {
    expression: `1d${sides}`,
    dice: [value],
    total: value,
    terms: [{ count: 1, dieSize: sides, rolled: [value], faces: [value] }],
  });
}
function strike(damage: Roll, attackRoll = attack, id = 'aldric') {
  return create(ActSchema, {
    body: {
      case: 'attack',
      value: {
        by: { kind: PartyKind.MEMBER, id },
        outcome: AttackOutcome.HIT,
        roll: attackRoll,
        damage: damage.total,
        damageComponents: [{ roll: damage }],
      },
    },
  });
}
const swing = strike(single(8, 6));
const bane = create(RollSchema, {
  expression: '1d20-1d4',
  dice: [15, 3],
  total: 12,
  terms: [
    { count: 1, dieSize: 20, rolled: [15], faces: [15] },
    {
      count: 1,
      dieSize: 4,
      rolled: [3],
      faces: [3],
      subtract: true,
      sourceName: 'Bane',
      sourceId: 'archer',
    },
  ],
});
const save = create(ActSchema, {
  body: {
    case: 'save',
    value: {
      saver: { kind: PartyKind.MEMBER, id: 'mira' },
      ability: 'Dexterity',
      roll: single(20, 14),
    },
  },
});

const player = {
  owner: 'Aldric',
  appearance: { body: '#08624f', edge: '#64dfb2', ink: '#ffe6a2' },
};
const friend = {
  owner: 'Mira',
  appearance: { body: '#224dae', edge: '#7bcaff', ink: '#f2f8ff' },
};
const monster = {
  owner: 'Skeleton Archer',
  appearance: { body: '#291723', edge: '#f15134', ink: '#ffac72' },
};

// These buttons isolate individual beats. The fixtures do not issue commands.
function sample(
  name: string,
  act: Act,
  part: 'attack' | 'damage' | 'save',
  owners = [player],
  reasons: string[] = []
) {
  const { body } = act;
  const roll =
    body.case === 'save' && part === 'save'
      ? body.value.roll
      : body.case === 'attack' && part === 'damage'
        ? body.value.damageComponents[0]?.roll
        : body.case === 'attack' && part === 'attack'
          ? body.value.roll
          : undefined;
  if (!roll) throw new Error(`Missing ${name} fixture roll`);
  const plan = readRoll(roll, iconForSource);
  // Fixture identities, in recorded die order. No ownership inferred from rules.
  plan.dice.forEach((die, index) => {
    die.presentation = {
      ...(owners[index] ?? owners[0]),
      reason: die.presentation?.reason ?? reasons[index] ?? name,
    };
  });
  return { name, act, plan, total: roll.total, roll, kind: part };
}
export const hudRolls = [
  sample(
    'Attack',
    swing,
    'attack',
    [player, player, friend],
    ['Attack', 'Advantage']
  ),
  sample('Damage', swing, 'damage'),
  sample('Dex save', save, 'save', [friend]),
  sample(
    'Great Weapon Fighting',
    strike(fighting),
    'damage',
    [player],
    ['Greatsword', 'Greatsword', 'Bonus damage']
  ),
  sample(
    'Monster attack',
    strike(single(6, 4), single(20, 18), 'archer'),
    'attack',
    [monster],
    ['Shortbow']
  ),
  sample(
    'Bane',
    strike(single(8, 6), bane),
    'attack',
    [player, monster],
    ['Attack']
  ),
];

export const tableActs = [swing, save, hudRolls[4].act, hudRolls[3].act];
const players = new Map([
  ['aldric', player],
  ['mira', friend],
  ['archer', monster],
]);
export interface Beat {
  kind: 'attack' | 'damage' | 'save';
  roll: Roll;
  roller: string;
  name: string;
  label: string;
  total: number;
  plan?: RollPlan;
}

// Only the playground supplies colours and contributor identities. Actor grouping
// comes from the delivered act, never the origin of a bonus die.
export function fixtureBeats(
  acts: readonly Act[],
  source: ActDeliveryMetadata['source']
): Beat[] {
  if (source === 'catchup') return [];
  const beats: Beat[] = [];
  function add(roller: string, kind: Beat['kind'], label: string, roll?: Roll) {
    if (!roll) return;
    const owner = players.get(roller);
    const beat: Beat = {
      kind,
      roll,
      roller,
      name: owner?.owner ?? roller,
      label,
      total: roll.total,
    };
    try {
      beat.plan = readRoll(roll, iconForSource);
      beat.plan.dice.forEach((die, i) => {
        const contributor =
          roller === 'aldric' && label === 'Attack' && i === 2 ? friend : owner;
        die.presentation = {
          ...contributor,
          reason: die.presentation?.reason ?? label,
        };
      });
    } catch {
      // A total without a usable face trace is still an honest result.
    }
    beats.push(beat);
  }
  for (const { body } of acts) {
    if (body.case === 'attack') {
      const id = body.value.by?.id || 'Unknown roller';
      add(id, 'attack', 'Attack', body.value.roll);
      for (const component of body.value.damageComponents)
        add(id, 'damage', 'Damage', component.roll);
    } else if (body.case === 'save') {
      add(
        body.value.saver?.id || 'Unknown roller',
        'save',
        `${body.value.ability} save`,
        body.value.roll
      );
    }
  }
  return beats;
}

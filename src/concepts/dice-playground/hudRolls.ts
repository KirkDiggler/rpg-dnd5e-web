import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  AttackOutcome,
  RollSchema,
  type Act,
  type Roll,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { readRoll } from '../../components/ui/dice/playground/recorded';
import { attack, fighting, iconForSource } from './examples';

function single(sides: number, value: number) {
  return create(RollSchema, {
    expression: `1d${sides}`,
    dice: [value],
    total: value,
    terms: [{ count: 1, dieSize: sides, rolled: [value], faces: [value] }],
  });
}
function strike(damage: Roll) {
  return create(ActSchema, {
    body: {
      case: 'attack',
      value: {
        outcome: AttackOutcome.HIT,
        roll: attack,
        damage: damage.total,
        damageComponents: [{ roll: damage }],
      },
    },
  });
}
const swing = strike(single(8, 6));
const save = create(ActSchema, {
  body: { case: 'save', value: { ability: 'Dexterity', roll: single(20, 14) } },
});

// These buttons isolate individual beats. The fixtures do not issue commands.
function sample(name: string, act: Act, part: 'attack' | 'damage' | 'save') {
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
  return { name, act, plan: readRoll(roll, iconForSource) };
}
export const hudRolls = [
  sample('Attack', swing, 'attack'),
  sample('Damage', swing, 'damage'),
  sample('Dex save', save, 'save'),
  sample('Great Weapon Fighting', strike(fighting), 'damage'),
];

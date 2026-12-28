import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  AttackOutcome,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { expect, it } from 'vitest';
import { releasedVerdict } from './releasedVerdict';

it('uses the disclosed verdict, never a comparison, and does not invent missing targets', () => {
  const save = (beaten?: boolean, against?: number) =>
    create(ActSchema, {
      body: { case: 'save', value: { roll: { total: 19, against, beaten } } },
    });
  expect(releasedVerdict(save(undefined, 12))).toBeUndefined();
  expect(releasedVerdict(save(false, 12))).toEqual({
    label: 'Failure',
    passed: false,
    target: 'DC 12',
  });
  expect(releasedVerdict(save(true))).toEqual({
    label: 'Success',
    passed: true,
    target: undefined,
  });
  const attack = (outcome: AttackOutcome) =>
    create(ActSchema, {
      body: {
        case: 'attack',
        value: { outcome, critical: true, roll: { total: 9, against: 15 } },
      },
    });
  expect(releasedVerdict(attack(AttackOutcome.HIT))).toEqual({
    label: 'Critical hit',
    passed: true,
    target: 'AC 15',
  });
  expect(releasedVerdict(attack(AttackOutcome.UNSPECIFIED))).toBeUndefined();
  expect(releasedVerdict(attack(AttackOutcome.WARDED))).toBeUndefined();
});

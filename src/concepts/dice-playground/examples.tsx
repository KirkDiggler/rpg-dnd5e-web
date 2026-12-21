import { create } from '@bufbuild/protobuf';
import { RollSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { Swords } from 'lucide-react';
import { readRoll } from '../../components/ui/dice/playground/recorded';

const style = 'dnd5e:fighting-styles:great-weapon-fighting';
export const fighting = create(RollSchema, {
  expression: '2d6+1d4',
  dice: [1, 5, 3],
  total: 9,
  terms: [
    {
      count: 2,
      dieSize: 6,
      rolled: [2, 5],
      faces: [1, 5],
      rerolls: [
        {
          dieIndex: 0,
          before: 2,
          after: 1,
          sourceName: 'Great Weapon Fighting',
          sourceRef: style,
        },
      ],
    },
    { count: 1, dieSize: 4, rolled: [3], faces: [3] },
  ],
});
export const attack = create(RollSchema, {
  expression: '1d20+1d4',
  dice: [15, 4],
  total: 19,
  terms: [
    { count: 1, dieSize: 20, rolled: [7, 15], keptIndices: [1], faces: [15] },
    {
      count: 1,
      dieSize: 4,
      rolled: [4],
      faces: [4],
      sourceName: 'Bless',
      sourceId: 'mira',
    },
  ],
});
export const iconForSource = (ref: string) =>
  ref === style ? <Swords aria-hidden size={20} /> : undefined;
export const examples = [
  {
    name: 'Great Weapon Fighting',
    plan: readRoll(fighting, iconForSource),
  },
  { name: 'Advantage + Bless', plan: readRoll(attack) },
];

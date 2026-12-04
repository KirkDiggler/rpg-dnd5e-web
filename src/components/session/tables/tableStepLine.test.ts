import { create } from '@bufbuild/protobuf';
import {
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { describe, expect, it } from 'vitest';
import { tableStepLine } from './tableStepLine';
import { ANA, NAMES } from './tables.test-fixtures';

const name = (id: string) => NAMES.get(id) ?? id;
const step = (init: Parameters<typeof create<typeof TableStepActSchema>>[1]) =>
  create(TableStepActSchema, {
    seatMemberId: ANA,
    faces: [3],
    amountCopper: 60,
    total: 0,
    ...init,
  });

const ROWS: [string, TableStepKind, object, string, string, string][] = [
  ['SAT', TableStepKind.SAT, {}, 'Ana sits down at the table', '', 'neutral'],
  ['LEFT', TableStepKind.LEFT, {}, 'Ana leaves the table', '', 'neutral'],
  [
    'SAT_OUT',
    TableStepKind.SAT_OUT,
    {},
    'Ana sits out the next hand',
    '',
    'neutral',
  ],
  ['SAT_IN', TableStepKind.SAT_IN, {}, 'Ana will be dealt in', '', 'neutral'],
  [
    'DEALT',
    TableStepKind.DEALT,
    {},
    'Ana deals a hand',
    'Pot 1 ep 1 sp',
    'neutral',
  ],
  ['TURN', TableStepKind.TURN, {}, "Ana's turn", '', 'turn'],
  [
    'ROLLED',
    TableStepKind.ROLLED,
    { faces: [5, 1] },
    'Ana rolls 5, 1',
    '',
    'neutral',
  ],
  ['KEPT', TableStepKind.KEPT, {}, 'Ana keeps 3', 'Total so far 0', 'neutral'],
  ['FOLDED', TableStepKind.FOLDED, {}, 'Ana folds', '', 'neutral'],
  ['PAID', TableStepKind.PAID, {}, 'Ana wins 1 ep 1 sp', '', 'success'],
  ['SETTLED', TableStepKind.SETTLED, {}, 'The hand is over', '', 'neutral'],
  [
    'VOIDED',
    TableStepKind.VOIDED,
    {},
    'No one takes the pot',
    '1 ep 1 sp carries to the next hand',
    'neutral',
  ],
  [
    'BUTTON',
    TableStepKind.BUTTON,
    {},
    'The button passes to Ana',
    '',
    'neutral',
  ],
];

describe('tableStepLine, the cup', () => {
  it('a cupped roll says it was rolled under the cup, with no faces', () => {
    expect(
      tableStepLine(step({ kind: TableStepKind.CUPPED, faces: [] }), name)
        ?.headline
    ).toBe('Ana rolls under the cup');
  });

  it('a shown roll says the faces and nothing about time', () => {
    const line = tableStepLine(
      step({ kind: TableStepKind.SHOWN, faces: [6, 5, 6] }),
      name
    );
    expect(line?.headline).toBe('Ana shows 6, 5, 6');
    expect(line?.detail).toBe('');
  });

  it('a slow shown roll adds that they took a while to lift the cup', () => {
    const line = tableStepLine(
      step({ kind: TableStepKind.SHOWN, faces: [6, 5, 6], slow: true }),
      name
    );
    expect(line?.headline).toBe('Ana shows 6, 5, 6');
    expect(line?.detail).toBe('Ana took a while to lift the cup');
  });
});

describe('tableStepLine', () => {
  it.each(ROWS)('%s', (_n, kind, extra, headline, detail, tone) => {
    expect(tableStepLine(step({ kind, ...extra }), name)).toEqual({
      eyebrow: 'Table',
      headline,
      detail,
      tone,
    });
  });

  it('KEPT with done reads the final total', () => {
    const line = tableStepLine(
      step({ kind: TableStepKind.KEPT, done: true, total: 4 }),
      name
    );
    expect(line?.detail).toBe('Final total 4');
  });

  it('a step with no seat names its mover', () => {
    const line = tableStepLine(
      step({
        kind: TableStepKind.BUTTON,
        seatMemberId: '',
        by: { id: ANA },
      } as never),
      name
    );
    expect(line?.headline).toBe('The button passes to Ana');
  });

  it('a step with no seat and no mover never starts with a space', () => {
    const line = tableStepLine(
      step({ kind: TableStepKind.SAT, seatMemberId: '' }),
      name
    );
    expect(line?.headline).toBe('Someone sits down at the table');
    const button = tableStepLine(
      step({ kind: TableStepKind.BUTTON, seatMemberId: '' }),
      name
    );
    expect(button?.headline).toBe('The button passes to the next seat');
  });

  it('a KEPT step with no faces still reads as a sentence', () => {
    const line = tableStepLine(
      step({ kind: TableStepKind.KEPT, faces: [], total: 4 }),
      name
    );
    expect(line?.headline).toBe('Ana keeps no dice');
    expect(line?.detail).toBe('Total so far 4');
  });

  it('UNSPECIFIED is null', () => {
    expect(
      tableStepLine(step({ kind: TableStepKind.UNSPECIFIED }), name)
    ).toBeNull();
  });
});

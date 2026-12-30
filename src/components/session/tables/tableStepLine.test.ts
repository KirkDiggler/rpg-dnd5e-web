import { create } from '@bufbuild/protobuf';
import {
  InfluenceKind,
  RollSchema,
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { GameTableSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { describe, expect, it } from 'vitest';
import { tableStepLine } from './tableStepLine';
import { ANA, BO, DOV, NAMES } from './tables.test-fixtures';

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

describe('tableStepLine, watch, turn and spot', () => {
  const roll = (total: number) =>
    create(RollSchema, { expression: '1d20+5', dice: [total - 5], total });
  const cheatTable = create(GameTableSchema, {
    id: 'mess-hall-table',
    cheats: [
      { name: 'Palm', kind: 'turn', skill: 'dnd5e:skill:sleight-of-hand' },
    ],
  });

  it('watched, turned and spotted read as my own lines', () => {
    const watched = tableStepLine(
      step({ kind: TableStepKind.WATCHED, roll: roll(21), total: 21 }),
      name,
      { viewer: ANA }
    );
    expect(watched?.headline).toBe(
      'You are watching the table. Perception 21.'
    );
    expect(watched?.detail).toBe('');
    expect(watched?.formula).toBe('Perception 21');
    const turned = tableStepLine(
      step({
        kind: TableStepKind.TURNED,
        fromFace: 6,
        toFace: 1,
        die: 3,
        roll: roll(12),
        table: cheatTable,
      }),
      name,
      { viewer: ANA }
    );
    expect(turned?.headline).toBe('You turn a 6 to a 1. Sleight of Hand 12.');
    expect(turned?.detail).toBe('');
    expect(turned?.formula).toBe('Sleight of Hand 12');
    expect(
      tableStepLine(
        step({
          kind: TableStepKind.SPOTTED,
          seatMemberId: BO,
          spotterMemberId: ANA,
        }),
        name,
        { viewer: ANA }
      )?.headline
    ).toBe('You saw Bo turn a die.');
  });

  it('a spot that reached me through a friend names the friend', () => {
    expect(
      tableStepLine(
        step({
          kind: TableStepKind.SPOTTED,
          seatMemberId: BO,
          spotterMemberId: DOV,
        }),
        name,
        { viewer: ANA }
      )?.headline
    ).toBe('Dov saw Bo turn a die.');
  });

  it('does not guess which of two skills produced an unnamed TURNED step', () => {
    const table = create(GameTableSchema, {
      cheats: [
        ...cheatTable.cheats,
        { name: 'Tilt', kind: 'turn', skill: 'dnd5e:skill:stealth' },
      ],
    });
    const line = tableStepLine(
      step({
        kind: TableStepKind.TURNED,
        table,
        fromFace: 6,
        toFace: 1,
        roll: roll(12),
      }),
      name,
      { viewer: ANA }
    );
    expect(line?.headline).toBe('You turn a 6 to a 1. Roll 12.');
    expect(line?.formula).toBe('Roll 12');
  });

  it('a turn with no cheat to name still reads, without inventing a skill', () => {
    expect(
      tableStepLine(
        step({
          kind: TableStepKind.TURNED,
          fromFace: 6,
          toFace: 1,
          roll: roll(12),
        }),
        name,
        { viewer: ANA }
      )?.headline
    ).toBe('You turn a 6 to a 1. Roll 12.');
  });

  it('the Shown line for a turned roll reads exactly as for an honest one', () => {
    const faces = [1, 5, 5, 3, 2];
    expect(
      tableStepLine(step({ kind: TableStepKind.SHOWN, faces }), name)
    ).toEqual(tableStepLine(step({ kind: TableStepKind.SHOWN, faces }), name));
    expect(
      tableStepLine(step({ kind: TableStepKind.SHOWN, faces }), name)?.headline
    ).toBe('Ana shows 1, 5, 5, 3, 2');
  });

  it('an unknown kind still draws nothing invented', () => {
    expect(tableStepLine(step({ kind: 99 as TableStepKind }), name)).toBeNull();
  });

  it("another seat's watched or turned step draws nothing, where mine draws a line", () => {
    const watched = (seat: string) =>
      step({
        kind: TableStepKind.WATCHED,
        seatMemberId: seat,
        roll: roll(17),
        total: 17,
      });
    const turned = (seat: string) =>
      step({
        kind: TableStepKind.TURNED,
        seatMemberId: seat,
        fromFace: 6,
        toFace: 1,
        roll: roll(12),
        table: cheatTable,
      });
    // Positive first: mine reads as mine.
    expect(tableStepLine(watched(ANA), name, { viewer: ANA })).not.toBeNull();
    expect(tableStepLine(turned(ANA), name, { viewer: ANA })).not.toBeNull();
    // Bo's, with the same fields, is not drawn for Ana.
    expect(tableStepLine(watched(BO), name, { viewer: ANA })).toBeNull();
    expect(tableStepLine(turned(BO), name, { viewer: ANA })).toBeNull();
    // With no viewer to compare against, nothing is claimed as mine.
    expect(tableStepLine(watched(ANA), name)).toBeNull();
  });

  it('a spot names who saw it, and with no spotter or about my own turn it draws nothing', () => {
    const spot = (init: object) =>
      step({ kind: TableStepKind.SPOTTED, seatMemberId: BO, ...init });
    expect(
      tableStepLine(spot({ spotterMemberId: ANA }), name, { viewer: ANA })
        ?.headline
    ).toBe('You saw Bo turn a die.'); // positive first
    expect(
      tableStepLine(spot({ spotterMemberId: '' }), name, { viewer: ANA })
    ).toBeNull();
    // A spot about my own turn is never told to me.
    expect(
      tableStepLine(spot({ seatMemberId: ANA, spotterMemberId: BO }), name, {
        viewer: ANA,
      })
    ).toBeNull();
  });
});

describe('a save (rpg-project#1660)', () => {
  const roll = (total: number) =>
    create(RollSchema, { expression: '1d20+5', dice: [total - 5], total });
  const saved = (seat: string, init: object = {}) =>
    step({
      kind: TableStepKind.SAVED,
      seatMemberId: seat,
      move: 'Brace',
      total: 14,
      ...init,
    });
  const working = (seat: string) =>
    step({
      kind: TableStepKind.SAVE_WORKING,
      seatMemberId: seat,
      move: 'Brace',
      total: 14,
      roll: roll(14),
    });

  it('a saved step reads seat, move and total', () => {
    const line = tableStepLine(saved(BO), name, { viewer: ANA });
    expect(line?.headline).toBe('Bo Brace: 14');
    expect(line?.detail).toBe('');
  });

  it("a save's working is drawn from the step's roll, to the saver alone", () => {
    const mine = tableStepLine(working(ANA), name, { viewer: ANA });
    expect(mine).not.toBeNull(); // positive first
    expect(mine?.headline).toBe('You Brace: 14');
    expect(mine?.detail).toBe('');
    expect(mine?.formula).toBe('Brace 14');
    expect(tableStepLine(working(BO), name, { viewer: ANA })).toBeNull();
  });

  it('the working is never drawn from a public SAVED, even one that carries a roll', () => {
    const line = tableStepLine(saved(ANA, { roll: roll(14) }), name, {
      viewer: ANA,
    });
    expect(line?.headline).toBe('Ana Brace: 14'); // positive first
    expect(line?.detail).toBe('');
  });
});

describe('a seat put out by its move failing (rpg-project#1677)', () => {
  const roll = create(RollSchema, {
    expression: '1d20+5',
    dice: [9],
    total: 14,
  });
  const out = (init: object = {}) =>
    step({ kind: TableStepKind.OUT, seatMemberId: BO, move: 'drink', ...init });

  it("OUT draws the seat and the failed move's name; FOLDED still reads folds", () => {
    expect(
      tableStepLine(
        step({ kind: TableStepKind.FOLDED, seatMemberId: BO }),
        name
      )?.headline
    ).toBe('Bo folds'); // positive first: the choice keeps its word
    expect(tableStepLine(out(), name)?.headline).toBe('Bo is out (drink)');
    expect(
      tableStepLine(out({ seatMemberId: ANA }), name, { viewer: ANA })?.headline
    ).toBe('Ana is out (drink)');
  });

  it('OUT never draws a roll, even one on the wire', () => {
    const line = tableStepLine(out({ roll }), name, { viewer: BO });
    expect(line?.headline).toBe('Bo is out (drink)'); // positive first
    expect(line?.detail).toBe('');
  });

  it("a today's-server step (no OUT) draws as before", () => {
    expect(
      tableStepLine(step({ kind: TableStepKind.FOLDED }), name)?.headline
    ).toBe('Ana folds');
  });
});

describe("a save's working shows what shaped it (rpg-project#1674)", () => {
  const drunk = () =>
    create(RollSchema, {
      expression: '1d20+4',
      dice: [15],
      total: 19,
      terms: [{ count: 1, dieSize: 20, faces: [15], rolled: [15, 15] }],
      influences: [
        {
          kind: InfluenceKind.DISADVANTAGE,
          sourceRef: 'tipsy',
          name: 'Tipsy (placeholder)',
        },
      ],
    });
  const plain = () =>
    create(RollSchema, { expression: '1d20+4', dice: [15], total: 19 });
  const working = (roll: ReturnType<typeof drunk>, seat = ANA) =>
    step({
      kind: TableStepKind.SAVE_WORKING,
      seatMemberId: seat,
      move: 'drink',
      total: 19,
      roll,
    });

  it('a disadvantage working shows both dice and the influence name, as a roll is drawn elsewhere', () => {
    const line = tableStepLine(working(drunk()), name, { viewer: ANA });
    expect(line?.headline).toBe('You drink: 19');
    expect(line?.detail).toBe('');
    expect(line?.formula).toBe('drink 19 · disadvantage: Tipsy (placeholder)');
  });

  it('a plain working reads its formula as a combat roll does', () => {
    const line = tableStepLine(working(plain()), name, { viewer: ANA });
    expect(line?.detail).toBe('');
    expect(line?.formula).toBe('drink 19');
  });

  it('nothing of it is drawn from SAVED or for another seat', () => {
    const mine = tableStepLine(working(drunk()), name, { viewer: ANA });
    expect(mine?.formula).toContain('Tipsy'); // positive first
    const saved = tableStepLine(
      step({
        kind: TableStepKind.SAVED,
        seatMemberId: ANA,
        move: 'drink',
        total: 19,
        roll: drunk(),
      }),
      name,
      { viewer: ANA }
    );
    expect(saved?.detail).toBe('');
    expect(saved?.headline).not.toContain('Tipsy');
    expect(
      tableStepLine(working(drunk(), BO), name, { viewer: ANA })
    ).toBeNull();
  });
});

describe('the marker of a watch for the next hand (rpg-project#1683)', () => {
  const marked = (seat: string, init: object = {}) =>
    step({ kind: TableStepKind.WATCH_NEXT, seatMemberId: seat, ...init });
  const rolled = create(RollSchema, {
    expression: '1d20+5',
    dice: [9],
    total: 14,
  });

  it('reads as the marker’s own line, and draws no roll even if one is on the wire', () => {
    const line = tableStepLine(marked(ANA, { roll: rolled }), name, {
      viewer: ANA,
    });
    expect(line?.headline).toBe('You marked a watch for the next hand'); // positive first
    expect(line?.detail).toBe('');
  });

  it("is not drawn for another seat's mark; UNSPECIFIED still draws nothing", () => {
    expect(tableStepLine(marked(BO), name, { viewer: ANA })).toBeNull();
    expect(
      tableStepLine(step({ kind: TableStepKind.UNSPECIFIED }), name, {
        viewer: ANA,
      })
    ).toBeNull();
  });
});

describe('a group roll combined into one result', () => {
  const group = (init: object = {}) =>
    step({ kind: TableStepKind.GROUP_RESOLVED, ...init });
  const read = (init: object = {}, viewer?: string) => {
    const line = tableStepLine(group(init), name, { viewer });
    return [line?.headline, line?.detail, line?.tone];
  };

  it.each([
    [
      'best, a winner, met',
      { method: 'best', total: 17, target: 11, met: true },
      ['Ana won the roll: 17', 'Needed 11: made it', 'success'],
    ],
    [
      'best, a winner, not met',
      { method: 'best', total: 9, target: 11, met: false },
      ['Ana won the roll: 9', 'Needed 11: not enough', 'neutral'],
    ],
    [
      'total, met',
      { method: 'total', seatMemberId: '', total: 35, target: 30, met: true },
      ['The group rolled 35 together', 'Needed 30: made it', 'success'],
    ],
    [
      'total, not met',
      { method: 'total', seatMemberId: '', total: 20, target: 30, met: false },
      ['The group rolled 20 together', 'Needed 30: not enough', 'neutral'],
    ],
    [
      'best, no winner (nobody rolled)',
      { method: 'best', seatMemberId: '', total: 0, target: 11, met: false },
      ['Nobody rolled', 'Needed 11: not enough', 'neutral'],
    ],
    [
      'an unknown method with a winner reads as best',
      { method: 'median', total: 14, target: 11, met: true },
      ['Ana won the roll: 14', 'Needed 11: made it', 'success'],
    ],
    [
      'an unknown method with no winner reads as total',
      { method: 'median', seatMemberId: '', total: 14, target: 11, met: true },
      ['The group rolled 14 together', 'Needed 11: made it', 'success'],
    ],
  ] as [string, object, string[]][])('%s', (_label, init, want) => {
    expect(read(init)).toEqual(want);
  });

  it('prints the met the server sent, never its own comparison, and no raw method word', () => {
    // total beats target, but the server says not met: the screen says so too.
    const line = tableStepLine(
      group({ method: 'median', total: 50, target: 11, met: false }),
      name
    );
    expect(line?.detail).toBe('Needed 11: not enough');
    expect(`${line?.headline} ${line?.detail}`).not.toContain('median');
  });

  it('is public: every viewer reads the same line, with no roll and no formula', () => {
    const init = { method: 'best', total: 17, target: 11, met: true };
    const other = tableStepLine(group(init), name, { viewer: BO });
    const mine = tableStepLine(group(init), name, { viewer: ANA });
    expect(other?.headline).toBe('Ana won the roll: 17'); // positive first
    expect(other).toEqual(mine);
    expect(other?.roll).toBeUndefined();
    expect(other?.formula).toBeUndefined();
  });
});

describe('a deal at a table with no pot', () => {
  const deal = (stakeCopper: number, amountCopper: number) =>
    tableStepLine(
      step({
        kind: TableStepKind.DEALT,
        amountCopper,
        table: create(GameTableSchema, { stakeCopper }),
      }),
      name
    );

  it('a table with a stake names its pot, even an empty one', () => {
    expect(deal(20, 40)?.detail).toBe('Pot 4 sp'); // positive first
    expect(deal(20, 0)?.detail).toBe('Pot 0 cp');
  });

  it('a table with no stake and an empty pot names none', () => {
    expect(deal(0, 0)?.headline).toBe('Ana deals a hand');
    expect(deal(0, 0)?.detail).toBe('');
  });
});

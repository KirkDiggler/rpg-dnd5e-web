import { create } from '@bufbuild/protobuf';
import {
  RollSchema,
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { describe, expect, it } from 'vitest';
import {
  authorStepLine,
  tableStepMark,
  tableStepWord,
} from './tableAuthorLine';
import { ANA, BO, DOV, NAMES } from './tables.test-fixtures';

const name = (id: string) => NAMES.get(id) ?? id;
const step = (init: Parameters<typeof create<typeof TableStepActSchema>>[1]) =>
  create(TableStepActSchema, { seatMemberId: ANA, amountCopper: 25, ...init });

describe('authorStepLine', () => {
  it.each([
    [TableStepKind.BARRED, {}, 'Ana is barred from the table', ''],
    [TableStepKind.UNBARRED, {}, 'Ana may sit at the table again', ''],
    [
      TableStepKind.FINED,
      { payee: 'pot' },
      'Ana is fined 2 sp 5 cp',
      'paid to the pot',
    ],
    [
      TableStepKind.FINED,
      { payee: BO },
      'Ana is fined 2 sp 5 cp',
      'paid to Bo',
    ],
    [
      TableStepKind.CALLED_OFF,
      {},
      'The hand is called off',
      '2 sp 5 cp returned',
    ],
    [TableStepKind.CLOSED, {}, 'The table closes', ''],
    [TableStepKind.REOPENED, {}, 'The table reopens', ''],
    [
      TableStepKind.SPOTTED,
      { seatMemberId: BO, spotterMemberId: DOV },
      'Dov saw Bo turn a die.',
      '',
    ],
  ])('%s', (kind, extra, headline, detail) => {
    const said = authorStepLine(step({ kind, ...extra }), name);
    expect(said.headline).toBe(headline);
    expect(said.detail).toBe(detail);
  });

  it('a compare lists every score and who beat it, and says when none did', () => {
    const base = {
      kind: TableStepKind.COMPARED,
      total: 12,
      scores: [
        { memberId: BO, score: 21, source: 'watch' },
        { memberId: DOV, score: 11, source: 'passive' },
      ],
    };
    const beaten = authorStepLine(
      step({ ...base, beatenMemberIds: [BO] }),
      name
    );
    expect(beaten.headline).toBe(
      "Ana's turn (cheat 12) is compared with the table"
    );
    expect(beaten.detail).toBe(
      'scores Bo 21 (watch), Dov 11 (passive) · beaten by Bo'
    );
    const none = authorStepLine(step({ ...base, beatenMemberIds: [] }), name);
    expect(none.detail).toContain('no seat beat it');
  });

  it('a public step reads as the play panel reads it, and an unknown kind says so', () => {
    expect(
      authorStepLine(step({ kind: TableStepKind.SAT }), name).headline
    ).toBe('Ana sits down at the table');
    expect(
      authorStepLine(step({ kind: 99 as TableStepKind }), name).headline
    ).toBe('A table step the studio cannot name yet: 99');
  });
});

describe('tableStepMark', () => {
  it('marks dice, coins, and everything else', () => {
    expect(tableStepMark(TableStepKind.TURNED)).toBe('⚄');
    expect(tableStepMark(TableStepKind.PAID)).toBe('¤');
    expect(tableStepMark(TableStepKind.SAT)).toBe('·');
  });
});

describe('a seat put out by its move failing, in the studio (rpg-project#1677)', () => {
  it('the author line and the timeline word read it, and FOLDED keeps folds', () => {
    expect(tableStepWord(TableStepKind.FOLDED)).toBe('folds'); // positive first
    expect(tableStepWord(TableStepKind.OUT)).toBe('is out');
    expect(
      authorStepLine(
        step({ kind: TableStepKind.OUT, seatMemberId: BO, move: 'drink' }),
        name
      ).headline
    ).toBe('Bo is out (drink)');
  });
});

describe('the mark to watch the next hand, in the studio (rpg-project#1683)', () => {
  it('the author line and the timeline word read it', () => {
    expect(tableStepWord(TableStepKind.FOLDED)).toBe('folds'); // positive first
    expect(tableStepWord(TableStepKind.WATCH_NEXT)).toBe('marks a watch');
    expect(
      authorStepLine(
        step({
          kind: TableStepKind.WATCH_NEXT,
          seatMemberId: BO,
          roll: create(RollSchema, { expression: '1d20', total: 9 }),
        }),
        name
      )
    ).toMatchObject({
      headline: 'Bo marks a watch for the next hand',
      detail: '',
    });
  });
});

describe('a group result, in the studio', () => {
  const group = step({
    kind: TableStepKind.GROUP_RESOLVED,
    method: 'best',
    total: 17,
    target: 11,
    met: true,
  });

  it('is named, and is not the unknown-step fallback', () => {
    // positive first: the fallback text the studio gives a kind it cannot name
    expect(
      authorStepLine(step({ kind: 99 as TableStepKind }), name).headline
    ).toContain('cannot name yet');
    const line = authorStepLine(group, name);
    expect(line.headline).toBe('Ana won the roll: 17');
    expect(line.detail).toBe('Needed 11: made it');
    expect(line.headline).not.toContain('cannot name yet');
  });

  it('has its own mark and word on the timeline', () => {
    expect(tableStepMark(TableStepKind.GROUP_RESOLVED)).toBe('⚄');
    expect(tableStepWord(TableStepKind.GROUP_RESOLVED)).toBe('group roll');
  });
});

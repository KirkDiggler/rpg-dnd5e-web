import {
  ALICE,
  BOB,
  GUARD,
  NAMES,
  SEATS,
  TABLE,
  tableRunRows,
} from '@/concepts/encounter-studio/tableRun.test-fixtures';
import { describe, expect, it } from 'vitest';
import {
  namesInContext,
  seatedOf,
  tableIdOfRow,
  tableStepsIn,
  toldIsPrivate,
  toldToWords,
} from './tableReplay';

const name = (id: string) => NAMES.get(id) ?? id;

describe('tableStepsIn', () => {
  it("the column's steps come in record order with their audience", () => {
    const rows = tableRunRows();
    // Table move 3 is rows 5..7 (0006 turned, 0007 compared, 0008 spotted).
    const column = tableStepsIn(rows, 5, 8, TABLE);
    expect(column.map((c) => c.id)).toEqual(['0006', '0007', '0008']);
    expect(column.map((c) => c.audience)).toEqual([[ALICE], [], [BOB]]);
    // Positive first: the typed steps are there; the compare is untyped.
    expect(column[0]!.step).toBeDefined();
    expect(column[1]!.step).toBeUndefined();
    expect(column[1]!.row.fields?.step).toBe('compared');
  });

  it('another table’s steps and other beats are not in it', () => {
    const rows = tableRunRows();
    expect(tableStepsIn(rows, 0, rows.length, TABLE)).toHaveLength(7);
    expect(tableStepsIn(rows, 0, rows.length, 'some-other-table')).toHaveLength(
      0
    );
  });
});

describe('toldToWords', () => {
  it('told to one seat, to everyone, and to nobody read in words', () => {
    const seated = seatedOf(tableRunRows()[8]!.tableStep);
    expect(seated).toEqual(SEATS);
    expect(toldToWords([BOB], seated, name)).toBe('told to Bob');
    expect(toldToWords([ALICE, BOB], seated, name)).toBe(
      'told to Alice and Bob'
    );
    expect(toldToWords(SEATS, seated, name)).toBe(
      'told to everyone at the table'
    );
    expect(toldToWords([], seated, name)).toBe(
      'in the record only, told to no one'
    );
    expect(toldToWords(undefined, seated, name)).toBe(
      'who this was told to is not in this file'
    );
  });

  it('"everyone" is that step’s own seats, not a list that merely happens to be long', () => {
    // A roster of the run (a creature not seated) is not the table.
    expect(toldToWords([ALICE, BOB, GUARD, 'someone-away'], SEATS, name)).toBe(
      'told to Alice, Bob, Guard and someone-away'
    );
    // Two of three seats is not everyone.
    expect(toldToWords([ALICE, BOB], SEATS, name)).toBe(
      'told to Alice and Bob'
    );
  });

  it('a catch that may be shared names who was told and never who was not', () => {
    const words = toldToWords([BOB], SEATS, name, true);
    expect(words).toBe('told to Bob, and whoever shares with Bob');
    expect(words).not.toMatch(/not|never/i);
  });
});

describe('tableIdOfRow and a repeated audience', () => {
  it('the typed step’s table id is the table, even when the raw row names none', () => {
    const row = tableRunRows()[3]!;
    const bare = { ...row, fields: { beat: 'table_step' } };
    expect(tableIdOfRow(row)).toBe(TABLE);
    expect(tableIdOfRow(bare)).toBe(TABLE); // from the typed step
    expect(tableIdOfRow({ ...bare, tableStep: undefined })).toBe('');
    expect(tableStepsIn([bare], 0, 1, TABLE)).toHaveLength(1);
  });

  it('a repeated member is named once', () => {
    expect(
      toldToWords([ALICE, ALICE, BOB], SEATS, (id) => NAMES.get(id) ?? id)
    ).toBe('told to Alice and Bob');
  });
});

describe('namesInContext', () => {
  const names = new Map([
    ['a', 'Alice'],
    ['g1', 'Off-duty gambler'],
    ['g2', 'Off-duty gambler'],
  ]);

  it('a unique name stays plain, and twins get their ids', () => {
    // Positive first: no collision, nothing changes.
    expect(namesInContext(names, ['a', 'g1']).get('g1')).toBe(
      'Off-duty gambler'
    );
    const twins = namesInContext(names, ['a', 'g1', 'g2']);
    expect(twins.get('a')).toBe('Alice');
    expect(twins.get('g1')).toBe('Off-duty gambler (g1)');
    expect(twins.get('g2')).toBe('Off-duty gambler (g2)');
  });

  it('twins that are not in the same context are not told apart', () => {
    expect(namesInContext(names, ['g2']).get('g2')).toBe('Off-duty gambler');
  });
});

describe('toldIsPrivate', () => {
  it('to one seat, to some, or to no one is private; to every seat is not', () => {
    expect(toldIsPrivate(SEATS, SEATS)).toBe(false); // positive first
    expect(toldIsPrivate([...SEATS, 'away'], SEATS)).toBe(false);
    expect(toldIsPrivate([ALICE], SEATS)).toBe(true);
    expect(toldIsPrivate([ALICE, BOB], SEATS)).toBe(true);
    expect(toldIsPrivate([], SEATS)).toBe(true);
    // A file that holds no audience does not call the step private.
    expect(toldIsPrivate(undefined, SEATS)).toBe(false);
  });
});

import { create } from '@bufbuild/protobuf';
import {
  TableHandResultSchema,
  TablePaymentSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { describe, expect, it } from 'vitest';
import { resultWords } from './tableResult';
import {
  ANA,
  BO,
  DOV,
  NAMES,
  RESULT_ANA_WINS,
  RESULT_BO_WINS,
  RESULT_TIE,
  RESULT_VOIDED,
} from './tables.test-fixtures';

const name = (id: string) => NAMES.get(id) ?? id;

describe('resultWords', () => {
  it('you win names the amount and your total', () => {
    const w = resultWords(RESULT_ANA_WINS, ANA, name, { dice: true });
    expect(w.headline).toBe('You win 1 ep 1 sp with a total of 0');
    expect(w.detail).toBe('');
    expect([...w.winners]).toEqual([ANA]);
  });

  it("another seat's win names them", () => {
    const w = resultWords(RESULT_BO_WINS, ANA, name, { dice: true });
    expect(w.headline).toBe('Bo wins 1 ep 1 sp with a total of 3');
  });

  it('a total is read off the winner’s own seat, not another', () => {
    // Ana wins hand 3 with 0 while Dov holds 18 and Bo 14.
    expect(
      resultWords(RESULT_ANA_WINS, BO, name, { dice: true }).headline
    ).toBe('Ana wins 1 ep 1 sp with a total of 0');
  });

  it('a tie names every winner, the share and the carry', () => {
    const w = resultWords(RESULT_TIE, BO, name, { dice: true });
    expect(w.headline).toBe(
      'Dov and Ana split the pot, 3 sp each, with a total of 3'
    );
    expect(w.detail).toBe('1 cp carries to the next hand');
    expect([...w.winners].sort()).toEqual([ANA, DOV].sort());
  });

  it('a tie share is read from the payment as sent, never worked out from the pot', () => {
    // NOT a split the engine produces (it would pay 30 each and carry 1). The
    // fixture exists only to tell a share that is read (25 copper) from one that
    // is computed (floor(61 / 2) = 30 copper).
    const odd = create(TableHandResultSchema, {
      ...RESULT_TIE,
      potCopper: 61,
      paid: [
        create(TablePaymentSchema, { memberId: DOV, amountCopper: 25 }),
        create(TablePaymentSchema, { memberId: ANA, amountCopper: 25 }),
      ],
      carryCopper: 11,
    });
    expect(resultWords(odd, BO, name, { dice: true }).headline).toBe(
      'Dov and Ana split the pot, 2 sp 5 cp each, with a total of 3'
    );
  });

  it('a voided hand says no one took it and what carries', () => {
    const w = resultWords(RESULT_VOIDED, ANA, name, { dice: true });
    expect(w.headline).toBe('No one took the pot');
    expect(w.detail).toBe('1 ep 1 sp carries to the next hand');
    expect(w.winners.size).toBe(0);
  });

  it('a winner with no seat or payment says part could not be read, and invents nothing', () => {
    const odd = create(TableHandResultSchema, {
      handNumber: 6,
      potCopper: 60,
      seats: [],
      winnerMemberIds: [BO],
      paid: [],
    });
    const w = resultWords(odd, ANA, name, { dice: true });
    expect(w.headline).toBe('Bo wins');
    expect(w.detail).toBe('Part of this result could not be read');
  });

  it('a hand with no winner, no payment and no pot is over, and nothing is unread', () => {
    const over = create(TableHandResultSchema, { handNumber: 1 });
    const w = resultWords(over, ANA, name, { dice: true });
    expect(w.headline).toBe('The hand is over');
    expect(w.detail).toBe('');
    // positive first: a pot with no winner is still the unreadable case
    const odd = create(TableHandResultSchema, { handNumber: 2, potCopper: 60 });
    expect(resultWords(odd, ANA, name, { dice: true }).detail).toBe(
      'Part of this result could not be read'
    );
  });
});

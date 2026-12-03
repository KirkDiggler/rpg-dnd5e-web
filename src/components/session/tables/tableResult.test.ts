import { create } from '@bufbuild/protobuf';
import { TableHandResultSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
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
    const w = resultWords(RESULT_ANA_WINS, ANA, name);
    expect(w.headline).toBe('You win 1 ep 1 sp with a total of 0');
    expect(w.detail).toBe('');
    expect([...w.winners]).toEqual([ANA]);
  });

  it("another seat's win names them", () => {
    const w = resultWords(RESULT_BO_WINS, ANA, name);
    expect(w.headline).toBe('Bo wins 1 ep 1 sp with a total of 3');
  });

  it('a total is read off the winner’s own seat, not another', () => {
    // Ana wins hand 3 with 0 while Dov holds 18 and Bo 14.
    expect(resultWords(RESULT_ANA_WINS, BO, name).headline).toBe(
      'Ana wins 1 ep 1 sp with a total of 0'
    );
  });

  it('a tie names every winner, the share and the carry', () => {
    const w = resultWords(RESULT_TIE, BO, name);
    expect(w.headline).toBe(
      'Dov and Ana split the pot, 2 sp 5 cp each, with a total of 3'
    );
    expect(w.detail).toBe('1 sp carries to the next hand');
    expect([...w.winners].sort()).toEqual([ANA, DOV].sort());
  });

  it('a tie share is read from paid, never worked out from the pot', () => {
    // pot 60 / 2 would be 3 sp; the server paid 25 copper each.
    expect(resultWords(RESULT_TIE, BO, name).headline).not.toContain(
      '3 sp each'
    );
  });

  it('a voided hand says no one took it and what carries', () => {
    const w = resultWords(RESULT_VOIDED, ANA, name);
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
    const w = resultWords(odd, ANA, name);
    expect(w.headline).toBe('Bo wins');
    expect(w.detail).toBe('Part of this result could not be read');
  });
});

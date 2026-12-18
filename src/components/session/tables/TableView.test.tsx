import { create } from '@bufbuild/protobuf';
import {
  GameTableSchema,
  TableHandSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TableView } from './TableView';
import { ANA, BETWEEN_HANDS, NAMES } from './tables.test-fixtures';

afterEach(cleanup);

const money = (stakeCopper: number) => {
  render(
    <TableView
      table={create(GameTableSchema, { ...BETWEEN_HANDS, stakeCopper })}
      viewerMember={ANA}
      memberNames={NAMES}
    />
  );
  return screen.getByTestId('table-panel').textContent ?? '';
};

describe('the stake line', () => {
  it('a table with a stake draws it', () => {
    expect(money(20)).toContain('Stake 2 sp a hand · Hands played');
  });

  it('a table with no stake draws no stake line, and the rest stays', () => {
    expect(money(20)).toContain('Stake'); // positive first: it can be drawn
    cleanup();
    const text = money(0);
    expect(text).not.toContain('Stake');
    expect(text).not.toContain('0 cp');
    expect(text).toContain('Hands played');
  });
});

describe('the pot line', () => {
  const inHand = (stakeCopper: number, potCopper: number) => {
    render(
      <TableView
        table={create(GameTableSchema, {
          ...BETWEEN_HANDS,
          stakeCopper,
          hand: create(TableHandSchema, { potCopper }),
        })}
        viewerMember={ANA}
        memberNames={NAMES}
      />
    );
    const text = screen.getByTestId('table-panel').textContent ?? '';
    cleanup();
    return text;
  };

  it('a table with a stake draws its pot, even an empty one', () => {
    expect(inHand(20, 40)).toContain('Pot 4 sp'); // positive first
    expect(inHand(20, 0)).toContain('Pot 0 cp');
  });

  it('a table with no stake and an empty pot draws no pot line', () => {
    const text = inHand(0, 0);
    expect(text).not.toContain('Pot');
    expect(text).toContain('Hands played');
  });
});

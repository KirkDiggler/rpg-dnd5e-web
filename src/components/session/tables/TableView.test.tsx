import { create } from '@bufbuild/protobuf';
import { GameTableSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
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

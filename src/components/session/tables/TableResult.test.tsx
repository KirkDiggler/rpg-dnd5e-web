import { create } from '@bufbuild/protobuf';
import {
  TableHandResultSchema,
  TableResultSeatSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TableResult } from './TableResult';
import { ANA, BO, DOV, NAMES, RESULT_ANA_WINS } from './tables.test-fixtures';

const show = (result = RESULT_ANA_WINS) =>
  render(
    <TableResult
      result={result}
      viewerMember={ANA}
      memberNames={NAMES}
      dice
      sides={6}
    />
  );

describe('TableResult', () => {
  it("every seat's dice and total show, the winner marked", () => {
    show();
    expect(screen.getByTestId('table-result').textContent).toBe(
      'You win 1 ep 1 sp with a total of 0'
    );
    for (const [id, total] of [
      [DOV, 18],
      [ANA, 0],
      [BO, 14],
    ] as const) {
      const row = screen.getByTestId(`table-result-seat-${id}`);
      expect(row.textContent).toContain(`Total ${total}`);
      expect(within(row).getAllByRole('img')).toHaveLength(5);
    }
    expect(
      within(screen.getByTestId(`table-result-seat-${ANA}`)).queryByText(
        'Winner'
      )
    ).not.toBeNull();
    expect(
      within(screen.getByTestId(`table-result-seat-${DOV}`)).queryByText(
        'Winner'
      )
    ).toBeNull();
  });

  it('a seat with no kept dice says so', () => {
    show(
      create(TableHandResultSchema, {
        ...RESULT_ANA_WINS,
        seats: [create(TableResultSeatSchema, { memberId: BO })],
      })
    );
    expect(screen.getByTestId(`table-result-seat-${BO}`).textContent).toContain(
      'no dice kept'
    );
  });
});

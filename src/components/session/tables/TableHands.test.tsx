import { create } from '@bufbuild/protobuf';
import {
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TableHands, type TableHandsProps } from './TableHands';
import {
  ANA,
  NAMES,
  RESULT_ANA_WINS,
  RESULT_BO_WINS,
  RESULT_VOIDED,
} from './tables.test-fixtures';

const TABLE = 'mess-hall-table';
const step = (kind: TableStepKind) =>
  create(TableStepActSchema, { kind, seatMemberId: ANA });

function mount(
  over: Partial<TableHandsProps> = {},
  hands: TableHandsProps['source']['hands'] = () => [
    RESULT_ANA_WINS,
    RESULT_BO_WINS,
  ]
) {
  const read = vi.fn().mockResolvedValue(undefined);
  const props: TableHandsProps = {
    tableId: TABLE,
    source: { hands, read, error: null },
    viewerMember: ANA,
    memberNames: NAMES,
    sides: 6,
    playing: null,
    behind: false,
    ...over,
  };
  const view = render(<TableHands {...props} />);
  return { read, view, props };
}
const open = () => {
  const d = screen.getByTestId('table-hands') as HTMLDetailsElement;
  d.open = true;
  fireEvent(d, new Event('toggle'));
};

describe('TableHands', () => {
  it('opening reads the hands, newest first', () => {
    const { read } = mount();
    expect(read).not.toHaveBeenCalled();
    open();
    expect(read).toHaveBeenCalledOnce();
    const rows = screen.getAllByTestId(/^table-hand-\d+$/);
    expect(rows[0]!.textContent).toContain(
      'Hand 3 · You · total 0 · pot 1 ep 1 sp'
    );
    expect(rows[1]!.textContent).toContain(
      'Hand 2 · Bo · total 3 · pot 1 ep 1 sp'
    );
  });

  it("a row opens to every seat's dice and total", () => {
    mount();
    const row = screen.getByTestId('table-hand-3');
    expect(within(row).getAllByRole('img')).toHaveLength(15);
    expect(row.textContent).toContain('Total 18');
    expect(row.textContent).toContain('Winner');
  });

  it('a voided hand says so', () => {
    mount({}, () => [RESULT_VOIDED]);
    const row = screen.getByTestId('table-hand-5');
    expect(row.textContent).toContain('Hand 5 · no one · pot 1 ep 1 sp');
    expect(row.textContent).toContain('No one took the pot');
  });

  it('no hands yet says so', () => {
    mount({}, () => []);
    expect(screen.getByText('No hands finished yet this sitting')).toBeTruthy();
  });

  it('a failed read says so and shows no stale list', () => {
    mount({
      source: { hands: () => null, read: vi.fn(), error: new Error('boom') },
    });
    expect(screen.getByRole('alert').textContent).toBe(
      'Could not read the hands: boom'
    );
    expect(screen.queryByTestId('table-hand-3')).toBeNull();
  });

  it('reads again once a settled step has played and the queue is empty, while open', () => {
    const { read, view, props } = mount();
    open();
    read.mockClear();
    view.rerender(
      <TableHands {...props} playing={step(TableStepKind.SETTLED)} behind />
    );
    expect(read).not.toHaveBeenCalled();
    view.rerender(
      <TableHands
        {...props}
        playing={step(TableStepKind.BUTTON)}
        behind={false}
      />
    );
    expect(read).toHaveBeenCalledOnce();
  });

  it('does not read after a settle while closed', () => {
    const { read, view, props } = mount();
    view.rerender(
      <TableHands
        {...props}
        playing={step(TableStepKind.VOIDED)}
        behind={false}
      />
    );
    expect(read).not.toHaveBeenCalled();
  });
});

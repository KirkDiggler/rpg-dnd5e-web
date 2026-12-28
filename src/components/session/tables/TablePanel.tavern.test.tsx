import { tagStepActId } from '@/api/useTables';
import { create } from '@bufbuild/protobuf';
import {
  TableStepKind as K,
  TableStepActSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TablePanel } from './TablePanel';
import {
  ANA,
  ANA_ACTIVE,
  BETWEEN_HANDS_WITH_RESULT,
  BO,
  BO_UNDER_CUP,
  NAMES,
} from './tables.test-fixtures';
afterEach(cleanup);
const props = {
  table: ANA_ACTIVE,
  viewerMember: ANA,
  memberNames: NAMES,
  playing: null,
  busy: false,
  tavern: true,
  onMove: vi.fn(),
};
function step(id: string, kind: K, faces: number[], kept: number[] = []) {
  return tagStepActId(
    create(TableStepActSchema, {
      kind,
      table: ANA_ACTIVE,
      tableId: ANA_ACTIVE.id,
      seatMemberId: ANA,
      faces,
      kept,
      total: 37,
    }),
    id
  );
}
const history = () =>
  within(screen.getByRole('region', { name: 'Hand history' }));
it('uses the ordered table seats, not turn order, and keeps another cup private', () => {
  const table = {
    ...BO_UNDER_CUP,
    hand: {
      ...BO_UNDER_CUP.hand!,
      seats: BO_UNDER_CUP.hand!.seats.map((s) =>
        s.memberId === BO ? { ...s, rolled: [6, 6, 6] } : s
      ),
    },
  };
  render(
    <TablePanel
      {...props}
      table={table}
      playing={step('r', K.ROLLED, [5, 1, 6, 2])}
    />
  );
  const board = within(screen.getByRole('region', { name: 'Felt table' }));
  expect(board.getByLabelText('Closed cup')).toBeTruthy();
  expect(board.getAllByRole('group')[0].textContent).toContain('You');
  expect(board.getAllByRole('group')[1].textContent).toContain(NAMES.get(BO));
  expect(board.getAllByLabelText('Open seat')).toHaveLength(1);
  expect(history().queryAllByRole('button')).toHaveLength(0);
  expect(screen.queryAllByLabelText('Die showing 6')).toHaveLength(0);
});
it('does not record a SHOWN step while the supplied seat still has its cup down', () => {
  const inconsistent = {
    ...step('hidden', K.SHOWN, [6, 6, 6]),
    seatMemberId: BO,
    table: BO_UNDER_CUP,
  };
  render(
    <TablePanel
      {...props}
      table={BO_UNDER_CUP}
      playing={null}
      caughtUp={[inconsistent]}
    />
  );
  expect(history().queryAllByRole('button')).toHaveLength(0);
});
it('pairs a keep with its own seat when two cups are shown before either keep', () => {
  const first = step('shown-a', K.SHOWN, [5, 1, 6, 2]);
  const second = {
    ...step('shown-b', K.SHOWN, [4, 3, 6, 1, 5]),
    seatMemberId: BO,
  };
  const kept = step('kept-a', K.KEPT, [2], [3, 2]);
  render(<TablePanel {...props} caughtUp={[first, second, kept]} />);
  const [bob, ana] = history().getAllByRole('button');
  expect(within(ana).getByText('37')).toBeTruthy();
  expect(
    within(ana)
      .getByLabelText('Kept this cup')
      .querySelector('[role=img]')
      ?.getAttribute('aria-label')
  ).toBe('Die showing 2');
  expect(within(bob).getByText('…')).toBeTruthy();
});
it('groups supplied public faces, not private ROLLED, once through catch-up, compact and settlement', () => {
  const shown = step('a', K.SHOWN, [5, 1, 5, 2]);
  const kept = step('b', K.KEPT, [5, 2], [3, 5, 2]);
  const caughtUp = [step('secret', K.ROLLED, [4, 4, 4, 4]), shown, kept];
  const view = render(
    <TablePanel
      {...props}
      caughtUp={caughtUp}
      playing={step('a', K.SHOWN, [5, 1, 5, 2])}
    />
  );
  const rows = history().getAllByRole('button');
  expect(rows).toHaveLength(1);
  expect(rows[0].textContent).toContain('37');
  expect(
    within(rows[0])
      .getAllByRole('img')
      .map((i) => i.getAttribute('aria-label'))
  ).toEqual([3, 5, 2, 1, 5].map((v) => `Die showing ${v}`));
  fireEvent.click(screen.getByRole('button', { name: 'Compact' }));
  expect(screen.queryByRole('region', { name: 'Felt table' })).toBeNull();
  fireEvent.click(history().getAllByRole('button')[0]);
  expect(history().getByText('Shown · 5 · 1 · 5 · 2')).toBeTruthy();
  expect(props.onMove).not.toHaveBeenCalled();
  view.rerender(<TablePanel {...props} table={BETWEEN_HANDS_WITH_RESULT} />);
  expect(history().getAllByRole('button')).toHaveLength(1);
  view.rerender(
    <TablePanel
      {...props}
      table={{ ...ANA_ACTIVE, handsPlayed: 3 }}
      caughtUp={caughtUp}
    />
  );
  expect(history().queryAllByRole('button')).toHaveLength(0);
});
it('keeps final dice and winner on the felt only after settlement is released', () => {
  const view = render(
    <TablePanel {...props} table={BETWEEN_HANDS_WITH_RESULT} behind />
  );
  const board = () =>
    within(screen.getByRole('region', { name: 'Felt table' }));
  expect(board().queryByLabelText('Winner')).toBeNull();
  expect(board().queryAllByRole('img')).toHaveLength(0);
  view.rerender(<TablePanel {...props} table={BETWEEN_HANDS_WITH_RESULT} />);
  expect(board().getByLabelText('Winner')).toBeTruthy();
  expect(board().getAllByRole('img', { name: /Die showing/ })).toHaveLength(15);
});
it('keeps unsupported pools in the original panel', () => {
  const table = {
    ...ANA_ACTIVE,
    game: { ...ANA_ACTIVE.game!, sides: 7, dice: 3 },
  };
  render(<TablePanel {...props} table={table} />);
  expect(screen.queryByRole('region', { name: 'Felt table' })).toBeNull();
  expect(screen.getAllByRole('button', { name: /Die showing/ })).toHaveLength(
    4
  );
});
it.each([
  [5, 6],
  [7, 8],
])('seats %i players on %i edges with the configured d8s', (players, edges) => {
  const table = {
    ...ANA_ACTIVE,
    game: { ...ANA_ACTIVE.game!, sides: 8, dice: 3 },
    seats: [
      ...ANA_ACTIVE.seats,
      ...Array.from({ length: players - 3 }, (_, i) => ({
        ...ANA_ACTIVE.seats[0],
        memberId: `other${i}`,
      })),
    ],
  };
  render(<TablePanel {...props} table={table} />);
  const board = within(screen.getByRole('region', { name: 'Felt table' }));
  expect(board.getAllByRole('group')).toHaveLength(players);
  expect(board.getAllByLabelText('Open seat')).toHaveLength(edges - players);
});

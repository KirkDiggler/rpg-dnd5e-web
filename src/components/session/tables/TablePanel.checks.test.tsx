import { tagStepActId } from '@/api/useTables';
import { create } from '@bufbuild/protobuf';
import {
  TableStepKind as K,
  RollSchema,
  TableStepActSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TablePanel } from './TablePanel';
import { ANA, ANA_ACTIVE, BO, NAMES } from './tables.test-fixtures';

vi.mock('@/components/ui/dice/playground/TossTray', () => ({
  TossTray: () => <div>Check surface</div>,
}));
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const table = {
  ...ANA_ACTIVE,
  cheats: [
    {
      ...ANA_ACTIVE.cheats[0],
      kind: 'turn',
      name: 'palm',
      skill: 'sleight-of-hand',
    },
  ],
};
const props = {
  table,
  viewerMember: ANA,
  memberNames: NAMES,
  busy: false,
  tavern: true,
  onMove: vi.fn(),
  onShow: vi.fn(),
};
function check(kind: K, id: string, who = ANA) {
  const watch = kind === K.WATCHED;
  const face = watch ? 14 : 10;
  const label = watch ? 'Perception' : 'Sleight of Hand';
  return tagStepActId(
    create(TableStepActSchema, {
      tableId: table.id,
      table,
      seatMemberId: who,
      kind,
      fromFace: 6,
      toFace: 3,
      roll: create(RollSchema, {
        expression: watch ? '1d20+1' : '1d20+2',
        dice: [face],
        total: watch ? 15 : 12,
        modifiers: [{ source: label, value: watch ? 1 : 2 }],
        terms: [
          {
            dieSize: 20,
            count: 1,
            rolled: [face],
            faces: [face],
            sourceName: label,
            sourceId: who,
          },
        ],
      }),
    }),
    id
  );
}
const drawer = () => within(screen.getByRole('group', { name: 'Table rolls' }));
it('shows only a personal check, withholding the written total until settlement, with no invented verdict', async () => {
  const view = render(
    <StrictMode>
      <TablePanel {...props} playing={check(K.WATCHED, 'a')} />
    </StrictMode>
  );
  expect(screen.queryByText(/Perception 15/)).toBeNull();
  expect(drawer().getByText('Perception')).toBeTruthy();
  view.rerender(
    <StrictMode>
      <TablePanel {...props} playing={check(K.WATCHED, 'a')} />
    </StrictMode>
  );
  expect(screen.queryByText(/Perception 15/)).toBeNull();
  await drawer().findByText('15', {}, { timeout: 4000 });
  expect(screen.getByTestId('table-private').textContent).toContain(
    'Perception 15'
  );
  expect(drawer().queryByText(/✓|✕|failure|success|cheat/i)).toBeNull();
  view.rerender(
    <StrictMode>
      <TablePanel {...props} playing={check(K.WATCHED, 'a')} />
    </StrictMode>
  );
  expect(drawer().getAllByText('Perception')).toHaveLength(1);
  fireEvent.click(drawer().getByRole('button', { name: /Watch .*Perception/ }));
  fireEvent.click(drawer().getByRole('button', { name: 'Replay' }));
  expect(props.onMove).not.toHaveBeenCalled();
  expect(props.onShow).not.toHaveBeenCalled();
  view.rerender(
    <StrictMode>
      <TablePanel {...props} playing={null} viewerMember={BO} />
    </StrictMode>
  );
  expect(screen.queryByRole('group', { name: 'Table rolls' })).toBeNull();
  expect(screen.queryByText(/Perception 15/)).toBeNull();
});
it('finishes consecutive checks in order without delaying public table actions', async () => {
  const view = render(
    <TablePanel {...props} playing={check(K.WATCHED, 'first')} />
  );
  view.rerender(<TablePanel {...props} playing={check(K.TURNED, 'second')} />);
  expect(drawer().getByText('Perception')).toBeTruthy();
  expect(drawer().queryByText('Sleight of Hand')).toBeNull();
  expect(screen.queryByText(/Sleight of Hand 12/)).toBeNull();
  fireEvent.click(drawer().getByRole('button', { name: /Watch .*Perception/ }));
  fireEvent.click(drawer().getByRole('button', { name: 'Skip animation' }));
  await drawer().findByText('Sleight of Hand');
  await drawer().findByText('12');
  expect(drawer().getByText('15')).toBeTruthy();
  expect(props.onMove).not.toHaveBeenCalled();
});
it('never animates catch-up, private face lists, passive comparisons or another human’s private step', async () => {
  const old = check(K.WATCHED, 'old');
  const view = render(
    <TablePanel {...props} playing={null} caughtUp={[old]} />
  );
  expect(screen.getByTestId('table-private').textContent).toContain(
    'Perception 15'
  );
  for (const playing of [
    check(K.WATCHED, 'old'),
    check(K.COMPARED, 'c'),
    check(K.SPOTTED, 's'),
    check(K.ROLLED, 'r'),
    check(K.WATCHED, 'other', 'someone'),
    { ...check(K.TURNED, 'none'), roll: undefined },
  ]) {
    view.rerender(<TablePanel {...props} playing={playing} />);
    expect(screen.queryByRole('group', { name: 'Table rolls' })).toBeNull();
  }
});
it('draws an explicitly delivered NPC skill roll without inventing an opposed result', async () => {
  render(<TablePanel {...props} playing={check(K.TURNED, 'disclosed', BO)} />);
  expect(drawer().getByText(NAMES.get(BO)!)).toBeTruthy();
  await drawer().findByText('12');
  expect(drawer().queryByText(/Perception|✓|✕/)).toBeNull();
});

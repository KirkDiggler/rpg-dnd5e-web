import { create } from '@bufbuild/protobuf';
import { TableStepKind } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  TableMoveSend,
  TableOffersSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import '@testing-library/jest-dom/vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TableThrow } from '../../components/session/tables/TableThrow';
import { LadysFavor } from './LadysFavor';
import { recording } from './recording';
it('runs the recorded 5d6 hand through the production panel with panel=1', () => {
  const url = window.location.href;
  try {
    window.history.replaceState({}, '', '?concept=ladys-favor&panel=1');
    render(<LadysFavor />);
    fireEvent.click(screen.getByRole('button', { name: 'Roll' }));
    expect(screen.getAllByRole('button', { name: /Die showing/ })).toHaveLength(
      5
    );
    for (const die of screen.getAllByRole('button', { name: 'Die showing 3' }))
      fireEvent.click(die);
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll' }));
    expect(screen.getAllByRole('button', { name: /Die showing/ })).toHaveLength(
      3
    );
  } finally {
    window.history.replaceState({}, '', url);
  }
});
const tray = vi.hoisted(() => vi.fn());
vi.mock('../../components/ui/dice/playground/TossTray', () => ({
  TossTray: (props: unknown) => {
    tray(props);
    return null;
  },
}));
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  tray.mockReset();
});
const click = (name: RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
it('chooses equal faces by distinct indices, clears stale picks and never grants authority from a step', async () => {
  const onMove = vi.fn();
  const { step, answer } = recording(0, true);
  const show = (seq: number, offers = answer.offers) => (
    <TableThrow
      step={step}
      viewer="ana"
      answer={{ ...answer, seq, offers }}
      onMove={onMove}
    />
  );
  const ui = render(show(1));
  const threes = await screen.findAllByRole('button', {
    name: 'Die showing 3',
  });
  expect(threes).toHaveLength(2);
  fireEvent.click(threes[1]);
  expect(threes[0].getAttribute('aria-pressed')).toBe('false');
  expect(threes[1].getAttribute('aria-pressed')).toBe('true');
  expect(onMove).not.toHaveBeenCalled();
  ui.rerender(show(2, create(TableOffersSchema, {})));
  expect(screen.queryByRole('button', { name: /Keep/ })).toBeNull();
  expect(tray.mock.lastCall?.[0].selection).toBeUndefined();
  ui.rerender(
    show(
      3,
      create(TableOffersSchema, {
        moves: [{ sends: TableMoveSend.KEEP, atLeast: 2 }],
      })
    )
  );
  expect(screen.getByRole('button', { name: /Keep/ })).toBeDisabled();
  fireEvent.click(screen.getAllByRole('button', { name: 'Die showing 3' })[1]);
  expect(screen.getByRole('button', { name: /Keep/ })).toBeDisabled();
  fireEvent.click(screen.getAllByRole('button', { name: 'Die showing 3' })[0]);
  click(/Keep/);
  expect(onMove).toHaveBeenCalledExactlyOnceWith({
    case: 'keep',
    value: { picks: [0, 3] },
  });
});
it('never lets a spectator roll, select or send a move from replay', async () => {
  const onMove = vi.fn();
  const { step } = recording(0, false, { seat: 'guard-a', turn: 0 });
  const { answer } = recording(0, true);
  render(
    <TableThrow viewer="ana" step={step} answer={answer} onMove={onMove} />
  );
  const replay = await screen.findByRole('button', { name: 'Replay' });
  await waitFor(() => expect(replay).toBeEnabled());
  fireEvent.click(replay);
  await waitFor(() => expect(replay).toBeEnabled());
  expect(
    screen.queryByRole('button', { name: /Keep|Roll|Die showing/ })
  ).toBeNull();
  expect(tray.mock.lastCall?.[0].selection).toBeUndefined();
  expect(onMove).not.toHaveBeenCalled();
});
it('does not expose a private roll to another seat', () => {
  const { step, answer } = recording(0, true);
  expect(step.kind).toBe(TableStepKind.ROLLED);
  render(
    <TableThrow viewer="guard-b" step={step} answer={answer} onMove={vi.fn()} />
  );
  expect(screen.queryByText(/Roll to begin/)).toBeNull();
  expect(
    screen.queryByRole('button', { name: /Keep|Roll|Die showing/ })
  ).toBeNull();
  expect(tray.mock.lastCall?.[0].playback).toBeUndefined();
});
it('preserves a tentative pick when inspecting another seat and returning', async () => {
  render(<LadysFavor />);
  click(/^Roll/);
  const die = await screen.findByRole('button', { name: 'Die showing 5' });
  fireEvent.click(die);
  click(/Watch Bo/);
  expect(screen.queryByRole('button', { name: /Keep/ })).toBeNull();
  click(/Back to my hand/);
  expect(screen.getByRole('button', { name: 'Die showing 5' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});
it('uses the recorded kept score and rolls just the remaining dice until the payout', async () => {
  render(<LadysFavor />);
  click(/^Roll/);
  const threes = await screen.findAllByRole('button', {
    name: 'Die showing 3',
  });
  threes.forEach((die) => fireEvent.click(die));
  click(/Keep/);
  expect(screen.getByLabelText('Your score').textContent).toBe('0');
  click(/^Roll/);
  await waitFor(() =>
    expect(screen.getAllByRole('button', { name: /Die showing/ })).toHaveLength(
      3
    )
  );
  expect(
    tray.mock.lastCall?.[0].previous[0].rolls.map(
      (d: { value: number }) => d.value
    )
  ).toEqual([3, 3]);
  screen
    .getAllByRole('button', { name: /Die showing/ })
    .forEach((die) => fireEvent.click(die));
  click(/Keep/);
  expect(screen.getByLabelText('Your score').textContent).toBe('4');
  expect(screen.getByText(/Bo takes/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Roll/ })).toBeNull();
});

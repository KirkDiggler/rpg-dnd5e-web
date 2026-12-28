import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TavernTable } from './TavernTable';
import { opening, snapshot } from './tavernHand';
vi.mock('@/components/ui/dice/playground/TossTray', () => ({
  TossTray: () => <div data-testid="meshes" />,
}));
afterEach(cleanup);
const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));
it('projects a closed cup without private faces, picks, offers or the next outcome', () => {
  const hand = { ...opening, phase: 'cupped' as const, picks: [0, 3] };
  const owner = snapshot(hand, 'ana');
  const witness = snapshot(hand, 'guard-a');
  expect(owner.seat.rolled).toEqual([3, 1, 5, 3, 2]);
  expect(witness.seat.rolled).toEqual([]);
  expect(witness.step.faces).toEqual([]);
  expect(witness.picks).toEqual([]);
  expect(witness.offers.moves).toEqual([]);
  expect(witness.history.some((h) => h.id === 'ana')).toBe(false);
  expect(witness).not.toHaveProperty('reply');
});
it('keeps seat order relative to the viewer and reveals the same dice without a fresh throw', () => {
  render(<TavernTable />);
  click('8 seats');
  expect(screen.getAllByLabelText('Open seat')).toHaveLength(5);
  click('Roll');
  click('Watch as Bo');
  expect(screen.queryByTestId('meshes')).toBeNull();
  expect(screen.getByText('Cup down')).toBeTruthy();
  expect(
    within(screen.getByRole('region', { name: 'Table' })).queryByRole(
      'button',
      { name: /^Die showing/ }
    )
  ).toBeNull();
  click('Advance to Show');
  expect(screen.getByTestId('meshes')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
  click('Play as Ana');
  const twins = screen.getAllByRole('button', { name: 'Die showing 3' });
  twins.forEach((t) => fireEvent.click(t));
  click('Keep');
  click('Compact');
  const history = within(screen.getByRole('region', { name: 'Hand history' }));
  expect(history.getByText('Ana')).toBeTruthy();
  expect(history.getAllByLabelText('Die showing 5').length).toBeGreaterThan(0);
  click('Roll');
  expect(history.getByText('Ana')).toBeTruthy();
  click('Show');
  expect(history.getAllByText('Ana')).toHaveLength(2);
});

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TableDiceDrawer } from '../../components/ui/dice/playground/TableDiceDrawer';
import { hudRolls } from './hudRolls';

vi.mock('../../components/ui/dice/playground/TossTray', () => ({
  TossTray: () => <div>3D tray</div>,
}));
afterEach(cleanup);
it('shows closed results and retains the same throw across toggles', () => {
  const onRoll = vi.fn();
  render(
    <TableDiceDrawer
      playback={{
        start: 0,
        duration: 0,
        rolls: [{ sides: 20, value: 14, frames: [] }],
      }}
      busy={false}
      error={false}
      onRoll={onRoll}
    />
  );
  expect(screen.getByText('14')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Open dice tray' }));
  expect(screen.getByText('3D tray')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Close dice tray' }));
  expect(screen.getByText('14')).toBeTruthy();
  expect(onRoll).not.toHaveBeenCalled();
});
it('reads attack, damage, save and reroll terms from generated session acts', () => {
  expect(hudRolls.map((r) => r.act.body.case)).toEqual([
    'attack',
    'attack',
    'save',
    'attack',
  ]);
  expect(hudRolls.map((r) => r.plan.dice.map((d) => d.sides))).toEqual([
    [20, 20, 4],
    [8],
    [20],
    [6, 6, 4],
  ]);
  expect(hudRolls[3].plan.rerolls[0]).toMatchObject({
    before: 2,
    after: 1,
    label: 'Great Weapon Fighting',
  });
});

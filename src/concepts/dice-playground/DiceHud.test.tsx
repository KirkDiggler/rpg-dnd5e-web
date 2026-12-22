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
it('identifies contributed dice in the closed and expanded results', () => {
  const [first, second, bonus] = hudRolls[0].plan.dice;
  expect(first.presentation?.appearance).toEqual(
    second.presentation?.appearance
  );
  expect(bonus.presentation?.appearance).not.toEqual(
    first.presentation?.appearance
  );
  expect(hudRolls[4].plan.dice[0].presentation?.appearance).not.toEqual(
    first.presentation?.appearance
  );
  render(
    <TableDiceDrawer
      playback={{
        start: 0,
        duration: 0,
        rolls: [
          { sides: 4, value: 4, frames: [], presentation: bonus.presentation },
        ],
      }}
      busy={false}
      error={false}
      onRoll={vi.fn()}
    />
  );
  expect(screen.getByTitle(/Bless · Mira/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Open dice tray' }));
  expect(screen.getByTitle(/Bless · Mira/)).toBeTruthy();
});

it('reads attack, damage, save and reroll terms from generated session acts', () => {
  expect(hudRolls.map((r) => r.act.body.case)).toEqual([
    'attack',
    'attack',
    'save',
    'attack',
    'attack',
    'attack',
  ]);
  expect(hudRolls.map((r) => r.plan.dice.map((d) => d.sides))).toEqual([
    [20, 20, 4],
    [8],
    [20],
    [6, 6, 4],
    [20],
    [20, 4],
  ]);
  expect(hudRolls[3].plan.rerolls[0]).toMatchObject({
    before: 2,
    after: 1,
    label: 'Great Weapon Fighting',
  });
});

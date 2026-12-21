import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { fixtureBeats, tableActs } from './hudRolls';
import { RollStack } from './RollStack';

const prepare = vi.hoisted(() => vi.fn());
vi.mock(
  '../../components/ui/dice/playground/recorded',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('../../components/ui/dice/playground/recorded')
    >()),
    recordedThrow: prepare,
  })
);
vi.mock('../../components/ui/dice/playground/TossTray', () => ({
  TossTray: () => <div>3D surface</div>,
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  prepare.mockReset();
});

it('takes delivered actor identity, ordered components and exact totals, not a contributing die owner', () => {
  expect(fixtureBeats(tableActs, 'catchup')).toEqual([]);
  const beats = fixtureBeats(tableActs, 'live');
  expect(beats.map((b) => [b.roller, b.label, b.total])).toEqual([
    ['aldric', 'Attack', 19],
    ['aldric', 'Damage', 6],
    ['mira', 'Dexterity save', 14],
    ['archer', 'Attack', 18],
    ['archer', 'Damage', 4],
    ['aldric', 'Attack', 19],
    ['aldric', 'Damage', 9],
  ]);
  expect(beats[0].plan?.dice[2].presentation?.owner).toBe('Mira');
  expect(beats[6].plan?.rerolls[0].before).toBe(2);
});

it('keeps a supplied total when there are no recorded faces to animate', () => {
  const [save] = fixtureBeats([tableActs[1]], 'live');
  render(<RollStack incoming={[{ ...save, plan: undefined, total: 23 }]} />);
  expect(screen.getByText('23')).toBeTruthy();
  expect(screen.getByText('No trace')).toBeTruthy();
  expect(prepare).not.toHaveBeenCalled();
});

it('keeps the open 3D view for the next individual fixture', () => {
  const ui = render(<RollStack incoming={[]} />);
  fireEvent.click(screen.getByRole('button', { name: /Watch Aldric/ }));
  ui.rerender(<RollStack incoming={fixtureBeats([tableActs[1]], 'live')} />);
  expect(screen.getByRole('region', { name: 'Mira dice tray' })).toBeTruthy();
});

it('runs independent queues, follows the chosen roller and replays without generating another throw', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  prepare.mockImplementation(async (plan) => ({
    rolls: plan.dice.map((die: object) => ({ ...die, frames: [{}, {}] })),
  }));
  const beats = fixtureBeats(tableActs, 'live');
  const view = render(<RollStack incoming={beats.slice(0, 3)} />);
  const tick = async (ms: number) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  };
  await tick(5);
  expect(prepare).toHaveBeenCalledTimes(2);
  const open = (name: RegExp) =>
    fireEvent.click(screen.getByRole('button', { name }));
  open(/Watch Mira/);
  view.rerender(<RollStack incoming={beats.slice(3, 5)} />);
  await tick(100);
  expect(screen.getByRole('region', { name: 'Mira dice tray' })).toBeTruthy();
  expect(screen.getByText('14', { selector: 'strong' })).toBeTruthy();
  open(/Replay/);
  expect(prepare).toHaveBeenCalledTimes(3);
  open(/Watch Aldric/);
  const surface = screen.getByText('3D surface');
  await tick(2000);
  expect(screen.getByText('3D surface')).toBe(surface);
  await tick(5);
  await tick(100);
  expect(
    screen.getByRole('region', { name: 'Aldric dice tray' }).textContent
  ).toContain('Damage');
  expect(prepare).toHaveBeenCalledTimes(5);
  await tick(30000);
  expect(screen.queryByText('Mira')).toBeNull();
  expect(screen.getByRole('region', { name: 'Aldric dice tray' })).toBeTruthy();
});

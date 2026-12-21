import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TableDiceDrawer } from './TableDiceDrawer';
import type { Playback } from './TossTray';
import { fps } from './toss';
vi.mock('./TossTray', () => ({ TossTray: () => null }));

const roll: Playback = {
  start: 0,
  duration: 3000,
  rolls: [
    { sides: 6, value: 1, frames: [] },
    { sides: 4, value: 3, frames: [] },
  ],
  cues: [
    {
      index: 0,
      start: fps,
      lift: 2 * fps,
      end: 3 * fps,
      before: 2,
      after: 1,
      label: 'Great Weapon Fighting',
    },
  ],
};
function drawer(playback: Playback) {
  return (
    <TableDiceDrawer
      playback={playback}
      busy={false}
      error={false}
      onRoll={() => {}}
      label="Damage"
    />
  );
}
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it('reveals the original face, then lifts only the rerolled die on the tray clock', () => {
  vi.useFakeTimers();
  render(drawer(roll));
  const face = (name: string) => screen.getByRole('img', { name });
  expect(face('d6 rolling')).toBeTruthy();
  expect(screen.queryByText('1')).toBeNull();
  act(() => vi.advanceTimersByTime(1000));
  expect(face('d6: 2')).toBeTruthy();
  expect(screen.getByText('Great Weapon Fighting')).toBeTruthy();
  act(() => vi.advanceTimersByTime(1000));
  expect(face('d6 rolling')).toBeTruthy();
  expect(face('d4: 3')).toBeTruthy();
  expect(screen.queryByText('1')).toBeNull();
  act(() => vi.advanceTimersByTime(1000));
  expect(face('d6: 2 → 1')).toBeTruthy();
  expect(screen.getByText('Damage')).toBeTruthy();
});
it('seeks into the hop when closing the drawer mid-reroll', () => {
  vi.useFakeTimers();
  render(drawer(roll));
  fireEvent.click(screen.getByRole('button', { name: 'Open dice tray' }));
  act(() => vi.advanceTimersByTime(2500));
  fireEvent.click(screen.getByRole('button', { name: 'Close dice tray' }));
  expect(screen.getByRole('img', { name: 'd6 rolling' })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'd4: 3' })).toBeTruthy();
  act(() => vi.advanceTimersByTime(500));
  expect(screen.getByRole('img', { name: 'd6: 2 → 1' })).toBeTruthy();
});

it('shows history immediately with reduced motion and marks discarded dice', () => {
  render(drawer({ ...roll, duration: 0, kept: [true, false] }));
  expect(screen.getByRole('img', { name: 'd6: 2 → 1' })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'd4: 3 discarded' })).toBeTruthy();
});

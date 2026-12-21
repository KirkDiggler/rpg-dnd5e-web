import { create } from '@bufbuild/protobuf';
import { RollSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { liveRollPlan } from '../liveRollPlan';
import { recordedThrow } from './recorded';
import { TableDiceDrawer } from './TableDiceDrawer';
import { fps } from './toss';
import type { Playback } from './TossTray';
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

it('preserves a subtractive term through real playback without attributing an unknown source to the roller', async () => {
  const plan = liveRollPlan({
    experienceId: 'swing',
    rollId: 'attack',
    id: 'bane',
    roller: { id: 'aldric', name: 'Aldric' },
    label: 'Attack',
    kind: 'attack',
    total: 12,
    rolls: [
      create(RollSchema, {
        terms: [
          { dieSize: 20, count: 1, faces: [15] },
          {
            dieSize: 4,
            count: 1,
            faces: [3],
            subtract: true,
            sourceName: 'Bane',
          },
        ],
      }),
    ],
  });
  let seed = 47;
  const result = await recordedThrow(
    plan,
    () => (seed = (seed * 16807) % 2147483647) / 2147483647
  );
  render(drawer({ ...result, start: 0, duration: 0 }));
  expect(
    screen.getByRole('img', { name: 'minus d4: 3 · Bane' }).textContent
  ).toBe('−3');
  expect(result.rolls[1].presentation?.appearance).toBeUndefined();
  fireEvent.click(screen.getByRole('button', { name: 'Open dice tray' }));
  expect(screen.getByRole('status').textContent).toBe('d20 15 − d4 3');
});

it('shows history immediately with reduced motion and marks discarded dice', () => {
  render(drawer({ ...roll, duration: 0, kept: [true, false] }));
  expect(screen.getByRole('img', { name: 'd6: 2 → 1' })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'd4: 3 discarded' })).toBeTruthy();
});

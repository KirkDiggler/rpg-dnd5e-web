import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { TableDiceDrawer } from '../../components/ui/dice/playground/TableDiceDrawer';
import { hudRolls } from './hudRolls';

vi.mock('../../components/ui/dice/playground/TossTray', () => ({
  TossTray: () => <div>3D tray</div>,
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  recorded.mockClear();
  window.history.replaceState({}, '', '/');
});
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

vi.mock('../organized-hud/OrganizedHudConcept', () => ({
  OrganizedHudConcept: ({
    turnAccessory,
  }: {
    turnAccessory: React.ReactNode;
  }) => <div>{turnAccessory}</div>,
}));
const recorded = vi.hoisted(() => vi.fn());
vi.mock('../../components/ui/dice/playground/recorded', async (original) => ({
  ...(await original<
    typeof import('../../components/ui/dice/playground/recorded')
  >()),
  recordedThrow: async (
    plan: import('../../components/ui/dice/playground/recorded').RollPlan
  ) => (
    recorded(plan),
    {
      rolls: plan.dice.map((die) => ({
        ...die,
        value: die.value,
        frames: Array(61).fill({}),
      })),
      cues: [],
    }
  ),
}));

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

it.each(['keep', 'spend', 'miss'] as const)(
  'runs the real released fixture: %s',
  async (path) => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    window.history.replaceState({}, '', '/?preview=1&released=1');
    const { default: DiceHud } = await import('./DiceHud');
    render(
      <React.StrictMode>
        <DiceHud />
      </React.StrictMode>
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: path === 'miss' ? 'Miss' : 'Inspiration',
      })
    );
    expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Spend' })).toBeNull();
    await advance(1);
    await advance(2000);
    if (path === 'miss') {
      expect(screen.getByRole('status').textContent).toContain('Miss');
      expect(screen.queryByText('11')).toBeNull();
    } else {
      expect(screen.getByText('20')).toBeTruthy();
      fireEvent.click(
        screen.getByRole('button', { name: path === 'keep' ? 'Keep' : 'Spend' })
      );
      expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Spend' })).toBeNull();
      await advance(1);
      if (path === 'spend') {
        expect(screen.getByText('20')).toBeTruthy();
        expect(screen.queryByText('26')).toBeNull();
        await advance(2000);
        expect(screen.getByText('26')).toBeTruthy();
        await advance(1);
      } else {
        expect(screen.queryByText('26')).toBeNull();
      }
      await advance(2000);
      expect(screen.getByText('11')).toBeTruthy();
    }
    expect(recorded.mock.calls.map(([plan]) => plan.dice[0].sides)).toEqual(
      path === 'miss' ? [20] : path === 'keep' ? [20, 8] : [20, 6, 8]
    );
  }
);

import type { LiveThrow } from '@/playback/liveDice';
import { create } from '@bufbuild/protobuf';
import { RollSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RECENT_IDENTITY_SAMPLES } from '../../../concepts/desktop-hotbar/recentStoryFixtures';
import { JustHappenedPreview } from '../../session/combat-experience/JustHappenedPreview';
import { RollHistoryProvider } from '../../session/combat-experience/RollHistoryProvider';
import { LiveDiceDrawer } from './LiveDiceDrawer';
import type { RollPlan } from './playground/recorded';
import { fps } from './playground/toss';
import { RollHistoryContext } from './RollHistoryContext';

const prepare = vi.hoisted(() => vi.fn());
vi.mock('./playground/recorded', async (original) => ({
  ...(await original<typeof import('./playground/recorded')>()),
  recordedThrow: prepare,
}));
const surface = vi.hoisted(() => vi.fn());
vi.mock('./playground/TossTray', () => ({
  TossTray: (props: { previous?: unknown[] }) => {
    surface(props);
    return <div>3D</div>;
  },
}));
function cue(id = 'a', name = 'Mira'): LiveThrow {
  return {
    id,
    experienceId: `entry-${id}`,
    rollId: 'damage',
    roller: { id: name, name },
    kind: 'damage',
    label: 'Damage',
    total: 47,
    finish: vi.fn(),
    rolls: [
      create(RollSchema, {
        terms: [
          {
            dieSize: 6,
            count: 1,
            faces: [6],
            rolled: [1],
            rerolls: [
              { dieIndex: 0, before: 1, after: 6, sourceName: 'Style' },
            ],
          },
        ],
      }),
      create(RollSchema, {
        terms: [
          {
            dieSize: 4,
            count: 1,
            faces: [3],
            sourceName: 'Bless',
            sourceId: 'other',
          },
        ],
        modifiers: [{ source: 'Bonus', value: 5 }],
      }),
    ],
  };
}
function animate(plan: RollPlan) {
  return {
    rolls: plan.dice.map((d, i) => ({
      ...d,
      value: i === 0 ? 6 : 3,
      frames: Array(2 * fps + 1).fill({}),
    })),
    cues: [{ ...plan.rerolls[0], start: fps, lift: fps * 1.5, end: fps * 2 }],
  };
}
const tick = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
const click = (name: RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
const view = (...active: LiveThrow[]) => (
  <StrictMode>
    <LiveDiceDrawer
      active={active}
      openExperienceIds={new Set(active.map((t) => t.experienceId))}
    />
  </StrictMode>
);
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  prepare.mockImplementation(async (plan: RollPlan) => animate(plan));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  prepare.mockReset();
  surface.mockReset();
  vi.restoreAllMocks();
});

it('settles at the last reroll, retains the supplied result and replays locally', async () => {
  const a = cue();
  const ui = render(view(a));
  await tick(1000);
  expect(screen.queryByText('47')).toBeNull();
  expect(screen.queryByText('+5')).toBeNull();
  expect(prepare).toHaveBeenCalledTimes(1);
  expect(
    prepare.mock.calls[0][0].dice.map((d: { sides: number }) => d.sides)
  ).toEqual([6, 4]);
  click(/Watch Mira/);
  click(/Collapse Mira/);
  await tick(999);
  expect(a.finish).not.toHaveBeenCalled();
  await tick(1);
  expect(a.finish).toHaveBeenCalledWith('settled');
  ui.rerender(view());
  expect(screen.getByText('47')).toBeTruthy();
  click(/Watch Mira/);
  expect(screen.getByText('+5')).toBeTruthy();
  click(/Replay/);
  await tick(2100);
  expect(prepare).toHaveBeenCalledTimes(1);
  expect(a.finish).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Roll d20')).toBeNull();
});
it('keys independent throws by id through reorder, removal and replacement', async () => {
  const a = cue(),
    b = cue('b', 'Archer'),
    c = cue('c');
  const ui = render(view(a, b));
  await tick(500);
  click(/Watch Mira/);
  ui.rerender(view({ ...b }, { ...a }));
  await tick(100);
  expect(prepare).toHaveBeenCalledTimes(2);
  ui.rerender(view(c, b));
  expect(
    screen
      .getAllByRole('button', { name: /Watch|Collapse/ })[0]
      .getAttribute('aria-label')
  ).toContain('Mira');
  await tick(1400);
  expect(b.finish).toHaveBeenCalledWith('settled');
  expect(a.finish).not.toHaveBeenCalled();
  expect(c.finish).not.toHaveBeenCalled();
  expect(screen.getByRole('region', { name: 'Mira dice tray' })).toBeTruthy();
  ui.unmount();
  await tick(900);
  expect(c.finish).not.toHaveBeenCalled();
});
it('keeps 3D open across rollers without taking over a simultaneous throw or reopening after collapse', async () => {
  const mira = cue(),
    archer = cue('b', 'Archer'),
    next = cue('c', 'Cleric');
  const ui = render(view(mira));
  await tick(10);
  click(/Watch Mira/);
  await tick(2000);
  ui.rerender(view());
  ui.rerender(view(archer));
  await tick(10);
  expect(screen.getByRole('region', { name: 'Archer dice tray' })).toBeTruthy();
  expect(screen.getByText('3D')).toBeTruthy();
  ui.rerender(view(next, archer));
  await tick(10);
  expect(screen.getByRole('region', { name: 'Archer dice tray' })).toBeTruthy();
  click(/Collapse Archer/);
  ui.rerender(view(cue('d', 'Bard')));
  await tick(5);
  expect(screen.queryByRole('region')).toBeNull();
  expect(archer.finish).not.toHaveBeenCalled();
  expect(next.finish).not.toHaveBeenCalled();
  expect(mira.finish).toHaveBeenCalledExactlyOnceWith('settled');
});

it('reports a failing tray once and keeps the supplied result available', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  surface.mockImplementation(() => {
    throw new Error('WebGL unavailable');
  });
  const a = cue();
  render(view(a));
  await tick(10);
  click(/Watch Mira/);
  expect(screen.getByText('No recorded animation')).toBeTruthy();
  expect(screen.getByText('47')).toBeTruthy();
  await tick(2500);
  expect(a.finish).toHaveBeenCalledExactlyOnceWith('unavailable');
});

it('cancels preparation silently when removed', async () => {
  const a = cue();
  let resolve!: (frames: ReturnType<typeof animate>) => void;
  prepare.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    })
  );
  const ui = render(view(a));
  await tick(1);
  ui.rerender(view());
  resolve(animate(prepare.mock.calls[0][0]));
  await tick(3000);
  expect(a.finish).not.toHaveBeenCalled();
  expect(screen.queryByText('Mira')).toBeNull();
});
it('keeps the earlier experience when the same roller cancels a new one', async () => {
  const a = cue(),
    b = cue('next');
  const ui = render(view(a));
  await tick(2100);
  ui.rerender(view(b));
  await tick(500);
  ui.rerender(view());
  await tick(2500);
  expect(a.finish).toHaveBeenCalledTimes(1);
  expect(b.finish).not.toHaveBeenCalled();
  expect(prepare).toHaveBeenCalledTimes(2);
  expect(screen.getByText('47')).toBeTruthy();
  expect(screen.getAllByText('Mira')).toHaveLength(1);
});

it('holds a quiet experience, replaces the subtotal only after contribution, and keeps damage separate through replay', async () => {
  const first = {
    ...cue(),
    experienceId: 'one',
    rollId: 'r',
    kind: 'attack' as const,
    label: 'Longsword',
    total: 20,
  };
  const bonus = {
    ...first,
    id: 'other',
    kind: 'contribution' as const,
    total: 26,
    finish: vi.fn(),
  };
  const damage = {
    ...first,
    id: 'last',
    kind: 'damage' as const,
    rollId: 's',
    total: 11,
    finish: vi.fn(),
  };
  const ui = render(view(first));
  await tick(2050);
  const quiet = () => (
    <StrictMode>
      <LiveDiceDrawer active={[]} openExperienceIds={new Set(['one'])} />
    </StrictMode>
  );
  ui.rerender(quiet());
  await tick(16000);
  ui.rerender(quiet());
  await tick(16000);
  expect(screen.getByText('20')).toBeTruthy();
  ui.rerender(view(bonus));
  await tick(1000);
  expect(screen.getByText('20')).toBeTruthy();
  expect(screen.queryByText('26')).toBeNull();
  expect(screen.getAllByRole('button', { name: /Watch Mira/ })).toHaveLength(1);
  await tick(1050);
  expect(screen.getByText('26')).toBeTruthy();
  expect(screen.queryByText('20')).toBeNull();
  ui.rerender(view(damage));
  await tick(50);
  expect(screen.getByText('26')).toBeTruthy();
  expect(screen.queryByText('11')).toBeNull();
  click(/Watch Mira/);
  const rail = () => surface.mock.lastCall?.[0].previous;
  expect(rail()).toHaveLength(2);
  await tick(2000);
  ui.rerender(view());
  click(/Collapse Mira/);
  click(/Watch Mira/);
  expect(rail()).toHaveLength(2);
  expect(screen.getByText('11')).toBeTruthy();
  expect(screen.getByText('26')).toBeTruthy();
  const traySurface = screen.getByText('3D');
  click(/Replay/);
  expect(screen.getByText('3D')).toBe(traySurface);
  expect(rail()).toHaveLength(0);
  expect(screen.queryByText('11')).toBeNull();
  await tick(1999);
  expect(screen.queryByText('20')).toBeNull();
  await tick(1);
  expect(rail()).toHaveLength(1);
  expect(screen.getByText('3D')).toBe(traySurface);
  expect(screen.getByText('20')).toBeTruthy();
  await tick(2000);
  expect(rail()).toHaveLength(2);
  expect(screen.getByText('26')).toBeTruthy();
  await tick(2000);
  expect(screen.getByText('11')).toBeTruthy();
  expect(prepare).toHaveBeenCalledTimes(3);
  for (const t of [first, bonus, damage])
    expect(t.finish).toHaveBeenCalledExactlyOnceWith('settled');
  ui.rerender(
    view({ ...first, experienceId: 'two', id: 'different', finish: vi.fn() })
  );
  await tick(50);
  expect(
    screen.getAllByRole('button', { name: /Watch Mira|Collapse Mira/ })
  ).toHaveLength(2);
  expect(screen.getByText('26')).toBeTruthy();
  expect(screen.getByText('11')).toBeTruthy();
});

it('keeps the supplied total for missing history and failed physics', async () => {
  const a = { ...cue(), rolls: [] },
    b = cue('b', 'Archer');
  prepare.mockRejectedValueOnce(new Error('unavailable'));
  render(view(a, b));
  await tick(5);
  expect(a.finish).toHaveBeenCalledWith('unavailable');
  expect(b.finish).toHaveBeenCalledWith('unavailable');
  expect(screen.getAllByText('47')).toHaveLength(2);
  expect(prepare).toHaveBeenCalledTimes(1);
});
it('keeps completed rows for replay and expires them only while collapsed', async () => {
  const a = cue();
  const ui = render(view(a));
  await tick(2050);
  ui.rerender(view());
  click(/Watch Mira/);
  await tick(16000);
  expect(screen.getByText('Replay')).toBeTruthy();
  click(/Collapse Mira/);
  await tick(15001);
  expect(screen.queryByText('Mira')).toBeNull();
  expect(a.finish).toHaveBeenCalledTimes(1);
});

it('retains older actions behind Recent Rolls and opens the exact linked result without replay', async () => {
  const cues = Array.from({ length: 4 }, (_, i) => ({
    ...cue(String(i)),
    total: 30 + i,
  }));
  const story = RECENT_IDENTITY_SAMPLES.slice(0, 2);
  const fallback = vi.fn();
  function Bench({ active }: { active: LiveThrow[] }) {
    const [selection, select] = useState<{ experienceId: string }>();
    const links = new Map([
      [story[0].id, () => select({ experienceId: cues[0].experienceId })],
    ]);
    return (
      <RollHistoryContext.Provider value={{ links, selection }}>
        <JustHappenedPreview story={story} onSelect={fallback} />
        <LiveDiceDrawer active={active} openExperienceIds={new Set()} />
      </RollHistoryContext.Provider>
    );
  }
  const ui = render(<Bench active={[]} />);
  for (const c of cues) {
    ui.rerender(<Bench active={[c]} />);
    await tick(2100);
    ui.rerender(<Bench active={[]} />);
  }
  await tick(32000);
  expect(screen.getAllByRole('button', { name: /Watch Mira/ })).toHaveLength(3);
  expect(screen.queryByText('30')).toBeNull();
  click(/Recent rolls/i);
  expect(screen.getByText('30')).toBeTruthy();
  click(/Recent rolls/i);
  fireEvent.click(
    ui.container.querySelector(`[data-recent-id="${story[1].id}"]`)!
  );
  expect(fallback).toHaveBeenCalledWith(story[1].id);
  fireEvent.click(
    ui.container.querySelector(`[data-recent-id="${story[0].id}"]`)!
  );
  expect(
    screen.getByRole('button', { name: /Collapse Mira/ }).textContent
  ).toContain('30');
  expect(screen.getByText('Replay')).toBeTruthy();
  expect(prepare).toHaveBeenCalledTimes(4);
  for (const c of cues)
    expect(c.finish).toHaveBeenCalledExactlyOnceWith('settled');
});

it('hides the verdict, tooltip and outcome icon until the final contribution settles on replay', async () => {
  const first = { ...cue(), kind: 'attack' as const, total: 20 };
  const bonus = {
    ...first,
    id: 'bonus',
    kind: 'contribution' as const,
    total: 26,
    finish: vi.fn(),
  };
  const actions = new Map([
    [
      first.experienceId,
      {
        order: 0,
        icon: <span>revealed icon</span>,
        detail: 'Attack succeeded',
        verdict: { passed: true, label: 'Hit', target: 'AC 13' },
      },
    ],
  ]);
  const draw = (...active: LiveThrow[]) => (
    <RollHistoryContext.Provider
      value={{ links: new Map(), actions: active.length ? undefined : actions }}
    >
      <LiveDiceDrawer
        active={active}
        openExperienceIds={new Set([first.experienceId])}
      />
    </RollHistoryContext.Provider>
  );
  const ui = render(draw(first));
  await tick(2100);
  ui.rerender(draw(bonus));
  await tick(2100);
  ui.rerender(draw());
  click(/Watch Mira/);
  expect(screen.getByRole('img', { name: 'Hit' })).toBeTruthy();
  click(/Replay/);
  expect(screen.queryByTitle('Attack succeeded')).toBeNull();
  expect(screen.queryByText('revealed icon')).toBeNull();
  await tick(1999);
  expect(screen.queryByText('20')).toBeNull();
  await tick(1);
  expect(screen.getByText('20')).toBeTruthy();
  await tick(1999);
  expect(screen.queryByRole('img', { name: 'Hit' })).toBeNull();
  expect(screen.queryByText(/vs AC/)).toBeNull();
  await tick(1);
  expect(screen.getByRole('img', { name: 'Hit' })).toBeTruthy();
  expect(screen.getByText(/vs AC 13 · Hit/)).toBeTruthy();
});

it('reports an explicit skip once, never a later settlement', async () => {
  const a = cue();
  render(view(a));
  await tick(25);
  click(/Watch Mira/);
  click(/Skip/);
  await tick(2500);
  expect(a.finish).toHaveBeenCalledExactlyOnceWith('skipped');
  expect(screen.getByText('47')).toBeTruthy();
});
it('settles reduced motion and never reports again on rerender', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const a = cue();
  const ui = render(view(a));
  await tick(5);
  ui.rerender(view({ ...a }));
  await tick(50);
  expect(a.finish).toHaveBeenCalledExactlyOnceWith('settled');
  expect(screen.getByText('47')).toBeTruthy();
});

it('falls back to Story when a mapped experience is unavailable', () => {
  const story = RECENT_IDENTITY_SAMPLES.slice(0, 1);
  const select = vi.fn();
  const ui = render(
    <RollHistoryProvider
      story={story}
      experiences={new Map([[story[0].id, 'entry-gone']])}
    >
      <JustHappenedPreview story={story} onSelect={select} />
      <LiveDiceDrawer active={[]} openExperienceIds={new Set()} />
    </RollHistoryProvider>
  );
  fireEvent.click(
    ui.container.querySelector(`[data-recent-id="${story[0].id}"]`)!
  );
  expect(select).toHaveBeenCalledWith(story[0].id);
  expect(screen.queryByRole('button', { name: /Inspect dice/ })).toBeNull();
});

it('ranks completed unlinked history below linked entries and renders in reading order', async () => {
  const cues = Array.from({ length: 4 }, (_, i) => ({
    ...cue(String(i), `Roller${i}`),
    total: 30 + i,
  }));
  const actions = new Map(
    cues
      .slice(1)
      .map((c, i) => [c.experienceId, { order: i, icon: null, detail: '' }])
  );
  const show = (active: LiveThrow[]) => (
    <StrictMode>
      <RollHistoryContext.Provider value={{ links: new Map(), actions }}>
        <LiveDiceDrawer
          active={active}
          openExperienceIds={new Set(active.map((c) => c.experienceId))}
        />
      </RollHistoryContext.Provider>
    </StrictMode>
  );
  const ui = render(show([]));
  for (const c of cues) {
    ui.rerender(show([c]));
    await tick(2100);
    ui.rerender(show([]));
  }
  expect(screen.queryByText('30')).toBeNull();
  expect(screen.getByText('31')).toBeTruthy();
  expect(
    screen
      .getAllByRole('button', { name: /Watch Roller/ })
      .map((b) => b.getAttribute('aria-label'))
  ).toEqual([
    expect.stringContaining('Roller3'),
    expect.stringContaining('Roller2'),
    expect.stringContaining('Roller1'),
  ]);
  click(/Recent rolls/i);
  expect(
    screen
      .getAllByRole('button', { name: /Watch Roller/ })
      .map((b) => b.getAttribute('aria-label'))
  ).toEqual([
    expect.stringContaining('Roller3'),
    expect.stringContaining('Roller2'),
    expect.stringContaining('Roller1'),
    expect.stringContaining('Roller0'),
  ]);
  expect(prepare).toHaveBeenCalledTimes(4);
});

it('keeps active simulations keyed when recent ranks reorder in Strict Mode', async () => {
  const a = cue('a', 'A'),
    b = cue('b', 'B');
  const show = (first: number, second: number) => (
    <StrictMode>
      <RollHistoryContext.Provider
        value={{
          links: new Map(),
          actions: new Map([
            [a.experienceId, { order: first, icon: null, detail: '' }],
            [b.experienceId, { order: second, icon: null, detail: '' }],
          ]),
        }}
      >
        <LiveDiceDrawer
          active={[a, b]}
          openExperienceIds={new Set([a.experienceId, b.experienceId])}
        />
      </RollHistoryContext.Provider>
    </StrictMode>
  );
  const ui = render(show(0, 1));
  await tick(500);
  ui.rerender(show(1, 0));
  await tick(2500);
  await tick(2500);
  expect(prepare).toHaveBeenCalledTimes(2);
  expect(a.finish).toHaveBeenCalledExactlyOnceWith('settled');
  expect(b.finish).toHaveBeenCalledExactlyOnceWith('settled');
});

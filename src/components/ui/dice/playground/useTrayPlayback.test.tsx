import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';
import { Quaternion, Vector3 } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TableDiceDrawer } from './TableDiceDrawer';
import { fps, tossHandful, type Throw } from './toss';
import { useTrayPlayback } from './useTrayPlayback';

vi.mock('./toss', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./toss')>()),
  tossHandful: vi.fn(),
}));
vi.mock('./TossTray', () => ({ TossTray: () => null }));
const request = { count: 1, sides: 20 } as const;
const rolls: Throw[] = [
  {
    sides: 20,
    value: 14,
    frames: Array.from({ length: fps + 1 }, () => ({
      position: new Vector3(),
      rotation: new Quaternion(),
    })),
  },
];
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.mocked(tossHandful).mockResolvedValue(rolls);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('starts after preparation and refuses a second throw until the last frame', async () => {
  const { result } = renderHook(useTrayPlayback);
  vi.advanceTimersByTime(100);
  await act(async () => {
    const first = result.current.play(request);
    vi.advanceTimersByTime(75);
    await first;
  });
  expect(result.current.playback).toMatchObject({ start: 175, duration: 1000 });
  act(() => vi.advanceTimersByTime(999));
  expect(result.current.busy).toBe(true);
  await act(() => result.current.play(request));
  expect(tossHandful).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(1));
  expect(result.current.busy).toBe(false);
});

it('clears a stale result on failure and allows another throw', async () => {
  const { result } = renderHook(useTrayPlayback);
  await act(() => result.current.play(request));
  act(() => vi.advanceTimersByTime(1000));
  expect(result.current.playback).toBeDefined();
  vi.mocked(tossHandful).mockRejectedValueOnce(new Error('unavailable'));
  await act(() => result.current.play(request));
  expect(result.current).toMatchObject({
    busy: false,
    error: true,
    playback: undefined,
  });
  await act(() => result.current.play(request));
  expect(result.current).toMatchObject({ busy: true, error: false });
});

it('finishes on the original clock when closed and reopened mid-roll', async () => {
  function Drawer() {
    const { play, busy, error, playback } = useTrayPlayback();
    return (
      <TableDiceDrawer
        busy={busy}
        error={error}
        playback={playback}
        onRoll={() => void play(request)}
      />
    );
  }
  render(<Drawer />);
  const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
  click('Open dice tray');
  await act(async () => {
    click('Roll d20');
  });
  act(() => vi.advanceTimersByTime(300));
  click('Close dice tray');
  act(() => vi.advanceTimersByTime(600));
  click('Open dice tray');
  expect(screen.getByText('Rolling…')).toBeTruthy();
  act(() => vi.advanceTimersByTime(100));
  expect(screen.getByText('14')).toBeTruthy();
  expect(tossHandful).toHaveBeenCalledTimes(1);
});

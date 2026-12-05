import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  turnDeadlineMs,
  TurnTimeout,
  useTurnPicker,
  type UseTurnPickerArgs,
} from './useTurnPicker';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function mount(over: Partial<UseTurnPickerArgs> = {}) {
  const turn = vi.fn().mockResolvedValue(undefined);
  const onFail = vi.fn();
  const base: UseTurnPickerArgs = {
    cupKey: 'k1',
    deadlineMs: 5000,
    turn,
    onFail,
    ...over,
  };
  const hook = renderHook((p: UseTurnPickerArgs) => useTurnPicker(p), {
    initialProps: base,
  });
  return { turn, onFail, hook, base };
}
const flush = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
const open = (m: ReturnType<typeof mount>, index = 1) =>
  act(() => m.hook.result.current.start(index));

describe('useTurnPicker', () => {
  it('the deadline is the beat, or 5 s if that is shorter', () => {
    expect(turnDeadlineMs(3)).toBe(5000);
    expect(turnDeadlineMs(0)).toBe(5000);
    expect(turnDeadlineMs(8)).toBe(8000);
  });

  it('opens on a die, and Cancel closes it when no Turn is in flight', () => {
    const m = mount();
    expect(m.hook.result.current.turning).toBeNull();
    open(m, 2);
    expect(m.hook.result.current.turning).toBe(2);
    act(() => m.hook.result.current.cancel());
    expect(m.hook.result.current.turning).toBeNull();
  });

  it('success: sends the die and face with the deadline, closes the picker, reports nothing', async () => {
    const m = mount();
    open(m, 2);
    act(() => m.hook.result.current.choose(4));
    expect(m.turn).toHaveBeenCalledWith(2, 4, { timeoutMs: 5000 });
    expect(m.hook.result.current.busy).toBe(true);
    await flush();
    expect(m.hook.result.current.busy).toBe(false);
    expect(m.hook.result.current.turning).toBeNull();
    expect(m.onFail).not.toHaveBeenCalled();
  });

  it('a refusal closes the picker, frees the Turn and reports the error', async () => {
    const refusal = new Error(
      '[failed_precondition] You have already turned a die this hand.'
    );
    const m = mount({ turn: vi.fn().mockRejectedValue(refusal) });
    open(m);
    act(() => m.hook.result.current.choose(3));
    await flush();
    expect(m.hook.result.current.turning).toBeNull();
    expect(m.hook.result.current.busy).toBe(false);
    expect(m.onFail).toHaveBeenCalledWith(refusal);
  });

  it('a network error is handled the same way', async () => {
    const err = new Error('[unavailable] fetch failed');
    const m = mount({ turn: vi.fn().mockRejectedValue(err) });
    open(m);
    act(() => m.hook.result.current.choose(3));
    await flush();
    expect(m.hook.result.current.turning).toBeNull();
    expect(m.onFail).toHaveBeenCalledWith(err);
  });

  it('a Turn that never answers is given up on at the deadline, and Cancel was held only until then', async () => {
    const m = mount({ turn: vi.fn(() => new Promise<void>(() => {})) });
    open(m);
    act(() => m.hook.result.current.choose(3));
    await flush(4999);
    expect(m.hook.result.current.busy).toBe(true);
    // Cancel does nothing while the Turn is in flight.
    act(() => m.hook.result.current.cancel());
    expect(m.hook.result.current.turning).toBe(1);
    await flush(1);
    expect(m.hook.result.current.busy).toBe(false);
    expect(m.hook.result.current.turning).toBeNull(); // the hold is released
    expect(m.onFail).toHaveBeenCalledTimes(1);
    expect(m.onFail.mock.calls[0]![0]).toBeInstanceOf(TurnTimeout);
    await flush(60000);
    expect(m.onFail).toHaveBeenCalledTimes(1);
  });

  it('the deadline follows a longer beat', async () => {
    const m = mount({
      deadlineMs: turnDeadlineMs(8),
      turn: vi.fn(() => new Promise<void>(() => {})),
    });
    open(m);
    act(() => m.hook.result.current.choose(3));
    await flush(7999);
    expect(m.onFail).not.toHaveBeenCalled();
    await flush(1);
    expect(m.onFail).toHaveBeenCalledTimes(1);
  });

  it('cup cleared mid-flight: the picker closes at once and a late answer reports nothing', async () => {
    let fail: (e: Error) => void = () => {};
    const m = mount({
      turn: vi.fn(() => new Promise<void>((_, r) => (fail = r))),
    });
    open(m);
    act(() => m.hook.result.current.choose(3));
    m.hook.rerender({ ...m.base, cupKey: null });
    expect(m.hook.result.current.turning).toBeNull();
    expect(m.hook.result.current.busy).toBe(false);
    await act(async () => {
      fail(new Error('[unavailable] fetch failed'));
    });
    expect(m.onFail).not.toHaveBeenCalled();
    await flush(60000);
    expect(m.onFail).not.toHaveBeenCalled();
  });

  it('unmounted mid-flight: a late failure reports nothing and nothing is left pending', async () => {
    let fail: (e: Error) => void = () => {};
    const m = mount({
      turn: vi.fn(() => new Promise<void>((_, r) => (fail = r))),
    });
    open(m);
    act(() => m.hook.result.current.choose(3));
    m.hook.unmount();
    await act(async () => {
      fail(new Error('[unavailable] fetch failed'));
    });
    await flush(60000);
    expect(m.onFail).not.toHaveBeenCalled();
  });

  it('a landed turn closes the picker and a refusal closes it too, with the sentence reported', async () => {
    const m = mount();
    open(m);
    expect(m.hook.result.current.turning).not.toBeNull(); // positive first
    act(() => m.hook.result.current.choose(3));
    await flush();
    expect(m.hook.result.current.turning).toBeNull();
    expect(m.onFail).not.toHaveBeenCalled();
    const refused = mount({
      turn: vi.fn().mockRejectedValue(new Error('[failed_precondition] nope')),
    });
    open(refused);
    act(() => refused.hook.result.current.choose(3));
    await flush();
    expect(refused.hook.result.current.turning).toBeNull();
    expect(refused.onFail).toHaveBeenCalledTimes(1);
  });

  it('a landed turn restarts the beat; cancelling restarts it only after one', async () => {
    const m = mount();
    expect(m.hook.result.current.restartAt).toBeNull(); // positive first
    open(m);
    act(() => m.hook.result.current.cancel());
    expect(m.hook.result.current.restartAt).toBeNull(); // no turn has landed yet
    open(m);
    act(() => m.hook.result.current.choose(3));
    await flush();
    const landed = m.hook.result.current.restartAt;
    expect(landed).not.toBeNull();
    await flush(1000);
    open(m);
    act(() => m.hook.result.current.cancel());
    expect(m.hook.result.current.restartAt).toBeGreaterThan(landed!); // restarted again
  });

  it('a refusal does not restart the beat, and the cup clearing resets it', async () => {
    const refused = mount({
      turn: vi.fn().mockRejectedValue(new Error('[failed_precondition] nope')),
    });
    open(refused);
    act(() => refused.hook.result.current.choose(3));
    await flush();
    expect(refused.hook.result.current.restartAt).toBeNull();
    const ok = mount();
    open(ok);
    act(() => ok.hook.result.current.choose(3));
    await flush();
    expect(ok.hook.result.current.restartAt).not.toBeNull();
    ok.hook.rerender({ ...ok.base, cupKey: null });
    expect(ok.hook.result.current.restartAt).toBeNull();
  });
});

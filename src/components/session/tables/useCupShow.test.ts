import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANA,
  ANA_ACTIVE,
  ANA_UNDER_CUP,
  withBeat,
} from './tables.test-fixtures';
import {
  myCupKey,
  SHOW_RETRY_MS,
  useCupShow,
  type UseCupShowArgs,
} from './useCupShow';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function mount(over: Partial<UseCupShowArgs> = {}) {
  const send = vi.fn().mockResolvedValue(undefined);
  const onFail = vi.fn();
  const base: UseCupShowArgs = {
    table: ANA_UNDER_CUP,
    viewerMember: ANA,
    behind: false,
    rollAck: { at: Date.now() },
    send,
    onFail,
    ...over,
  };
  const hook = renderHook((props: UseCupShowArgs) => useCupShow(props), {
    initialProps: base,
  });
  return { send, onFail, hook, base };
}
const tick = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe('useCupShow', () => {
  it('sees my roll under the cup (a positive first)', () => {
    expect(myCupKey(ANA_UNDER_CUP, ANA)).not.toBeNull();
    expect(myCupKey(ANA_ACTIVE, ANA)).toBeNull();
  });

  it('sends Show once, at the beat and not before', async () => {
    const { send } = mount();
    await tick(2999);
    expect(send).not.toHaveBeenCalled();
    await tick(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('measures the beat from when the roll was answered', async () => {
    const { send } = mount({ rollAck: { at: Date.now() - 2000 } });
    await tick(999);
    expect(send).not.toHaveBeenCalled();
    await tick(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('does not send twice, however the table or the queue moves after', async () => {
    const { send, hook, base } = mount();
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    hook.rerender({ ...base, behind: true });
    hook.rerender({ ...base, behind: false });
    await tick(20000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('sends at once when the beat is 0', async () => {
    const { send } = mount({ table: withBeat(ANA_UNDER_CUP, 0) });
    await tick(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('on a reload with my roll still under the cup it sends at once', async () => {
    const { send } = mount({ rollAck: null });
    await tick(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('waits while the roll is still being answered', async () => {
    const { send } = mount({ rollAck: 'pending' });
    await tick(10000);
    expect(send).not.toHaveBeenCalled();
  });

  it('holds while steps are queued and sends nothing once a queued Shown cleared the cup', async () => {
    const { send, hook, base } = mount({ behind: true });
    await tick(10000);
    expect(send).not.toHaveBeenCalled();
    hook.rerender({ ...base, behind: false, table: ANA_ACTIVE });
    await tick(10000);
    expect(send).not.toHaveBeenCalled();
  });

  it('retries a too-early refusal once, and never loops', async () => {
    const send = vi
      .fn()
      .mockRejectedValue(
        new Error(
          '[failed_precondition] The roll has not been under the cup long enough to show yet.'
        )
      );
    const { onFail } = mount({ send });
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    await tick(SHOW_RETRY_MS);
    expect(send).toHaveBeenCalledTimes(2);
    await tick(60000);
    expect(send).toHaveBeenCalledTimes(2);
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('a refusal that is not about the beat is reported once, with no retry', async () => {
    const send = vi.fn().mockRejectedValue(new Error('[internal] boom'));
    const { onFail } = mount({ send });
    await tick(3000);
    await tick(60000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledTimes(1);
  });
});

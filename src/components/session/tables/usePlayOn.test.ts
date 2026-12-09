import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { TableMoveSend } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ViewerAnswer } from './tableOffers';
import { offer, offers } from './tables.test-fixtures';
import { usePlayOn, type UsePlayOnArgs } from './usePlayOn';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

// The server's clock is its own: the nudge waits `not_before - as_of`, counted
// from when the answer arrived, and never reads not_before on this clock.
const SERVER_NOW = 1_800_000_000_000;

function playOnAnswer(
  arrivedAt: number,
  over: {
    waitMs?: number | null;
    seq?: number;
    listed?: boolean;
    asOfMs?: number | null;
  } = {}
): ViewerAnswer {
  const waitMs = over.waitMs === undefined ? 3000 : over.waitMs;
  const listed = over.listed ?? true;
  return {
    offers: offers(
      offer(TableMoveSend.WATCH, { move: 'watch' }),
      ...(listed
        ? [
            offer(TableMoveSend.PLAY_ON, {
              move: 'play_on',
              notBefore:
                waitMs === null
                  ? undefined
                  : timestampFromMs(SERVER_NOW + waitMs),
            }),
          ]
        : [])
    ),
    asOf:
      over.asOfMs === null
        ? undefined
        : timestampFromMs(over.asOfMs ?? SERVER_NOW),
    arrivedAt,
    seq: over.seq ?? 1,
  };
}

function mount(over: Partial<UsePlayOnArgs> = {}) {
  const send = vi.fn().mockResolvedValue(undefined);
  const onFail = vi.fn();
  const onSettled = vi.fn();
  const base: UsePlayOnArgs = {
    answer: playOnAnswer(Date.now()),
    send,
    onFail,
    onSettled,
    ...over,
  };
  const hook = renderHook((props: UsePlayOnArgs) => usePlayOn(props), {
    initialProps: base,
  });
  return { send, onFail, onSettled, hook, base };
}
const tick = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe('usePlayOn', () => {
  it.each([
    ['a client clock 10 s behind the server', SERVER_NOW - 10_000],
    ['a client clock 10 s ahead of the server', SERVER_NOW + 10_000],
  ])(
    'sends play_on once its wait has passed, on the server clock (%s)',
    async (_n, clock) => {
      vi.setSystemTime(clock);
      const { send } = mount({ answer: playOnAnswer(Date.now()) });
      await tick(2999);
      expect(send).not.toHaveBeenCalled();
      await tick(1);
      expect(send).toHaveBeenCalledTimes(1);
      await tick(20_000);
      expect(send).toHaveBeenCalledTimes(1);
    }
  );

  it('counts the wait from when the answer arrived', async () => {
    vi.setSystemTime(SERVER_NOW);
    const { send } = mount({ answer: playOnAnswer(Date.now() - 1000) });
    await tick(1999);
    expect(send).not.toHaveBeenCalled();
    await tick(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('an offer with no not_before is due on arrival', async () => {
    const { send } = mount({
      answer: playOnAnswer(Date.now(), { waitMs: null }),
    });
    await tick(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('never sends play_on when it is not offered (positive first: offered, it is)', async () => {
    const offered = mount();
    await tick(3000);
    expect(offered.send).toHaveBeenCalledTimes(1);

    const unlisted = mount({
      answer: playOnAnswer(Date.now(), { listed: false }),
    });
    const noOffers = mount({ answer: { arrivedAt: Date.now(), seq: 1 } });
    const noAnswer = mount({ answer: undefined });
    await tick(30_000);
    expect(unlisted.send).not.toHaveBeenCalled();
    expect(noOffers.send).not.toHaveBeenCalled();
    expect(noAnswer.send).not.toHaveBeenCalled();
  });

  it('a newer answer that no longer lists it cancels the send', async () => {
    const { send, hook, base } = mount();
    await tick(1000);
    hook.rerender({
      ...base,
      answer: playOnAnswer(Date.now(), { listed: false, seq: 2 }),
    });
    await tick(30_000);
    expect(send).not.toHaveBeenCalled();
  });

  it('two open clients both send; the second answer is unchanged and nothing storms', async () => {
    const first = mount();
    const second = mount(); // another tab, the same answer
    await tick(3000);
    expect(first.send).toHaveBeenCalledTimes(1);
    expect(second.send).toHaveBeenCalledTimes(1);
    // The second send was a no-op on the server: its answer lists the same
    // offer as before. Neither client sends again or shows a failure.
    second.hook.rerender({
      ...second.base,
      answer: playOnAnswer(Date.now() - 3000, { seq: 2 }),
    });
    await tick(30_000);
    expect(first.send).toHaveBeenCalledTimes(1);
    expect(second.send).toHaveBeenCalledTimes(1);
    expect(first.onFail).not.toHaveBeenCalled();
    expect(second.onFail).not.toHaveBeenCalled();
  });

  it('a new offer (a later not_before) is sent again once its own wait passes', async () => {
    const { send, hook, base } = mount();
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    hook.rerender({
      ...base,
      answer: playOnAnswer(Date.now(), { waitMs: 5000, seq: 2 }),
    });
    await tick(4999);
    expect(send).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('retries only when the server refuses, one attempt per beat', async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(new Error('[unavailable] try again'))
      .mockResolvedValue(undefined);
    const { onFail, onSettled } = mount({ send });
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledTimes(1);
    await tick(599);
    expect(send).toHaveBeenCalledTimes(1);
    await tick(1);
    await tick(0);
    expect(send).toHaveBeenCalledTimes(2);
    expect(onSettled).toHaveBeenCalled();
    await tick(30_000);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('the same offer relisted by a later answer is not sent again, even when its send time moves', async () => {
    const { send, hook, base } = mount();
    await tick(4000);
    expect(send).toHaveBeenCalledTimes(1);
    // A re-read lists the same not_before, arrives later, and its as_of is
    // later: the send time differs, the offer is the same one.
    hook.rerender({
      ...base,
      answer: playOnAnswer(Date.now(), { seq: 2, asOfMs: SERVER_NOW + 3500 }),
    });
    await tick(10_000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('the retry waits a full beat (600 ms), not less', async () => {
    const send = vi.fn().mockRejectedValue(new Error('[unavailable] later'));
    mount({ send });
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    for (let t = 50; t < 600; t += 50) {
      await tick(50);
      expect(send).toHaveBeenCalledTimes(1);
    }
    await tick(50);
    await tick(0);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('a not_before with no as_of sends nothing (positive first: with as_of it sends)', async () => {
    const withAsOf = mount();
    await tick(3000);
    expect(withAsOf.send).toHaveBeenCalledTimes(1);
    const without = mount({
      answer: playOnAnswer(Date.now(), { asOfMs: null }),
    });
    await tick(30_000);
    expect(without.send).not.toHaveBeenCalled();
  });

  it('a table that is out of sight stops the retry', async () => {
    const send = vi
      .fn()
      .mockRejectedValue(new Error('[not_found] table move: no such table'));
    const { onFail } = mount({ send });
    await tick(3000);
    for (let i = 0; i < 60; i++) await tick(500);
    expect(send).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('a late failure for an old offer does not send the new offer again', async () => {
    let failA: (e: Error) => void = () => {};
    const send = vi
      .fn()
      .mockImplementationOnce(
        () => new Promise<void>((_, reject) => (failA = reject))
      )
      .mockResolvedValue(undefined);
    const { hook, base, onFail } = mount({ send });
    await tick(3000); // offer A is sent and is still in flight
    hook.rerender({
      ...base,
      answer: playOnAnswer(Date.now(), { waitMs: 3500, seq: 2 }),
    });
    await tick(3500); // offer B is sent
    expect(send).toHaveBeenCalledTimes(2);
    await act(async () => failA(new Error('[unavailable] late')));
    for (let i = 0; i < 40; i++) await tick(500);
    expect(send).toHaveBeenCalledTimes(2);
    expect(onFail).not.toHaveBeenCalled();
  });

  it('stops after 5 refusals for one offer, and a new offer starts fresh', async () => {
    const send = vi
      .fn()
      .mockRejectedValue(new Error('[failed_precondition] no'));
    const { onFail, hook, base } = mount({ send });
    await tick(3000);
    for (let i = 0; i < 120; i++) await tick(500);
    expect(send).toHaveBeenCalledTimes(5);
    expect(onFail).toHaveBeenCalledTimes(5);
    hook.rerender({
      ...base,
      answer: playOnAnswer(Date.now(), { waitMs: 70_000, seq: 2 }),
    });
    await tick(10_000);
    expect(send).toHaveBeenCalledTimes(5); // the new offer is not due yet
    for (let i = 0; i < 160; i++) await tick(500);
    expect(send).toHaveBeenCalledTimes(10);
  });

  it('lost connections are not refusals: after 6 of them the nudge is still sent when the server answers', async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(new Error('[unavailable] down'))
      .mockRejectedValueOnce(new Error('[unavailable] down'))
      .mockRejectedValueOnce(new Error('[unavailable] down'))
      .mockRejectedValueOnce(new Error('[unavailable] down'))
      .mockRejectedValueOnce(new Error('[unavailable] down'))
      .mockRejectedValueOnce(new Error('Failed to fetch'))
      .mockResolvedValue(undefined);
    const { onSettled } = mount({ send });
    await tick(3000);
    for (let i = 0; i < 20; i++) await tick(500);
    expect(send).toHaveBeenCalledTimes(7);
    expect(onSettled).toHaveBeenCalled();
    for (let i = 0; i < 20; i++) await tick(500);
    expect(send).toHaveBeenCalledTimes(7);
  });

  it('sends nothing after unmount', async () => {
    const { send, hook } = mount();
    await tick(1000);
    hook.unmount();
    await tick(30_000);
    expect(send).not.toHaveBeenCalled();
  });
});

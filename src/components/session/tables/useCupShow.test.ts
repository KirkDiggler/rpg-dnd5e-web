import { create } from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import {
  GameTableSchema,
  TableMoveSend,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ViewerAnswer } from './tableOffers';
import {
  ANA,
  ANA_ACTIVE,
  ANA_UNDER_CUP,
  BETWEEN_HANDS,
  BO,
  BO_UNDER_CUP,
  offer,
  offers,
  underCupOf,
  withBeat,
} from './tables.test-fixtures';
import { SHOW_RETRY_NOTICE, useAutoShowNotice } from './useAutoShowNotice';
import {
  myCupKey,
  ShowTimeout,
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

  const early = (
    words = 'The roll has not been under the cup long enough to show yet.'
  ) => new Error(`[failed_precondition] table move: beat not passed: ${words}`);

  it('retries a too-early refusal after a full beat, never shows it, and tries again one beat later', async () => {
    const send = vi.fn().mockRejectedValue(early());
    const { onFail } = mount({ send });
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    await tick(2999); // not the old 600 ms, and not before the beat is out
    expect(send).toHaveBeenCalledTimes(1);
    await tick(1);
    await tick(0);
    expect(send).toHaveBeenCalledTimes(2);
    // Refused twice: the mark is cleared and the next beat tries again, once.
    await tick(2999);
    expect(send).toHaveBeenCalledTimes(2);
    await tick(1);
    await tick(0);
    expect(send).toHaveBeenCalledTimes(3);
    expect(onFail).not.toHaveBeenCalled();
  });

  it('a roll that was early at first is shown once the server accepts', async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(early())
      .mockResolvedValue(undefined);
    mount({ send });
    await tick(3000);
    await tick(3000);
    await tick(0);
    expect(send).toHaveBeenCalledTimes(2);
    await tick(60000);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('matches the early refusal on its sentinel words as well as its sentence', async () => {
    const send = vi
      .fn()
      .mockRejectedValue(
        new Error('[failed_precondition] table move: beat not passed')
      );
    const { onFail } = mount({ send });
    await tick(3000);
    await tick(3000);
    await tick(0);
    expect(send).toHaveBeenCalledTimes(2);
    expect(onFail).not.toHaveBeenCalled();
  });

  it("never shows another seat's cup, even when its faces arrive", async () => {
    // Positive first: my own cup does send.
    const mine = mount();
    await tick(3000);
    expect(mine.send).toHaveBeenCalledTimes(1);
    const other = mount({ table: underCupOf(BO_UNDER_CUP, BO, [4, 4, 2, 6]) });
    await tick(60000);
    expect(other.send).not.toHaveBeenCalled();
  });

  it('a closed hand cancels a pending retry', async () => {
    const send = vi.fn().mockRejectedValue(early());
    const { hook, base } = mount({ send });
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBeGreaterThan(0); // the retry is pending
    hook.rerender({ ...base, table: BETWEEN_HANDS });
    expect(vi.getTimerCount()).toBe(0); // and the closed hand cleared it
    await tick(60000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('unmounting clears a pending retry', async () => {
    const send = vi.fn().mockRejectedValue(early());
    const { hook } = mount({ send });
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    hook.unmount();
    expect(vi.getTimerCount()).toBe(0);
    await tick(60000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('an early refusal that lands after the cup cleared schedules nothing', async () => {
    let refuse: (e: Error) => void = () => {};
    const send = vi
      .fn()
      .mockReturnValue(new Promise<void>((_, rej) => (refuse = rej)));
    const { hook, base } = mount({ send });
    await tick(3000);
    hook.rerender({ ...base, table: BETWEEN_HANDS });
    await act(async () => {
      refuse(early());
    });
    await tick(60000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('any other refusal is reported and tried again a beat later, never in a tight loop', async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(
        new Error('[failed_precondition] table move: something else')
      )
      .mockResolvedValue(undefined);
    const { onFail } = mount({ send });
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledTimes(1);
    await tick(2999);
    expect(send).toHaveBeenCalledTimes(1);
    await tick(1);
    await tick(0);
    expect(send).toHaveBeenCalledTimes(2);
    await tick(60000);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('a dropped connection does not stick the cup: the next Show goes a beat later', async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(new Error('[unavailable] fetch failed'))
      .mockResolvedValue(undefined);
    mount({ send });
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    await tick(2999);
    expect(send).toHaveBeenCalledTimes(1);
    await tick(1);
    await tick(0);
    expect(send).toHaveBeenCalledTimes(2);
    await tick(60000);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('a no-roll-under-the-cup refusal settles it: no notice and no retry', async () => {
    // Positive first: another refusal does notify.
    const other = mount({
      send: vi.fn().mockRejectedValue(new Error('[internal] boom')),
    });
    await tick(3000);
    expect(other.onFail).toHaveBeenCalledTimes(1);
    other.hook.unmount();
    const send = vi
      .fn()
      .mockRejectedValue(
        new Error(
          '[failed_precondition] table move: no cup: You have no roll under the cup to show.'
        )
      );
    const { onFail } = mount({ send });
    await tick(3000);
    await tick(60000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(onFail).not.toHaveBeenCalled();
  });

  it('a retry that falls due while steps are queued waits for the queue', async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(new Error('[unavailable] fetch failed'))
      .mockResolvedValue(undefined);
    const { hook, base } = mount({ send });
    await tick(3000);
    hook.rerender({ ...base, behind: true });
    await tick(60000);
    expect(send).toHaveBeenCalledTimes(1);
    hook.rerender({ ...base, behind: false });
    await tick(0);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('unmounted mid-flight: a failure that lands later reports nothing and schedules nothing', async () => {
    let fail: (e: Error) => void = () => {};
    const send = vi
      .fn()
      .mockReturnValue(new Promise<void>((_, rej) => (fail = rej)));
    const { hook, onFail } = mount({ send });
    await tick(3000);
    hook.unmount();
    await act(async () => {
      fail(new Error('[unavailable] fetch failed'));
    });
    expect(onFail).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cup cleared mid-flight: a failure that lands later reports nothing and schedules nothing', async () => {
    let fail: (e: Error) => void = () => {};
    const send = vi
      .fn()
      .mockReturnValue(new Promise<void>((_, rej) => (fail = rej)));
    const { hook, base, onFail } = mount({ send });
    await tick(3000);
    hook.rerender({ ...base, table: BETWEEN_HANDS });
    await act(async () => {
      fail(new Error('[unavailable] fetch failed'));
    });
    expect(onFail).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a send that never answers is given up on after max(beat, 5 s) and tried again a beat later', async () => {
    const send = vi.fn(() => new Promise<void>(() => {}));
    const { onFail } = mount({ send });
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ timeoutMs: 5000 });
    await tick(4999);
    expect(onFail).not.toHaveBeenCalled();
    await tick(1);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail.mock.calls[0]![0]).toBeInstanceOf(ShowTimeout);
    await tick(2999);
    expect(send).toHaveBeenCalledTimes(1);
    await tick(1);
    await tick(0);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('the deadline is the beat when the beat is longer than 5 s', async () => {
    const send = vi.fn(() => new Promise<void>(() => {}));
    mount({ send, table: withBeat(ANA_UNDER_CUP, 8) });
    await tick(8000);
    expect(send).toHaveBeenCalledWith({ timeoutMs: 8000 });
  });

  it('a Show that settles tells the host, and a failure does not', async () => {
    const failing = vi
      .fn()
      .mockRejectedValue(new Error('[unavailable] fetch failed'));
    const a = mount({ send: failing, onSettled: vi.fn() });
    await tick(3000);
    expect(a.base.onSettled).not.toHaveBeenCalled();
    a.hook.unmount();
    const onSettled = vi.fn();
    mount({ onSettled });
    await tick(3000);
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it('a no-cup refusal also settles it for the host', async () => {
    const onSettled = vi.fn();
    mount({
      onSettled,
      send: vi
        .fn()
        .mockRejectedValue(
          new Error(
            '[failed_precondition] no cup: You have no roll under the cup to show.'
          )
        ),
    });
    await tick(3000);
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it('the Shown step clearing my cup drops the failure notice, and only its own', async () => {
    const send = vi.fn(() => new Promise<void>(() => {}));
    const view = renderHook(
      (props: UseCupShowArgs) => {
        const [notice, setNotice] = useState<string | null>(null);
        const auto = useAutoShowNotice(setNotice);
        useCupShow({
          ...props,
          onFail: auto.onFailed,
          onSettled: auto.onSettled,
        });
        return { notice, setNotice };
      },
      {
        initialProps: {
          table: ANA_UNDER_CUP,
          viewerMember: ANA,
          behind: false,
          rollAck: { at: Date.now() },
          send,
          onFail: () => {},
        } as UseCupShowArgs,
      }
    );
    await tick(3000 + 5000); // the attempt, then its deadline
    expect(view.result.current.notice).toBe(SHOW_RETRY_NOTICE); // positive first
    view.rerender({
      table: BETWEEN_HANDS,
      viewerMember: ANA,
      behind: false,
      rollAck: null,
      send,
      onFail: () => {},
    });
    expect(view.result.current.notice).toBeNull();
  });

  it("leaves another move's notice alone when the cup clears", async () => {
    const send = vi.fn(() => new Promise<void>(() => {}));
    const props = (table: typeof ANA_UNDER_CUP): UseCupShowArgs => ({
      table,
      viewerMember: ANA,
      behind: false,
      rollAck: { at: Date.now() },
      send,
      onFail: () => {},
    });
    const view = renderHook(
      (p: UseCupShowArgs) => {
        const [notice, setNotice] = useState<string | null>(null);
        const auto = useAutoShowNotice(setNotice);
        useCupShow({ ...p, onFail: auto.onFailed, onSettled: auto.onSettled });
        return { notice, setNotice };
      },
      { initialProps: props(ANA_UNDER_CUP) }
    );
    await tick(8000);
    expect(view.result.current.notice).toBe(SHOW_RETRY_NOTICE);
    act(() => view.result.current.setNotice('It is not your turn.'));
    view.rerender(props(BETWEEN_HANDS));
    expect(view.result.current.notice).toBe('It is not your turn.');
  });

  it('a table that never had my cup tells the host nothing', async () => {
    const onSettled = vi.fn();
    mount({ table: BETWEEN_HANDS, onSettled });
    await tick(60000);
    expect(onSettled).not.toHaveBeenCalled();
  });

  it('hold delays the Show past the beat and sends it on release, at once when the beat has passed', async () => {
    const { send, hook, base } = mount({ hold: true });
    await tick(60000); // far past the beat
    expect(send).not.toHaveBeenCalled();
    hook.rerender({ ...base, hold: false });
    await tick(0);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('released before the beat, the Show goes at the beat', async () => {
    const { send, hook, base } = mount({ hold: true });
    await tick(1000);
    hook.rerender({ ...base, hold: false });
    await tick(1998);
    expect(send).not.toHaveBeenCalled();
    await tick(2);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('a hold set after the timer was armed cancels it', async () => {
    const { send, hook, base } = mount();
    await tick(2000);
    hook.rerender({ ...base, hold: true });
    await tick(60000);
    expect(send).not.toHaveBeenCalled();
  });

  it('a pending retry is held while the picker is open', async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(new Error('[unavailable] fetch failed'))
      .mockResolvedValue(undefined);
    const { hook, base } = mount({ send });
    await tick(3000);
    hook.rerender({ ...base, hold: true });
    await tick(60000);
    expect(send).toHaveBeenCalledTimes(1);
    hook.rerender({ ...base, hold: false });
    await tick(0);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('a restart sends the Show one beat from it, whatever the roll’s own beat did', async () => {
    const { send, hook, base } = mount({ rollAck: { at: Date.now() - 60000 } });
    hook.rerender({ ...base, restartAt: Date.now() });
    await tick(2999);
    expect(send).not.toHaveBeenCalled();
    await tick(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('a restart waits at least 600 ms when the beat is 0', async () => {
    const { send } = mount({
      table: withBeat(ANA_UNDER_CUP, 0),
      restartAt: Date.now(),
    });
    await tick(599);
    expect(send).not.toHaveBeenCalled();
    await tick(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  describe('a roll is told by what identifies it, not by its faces', () => {
    const turnedFaces = underCupOf(ANA_UNDER_CUP, ANA, [2, 1, 6, 2]); // a turn landed: a face changed
    const newRoll = create(GameTableSchema, {
      ...ANA_UNDER_CUP,
      hand: {
        ...ANA_UNDER_CUP.hand!,
        seats: ANA_UNDER_CUP.hand!.seats.map((s) =>
          s.memberId === ANA ? { ...s, kept: [3, 1], rolled: [4, 2, 6] } : s
        ),
      },
    });

    it('a new roll in the same hand is a new key, and a turn is not', () => {
      expect(myCupKey(ANA_UNDER_CUP, ANA)).not.toBeNull(); // positive first
      expect(myCupKey(newRoll, ANA)).not.toBe(myCupKey(ANA_UNDER_CUP, ANA));
      expect(myCupKey(turnedFaces, ANA)).toBe(myCupKey(ANA_UNDER_CUP, ANA));
    });

    it('the Show is sent for a new roll in the same hand', async () => {
      const { send, hook, base } = mount();
      await tick(3000);
      expect(send).toHaveBeenCalledTimes(1);
      hook.rerender({ ...base, table: newRoll, rollAck: { at: Date.now() } });
      await tick(3000);
      expect(send).toHaveBeenCalledTimes(2);
    });

    it('a turn landing does not send a second Show', async () => {
      const { send, hook, base } = mount();
      await tick(3000);
      expect(send).toHaveBeenCalledTimes(1);
      hook.rerender({ ...base, table: turnedFaces });
      await tick(60000);
      expect(send).toHaveBeenCalledTimes(1);
    });

    it('with two tabs, tab 2 does not Show again because tab 1’s turn landed', async () => {
      // Tab 2 loaded with the cup down (no roll answer on record): it shows at once.
      const tab2 = mount({ rollAck: null });
      await tick(0);
      expect(tab2.send).toHaveBeenCalledTimes(1);
      // Tab 1 turns a die; the new face reaches tab 2's table.
      tab2.hook.rerender({ ...tab2.base, table: turnedFaces });
      await tick(60000);
      expect(tab2.send).toHaveBeenCalledTimes(1);
    });
  });
});

describe('useCupShow, a table out of sight', () => {
  it('a Show answered "no such table" is reported once and never tried again', async () => {
    const send = vi
      .fn()
      .mockRejectedValue(new Error('[not_found] table move: no such table'));
    const { onFail } = mount({ send });
    await tick(3000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 20; i++) await tick(3001); // beat after beat
    expect(send).toHaveBeenCalledTimes(1); // nothing loops
    expect(onFail).toHaveBeenCalledTimes(1);
  });
});

// The server's clock is its own: the client waits `not_before - as_of`, counted
// from when the answer arrived, and never reads not_before against its own clock.
const SERVER_NOW = 1_800_000_000_000;
function showAnswer(
  arrivedAt: number,
  over: { asOfMs?: number | null; waitMs?: number | null; seq?: number } = {}
): ViewerAnswer {
  const asOfMs = over.asOfMs === undefined ? SERVER_NOW : over.asOfMs;
  const waitMs = over.waitMs === undefined ? 3000 : over.waitMs;
  return {
    offers: offers(
      offer(TableMoveSend.SHOW, {
        move: 'show',
        notBefore:
          waitMs === null ? undefined : timestampFromMs(SERVER_NOW + waitMs),
      })
    ),
    asOf: asOfMs === null ? undefined : timestampFromMs(asOfMs),
    arrivedAt,
    seq: over.seq ?? 1,
  };
}

describe('useCupShow, the wait is the server clock (rpg-project#1621)', () => {
  it.each([
    ['a client clock 10 s behind the server', SERVER_NOW - 10_000],
    ['a client clock 10 s ahead of the server', SERVER_NOW + 10_000],
  ])(
    'the show waits not_before minus as_of, whatever the clock says (%s)',
    async (_n, clock) => {
      vi.setSystemTime(clock);
      const { send } = mount({
        rollAck: null,
        answer: showAnswer(Date.now()),
      });
      await tick(2999);
      expect(send).not.toHaveBeenCalled();
      await tick(1);
      expect(send).toHaveBeenCalledTimes(1);
    }
  );

  it('counts the wait from when the answer arrived, not from when it was built', async () => {
    vi.setSystemTime(SERVER_NOW);
    const { send } = mount({
      rollAck: null,
      answer: showAnswer(Date.now() - 1000),
    });
    await tick(1999);
    expect(send).not.toHaveBeenCalled();
    await tick(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('a second answer for the same roll does not push the show later, nor pull it earlier', async () => {
    vi.setSystemTime(SERVER_NOW);
    const t0 = Date.now();
    const { send, hook, base } = mount({
      rollAck: null,
      answer: showAnswer(t0),
    });
    await tick(1000);
    // A re-read lands a second later: the server built it 600 ms after the
    // first, so 2400 ms of the wait remain by its clock, counted from now.
    hook.rerender({
      ...base,
      rollAck: null,
      answer: showAnswer(Date.now(), {
        asOfMs: SERVER_NOW + 600,
        seq: 2,
      }),
    });
    await tick(1999);
    expect(send).not.toHaveBeenCalled();
    await tick(1);
    expect(send).toHaveBeenCalledTimes(1);
    await tick(10_000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('with offers present and no show listed, nothing is sent (positive first: listed, it is)', async () => {
    const listed = mount({
      rollAck: null,
      answer: showAnswer(Date.now(), { waitMs: null }),
    });
    await tick(0);
    expect(listed.send).toHaveBeenCalledTimes(1);
    const none = mount({
      rollAck: null,
      answer: {
        offers: offers(offer(TableMoveSend.LEAVE)),
        arrivedAt: Date.now(),
        seq: 1,
      },
    });
    await tick(20_000);
    expect(none.send).not.toHaveBeenCalled();
  });

  it('with no as_of it does not compute a wait from not_before: it keeps the beat from the roll answer', async () => {
    vi.setSystemTime(SERVER_NOW);
    const { send } = mount({
      rollAck: { at: Date.now() },
      answer: showAnswer(Date.now(), { asOfMs: null, waitMs: 9000 }),
    });
    await tick(2999);
    expect(send).not.toHaveBeenCalled();
    await tick(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('with no offers at all it behaves as it did: the beat from the roll answer', async () => {
    const { send } = mount({ answer: { arrivedAt: Date.now(), seq: 1 } });
    await tick(2999);
    expect(send).not.toHaveBeenCalled();
    await tick(1);
    expect(send).toHaveBeenCalledTimes(1);
  });
});

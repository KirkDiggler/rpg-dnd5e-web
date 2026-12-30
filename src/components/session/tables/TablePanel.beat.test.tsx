import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { TableMoveSend as S } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TablePanel } from './TablePanel';
import {
  ANA,
  ANA_ACTIVE,
  ANA_UNDER_CUP,
  BO_UNDER_CUP,
  NAMES,
  offer,
  offers,
  withBeat,
} from './tables.test-fixtures';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const advance = async (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string) => fireEvent.click(button(name));
function cup(beat: number) {
  const now = Date.now();
  return {
    table: withBeat(ANA_UNDER_CUP, beat),
    viewerMember: ANA,
    memberNames: NAMES,
    playing: null,
    busy: false,
    onMove: vi.fn(),
    onTurn: vi.fn().mockResolvedValue(undefined),
    onShow: vi.fn().mockResolvedValue(undefined),
    rollAck: { at: now },
    answer: {
      seq: 1,
      arrivedAt: now,
      asOf: timestampFromMs(10000),
      offers: offers(
        offer(S.SHOW, { notBefore: timestampFromMs(10000 + beat * 1000) }),
        offer(S.TURN, {
          pieces: [0],
          faces: [1, 3, 5],
          move: 'palm',
          usesLeft: 1,
        })
      ),
    },
  };
}
it.each([2, 3])(
  'opens Show after %is but waits for a click; keeps only after the public reveal',
  async (beat) => {
    const p = cup(beat);
    const view = render(<TablePanel {...p} />);
    expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
    expect(screen.queryByText(/Pick the dice/)).toBeNull();
    await advance(beat * 1000 - 1);
    expect(button('Show').disabled).toBe(true);
    click('Show');
    await advance(1);
    expect(button('Show').disabled).toBe(false);
    await advance(8000);
    expect(p.onShow).not.toHaveBeenCalled();
    click('Show');
    await advance(1);
    expect(p.onShow).toHaveBeenCalledTimes(1);
    expect(p.onMove).not.toHaveBeenCalled();
    view.rerender(
      <TablePanel
        {...p}
        table={ANA_ACTIVE}
        answer={{
          ...p.answer,
          seq: 2,
          offers: offers(offer(S.KEEP, { atLeast: 1 })),
        }}
      />
    );
    expect(button('Keep').disabled).toBe(true);
    click('Die showing 5');
    click('Keep');
    expect(p.onMove).toHaveBeenCalledWith({
      case: 'keep',
      value: { picks: [0] },
    });
  }
);
it('turns only offered faces, preserves a picker past the beat, and does not restart the wait after Palm', async () => {
  const p = cup(3);
  const view = render(<TablePanel {...p} />);
  expect(screen.queryByRole('button', { name: 'Turn die 1' })).toBeNull();
  expect(screen.getByText(/Tap a die to turn/)).toBeTruthy();
  click('Die showing 5');
  expect(button('Turn to 5').disabled).toBe(true);
  expect(button('Turn to 2').disabled).toBe(true);
  await advance(4500);
  expect(p.onShow).not.toHaveBeenCalled();
  click('Turn to 3');
  await advance(1);
  expect(p.onTurn).toHaveBeenCalledWith(
    0,
    3,
    expect.objectContaining({ move: 'palm' })
  );
  view.rerender(
    <TablePanel
      {...p}
      answer={{ ...p.answer, seq: 2, offers: offers(offer(S.SHOW)) }}
    />
  );
  expect(button('Show').disabled).toBe(false);
  click('Show');
  await advance(1);
  expect(p.onShow).toHaveBeenCalledTimes(1);
});
it('uses the remaining server interval, not a new full beat, and suppresses stale and witness actions', async () => {
  const p = cup(3);
  p.answer.asOf = timestampFromMs(12500);
  const view = render(<TablePanel {...p} />);
  await advance(499);
  expect(button('Show').disabled).toBe(true);
  await advance(1);
  expect(button('Show').disabled).toBe(false);
  view.rerender(<TablePanel {...p} behind />);
  expect(button('Show').disabled).toBe(true);
  view.rerender(
    <TablePanel {...p} answer={{ ...p.answer, seq: 2, offers: offers() }} />
  );
  expect(screen.queryByRole('button', { name: 'Show' })).toBeNull();
  view.rerender(<TablePanel {...p} table={BO_UNDER_CUP} />);
  expect(screen.queryByRole('button', { name: 'Show' })).toBeNull();
  await advance(6000);
  expect(p.onShow).not.toHaveBeenCalled();
});

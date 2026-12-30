import {
  TableMoveSend,
  type TableMoveOffer,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ViewerAnswer } from './tableOffers';
import { TablePanel, type TablePanelProps } from './TablePanel';
import {
  ANA,
  ANA_ACTIVE,
  ANA_UNDER_CUP,
  BETWEEN_HANDS,
  GUARD_ACTIVE,
  NAMES,
  offer,
  offers,
  withSeatFlags,
  withTurnCheat,
} from './tables.test-fixtures';

const S = TableMoveSend;
let seq = 0;
/** The viewer's last answer, with offers PRESENT: the whole list. */
function said(...moves: TableMoveOffer[]): ViewerAnswer {
  return { offers: offers(...moves), arrivedAt: Date.now(), seq: ++seq };
}

function panel(over: Partial<TablePanelProps> = {}) {
  const onMove = vi.fn();
  const view = render(
    <TablePanel
      table={BETWEEN_HANDS}
      viewerMember={ANA}
      memberNames={NAMES}
      playing={null}
      busy={false}
      onMove={onMove}
      {...over}
    />
  );
  return { onMove, view };
}
const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement;
const maybe = (name: string) =>
  screen.queryByRole('button', { name }) as HTMLButtonElement | null;
const dice = () => screen.queryAllByRole('button', { name: /^Die showing/ });
const turnButtons = () =>
  screen.queryAllByRole('button', { name: /^Turn die \d$/ });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('TablePanel draws the server offers (rpg-project#1621)', () => {
  it('offers only what the server offered: positive first, then none', () => {
    panel({
      answer: said(offer(S.DEAL), offer(S.SIT_OUT), offer(S.LEAVE)),
    });
    expect(button('Deal').disabled).toBe(false);
    expect(button('Sit out').disabled).toBe(false);
    expect(button('Leave').disabled).toBe(false);
    cleanup();
    panel({ answer: said() });
    expect(button('Deal').disabled).toBe(true);
    expect(maybe('Sit out')).toBeNull();
    expect(maybe('Deal me in')).toBeNull();
    expect(maybe('Leave')).toBeNull();
    expect(maybe('Watch')).toBeNull();
  });

  it('keeps the table-only controls when the server sent no offers', () => {
    panel({ answer: { arrivedAt: Date.now(), seq: ++seq } });
    expect(button('Deal').disabled).toBe(false);
    expect(button('Sit out').disabled).toBe(false);
    expect(button('Leave').disabled).toBe(false);
  });

  it("keep needs the offer's at_least", () => {
    const { onMove } = panel({
      table: ANA_ACTIVE,
      answer: said(offer(S.KEEP, { atLeast: 2 })),
    });
    fireEvent.click(dice()[1]!);
    expect(button('Keep').disabled).toBe(true);
    fireEvent.click(dice()[3]!);
    expect(button('Keep').disabled).toBe(false);
    fireEvent.click(button('Keep'));
    expect(onMove).toHaveBeenCalledWith({
      case: 'keep',
      value: { picks: [1, 3] },
    });
  });

  it('the palm click sends turn, and the picker lists only the offer’s dice and faces', async () => {
    const onTurn = vi.fn().mockResolvedValue(undefined);
    panel({
      table: withTurnCheat(ANA_UNDER_CUP), // dice 5 1 6 2
      onTurn,
      answer: said(
        offer(S.TURN, {
          move: 'palm',
          skill: 'dnd5e:skill:sleight-of-hand',
          pieces: [0, 2],
          faces: [2, 4, 5],
        })
      ),
    });
    expect(turnButtons().map((b) => b.getAttribute('aria-label'))).toEqual([
      'Turn die 1',
      'Turn die 3',
    ]);
    fireEvent.click(button('Turn die 1')); // shows a 5
    const faces = screen
      .getAllByRole('button', { name: /^Turn to \d$/ })
      .map((b) => b.textContent);
    expect(faces).toEqual(['2', '4']); // the die's own face is not drawn
    await act(async () => {
      fireEvent.click(button('Turn to 4'));
    });
    expect(onTurn).toHaveBeenCalledWith(0, 4, {
      timeoutMs: 5000,
      move: 'palm',
    });
  });

  it('a table that lists a cheat draws no Turn unless the server offers one; present and empty draws none', () => {
    const onTurn = vi.fn().mockResolvedValue(undefined);
    panel({
      table: withTurnCheat(ANA_UNDER_CUP),
      onTurn,
      answer: said(offer(S.TURN, { move: 'palm', pieces: [1], faces: [3] })),
    });
    expect(turnButtons()).toHaveLength(1); // positive first
    cleanup();
    panel({ table: withTurnCheat(ANA_UNDER_CUP), onTurn, answer: said() });
    expect(turnButtons()).toHaveLength(0);
  });

  it('turns left come from the offer: a number is drawn, absent is no limit', () => {
    const cupped = withTurnCheat(ANA_UNDER_CUP);
    panel({
      table: cupped,
      onTurn: vi.fn(),
      answer: said(
        offer(S.TURN, { move: 'palm', pieces: [0], faces: [1], usesLeft: 1 })
      ),
    });
    expect(screen.getByTestId('table-turns-left').textContent).toBe(
      'Turns left this hand: 1'
    );
    cleanup();
    panel({
      table: cupped,
      onTurn: vi.fn(),
      answer: said(offer(S.TURN, { move: 'palm', pieces: [0], faces: [1] })),
    });
    expect(screen.queryByTestId('table-turns-left')).toBeNull();
  });

  it('a player waiting for the turn sees Watch only when the server offers it', () => {
    panel({ table: GUARD_ACTIVE, answer: said(offer(S.WATCH)) });
    expect(button('Watch').disabled).toBe(false);
    cleanup();
    panel({ table: GUARD_ACTIVE, answer: said(offer(S.LEAVE)) });
    expect(maybe('Watch')).toBeNull();
    // Offers say watch though my seat once watched: the offer is the truth.
    cleanup();
    panel({
      table: withSeatFlags(GUARD_ACTIVE, ANA, { watching: true }),
      answer: said(offer(S.WATCH)),
    });
    expect(maybe('Watch')).not.toBeNull();
  });

  it('a timed Show waits for a click and is available only while the server lists it', async () => {
    vi.useFakeTimers();
    const onShow = vi.fn().mockResolvedValue(undefined);
    panel({
      table: ANA_UNDER_CUP,
      onShow,
      rollAck: null,
      answer: said(offer(S.LEAVE)),
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(onShow).not.toHaveBeenCalled();
    expect(maybe('Show')).toBeNull();
    cleanup();
    panel({
      table: ANA_UNDER_CUP,
      onShow,
      rollAck: null,
      answer: said(offer(S.SHOW)),
    });
    expect(onShow).not.toHaveBeenCalled();
    fireEvent.click(button('Show'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(onShow).toHaveBeenCalledTimes(1);
  });

  describe('a keep queued under the cup', () => {
    it('is armed under the cup and goes only once the server lists keep', () => {
      const { onMove, view } = panel({
        table: ANA_UNDER_CUP,
        answer: said(offer(S.SHOW)),
      });
      fireEvent.click(dice()[0]!);
      fireEvent.click(button('Keep'));
      expect(button('Keeping when the cup lifts…')).toBeTruthy();
      expect(onMove).not.toHaveBeenCalled();
      // The cup lifts, but the answer that lists the keep has not come: wait.
      const lifted = withSeatFlags(ANA_ACTIVE, ANA, {});
      view.rerender(
        <TablePanel
          table={lifted}
          viewerMember={ANA}
          memberNames={NAMES}
          playing={null}
          busy={false}
          onMove={onMove}
          answer={said(offer(S.SHOW))}
        />
      );
      expect(onMove).not.toHaveBeenCalled();
    });

    it('goes with the picks when the next answer lists it, and is dropped when a newer answer does not', () => {
      const start = said(offer(S.SHOW));
      const make = (answer: ViewerAnswer, onMove: () => void) => (
        <TablePanel
          table={ANA_ACTIVE}
          viewerMember={ANA}
          memberNames={NAMES}
          playing={null}
          busy={false}
          onMove={onMove}
          answer={answer}
        />
      );
      const onMove = vi.fn();
      const view = render(
        <TablePanel
          table={ANA_UNDER_CUP}
          viewerMember={ANA}
          memberNames={NAMES}
          playing={null}
          busy={false}
          onMove={onMove}
          answer={start}
        />
      );
      fireEvent.click(dice()[2]!);
      fireEvent.click(button('Keep'));
      view.rerender(make(start, onMove)); // lifted, answer not yet newer
      expect(onMove).not.toHaveBeenCalled();
      view.rerender(make(said(offer(S.KEEP, { atLeast: 1 })), onMove));
      expect(onMove).toHaveBeenCalledWith({
        case: 'keep',
        value: { picks: [2] },
      });
      // And the other way: a newer answer that lists no keep drops it.
      cleanup();
      const onMove2 = vi.fn();
      const view2 = render(
        <TablePanel
          table={ANA_UNDER_CUP}
          viewerMember={ANA}
          memberNames={NAMES}
          playing={null}
          busy={false}
          onMove={onMove2}
          answer={start}
        />
      );
      fireEvent.click(dice()[2]!);
      fireEvent.click(button('Keep'));
      view2.rerender(make(start, onMove2));
      view2.rerender(make(said(offer(S.LEAVE)), onMove2));
      expect(onMove2).not.toHaveBeenCalled();
      expect(maybe('Keeping when the cup lifts…')).toBeNull();
    });
  });
});

describe('TablePanel review fixes (rpg-project#1621)', () => {
  const mk = (
    table: TablePanelProps['table'],
    answer: ViewerAnswer,
    onMove: () => void,
    extra: Partial<TablePanelProps> = {}
  ) => (
    <TablePanel
      table={table}
      viewerMember={ANA}
      memberNames={NAMES}
      playing={null}
      busy={false}
      onMove={onMove}
      answer={answer}
      {...extra}
    />
  );
  const lifted = withSeatFlags(ANA_ACTIVE, ANA, {});

  it('a press while a keep is queued cancels it, even after the cup lifted, and sends nothing', () => {
    // A: the keep is not listed yet.
    const onMove = vi.fn();
    const a = said(offer(S.SHOW));
    const view = render(mk(ANA_UNDER_CUP, a, onMove));
    fireEvent.click(dice()[0]!);
    fireEvent.click(button('Keep'));
    view.rerender(mk(lifted, a, onMove));
    fireEvent.click(button('Keeping when the cup lifts…'));
    expect(onMove).not.toHaveBeenCalled();
    expect(maybe('Keeping when the cup lifts…')).toBeNull();
    cleanup();
    // A2: a keep is listed but needs two and one is picked.
    const onMove2 = vi.fn();
    const view2 = render(mk(ANA_UNDER_CUP, a, onMove2));
    fireEvent.click(dice()[0]!);
    fireEvent.click(button('Keep'));
    view2.rerender(mk(lifted, a, onMove2));
    view2.rerender(mk(lifted, said(offer(S.KEEP, { atLeast: 2 })), onMove2));
    expect(onMove2).not.toHaveBeenCalled();
    const queued = maybe('Keeping when the cup lifts…');
    if (queued) fireEvent.click(queued);
    expect(onMove2).not.toHaveBeenCalled();
  });

  it('no table move is sent unless the latest offers list it', async () => {
    vi.useFakeTimers();
    const onMove = vi.fn();
    const onShow = vi.fn().mockResolvedValue(undefined);
    const onTurn = vi.fn().mockResolvedValue(undefined);
    const none = said(offer(S.LEAVE)); // lists leave only: leave is the one exception
    const tables = [
      BETWEEN_HANDS,
      ANA_ACTIVE,
      GUARD_ACTIVE,
      withTurnCheat(ANA_UNDER_CUP),
    ];
    for (const table of tables) {
      const view = render(
        mk(table, none, onMove, { onShow, onTurn, rollAck: null })
      );
      for (const d of dice()) fireEvent.click(d);
      // Every control there is, twice (a double click), and the queued keep.
      for (const b of screen.queryAllByRole('button')) {
        if (b.textContent === 'Leave') continue;
        fireEvent.click(b);
        fireEvent.click(b);
      }
      view.rerender(
        mk(lifted, none, onMove, { onShow, onTurn, rollAck: null })
      );
      for (const b of screen.queryAllByRole('button')) {
        if (b.textContent === 'Leave') continue;
        fireEvent.click(b);
        fireEvent.click(b);
      }
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30_000);
      });
      cleanup();
    }
    expect(onMove).not.toHaveBeenCalled();
    expect(onShow).not.toHaveBeenCalled();
    expect(onTurn).not.toHaveBeenCalled();
    // Positive first: the one it lists is sent.
    render(mk(BETWEEN_HANDS, none, onMove));
    fireEvent.click(button('Leave'));
    expect(onMove).toHaveBeenCalledWith({ case: 'leave', value: {} });
  });

  it('with offers present and no turn listed, no "No turns left" is drawn from my seat', () => {
    const cupped = withSeatFlags(withTurnCheat(ANA_UNDER_CUP), ANA, {
      turned: true,
      turnsLeft: 0,
    });
    panel({ table: cupped, onTurn: vi.fn(), answer: said(offer(S.SHOW)) });
    expect(screen.queryByTestId('table-turns-left')).toBeNull();
  });

  it('with offers present the keep hint takes no minimum from the game', () => {
    panel({ table: ANA_UNDER_CUP, answer: said(offer(S.SHOW)) });
    expect(screen.getByText('Pick the dice you keep')).toBeTruthy();
  });

  it('the face picker closes when a newer offer drops its die', async () => {
    const onTurn = vi.fn().mockResolvedValue(undefined);
    const cupped = withTurnCheat(ANA_UNDER_CUP);
    const both = said(
      offer(S.TURN, { move: 'palm', pieces: [0, 2], faces: [2, 4] })
    );
    const view = render(mk(cupped, both, vi.fn(), { onTurn }));
    fireEvent.click(button('Turn die 3'));
    expect(screen.getByTestId('turn-picker')).toBeTruthy();
    view.rerender(
      mk(
        cupped,
        said(offer(S.TURN, { move: 'palm', pieces: [0], faces: [2, 4] })),
        vi.fn(),
        { onTurn }
      )
    );
    expect(screen.queryByTestId('turn-picker')).toBeNull();
    expect(screen.queryAllByRole('button', { name: /^Turn to/ })).toHaveLength(
      0
    );
  });
});

describe('TablePanel sends the nudge (rpg-project#1636)', () => {
  it('sends play_on by itself while the table offers it, and not when it does not', async () => {
    vi.useFakeTimers();
    const onPlayOn = vi.fn().mockResolvedValue(undefined);
    panel({
      onPlayOn,
      answer: said(offer(S.PLAY_ON, { move: 'play_on' })),
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(onPlayOn).toHaveBeenCalledTimes(1);
    cleanup();
    const none = vi.fn().mockResolvedValue(undefined);
    panel({ onPlayOn: none, answer: said(offer(S.LEAVE)) });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(none).not.toHaveBeenCalled();
  });
});

import { tagStepActId } from '@/api/useTables';
import { create } from '@bufbuild/protobuf';
import {
  RollSchema,
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  GameTableSchema,
  type GameTable,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { TablePanel, type TablePanelProps } from './TablePanel';
import {
  ANA,
  ANA_ACTIVE,
  ANA_UNDER_CUP,
  BETWEEN_HANDS,
  BETWEEN_HANDS_WITH_RESULT,
  BO,
  BO_UNDER_CUP,
  DOV,
  GUARD_ACTIVE,
  NAMES,
  RESULT_ANA_WINS,
  RESULT_BO_WINS,
  underCupOf,
  withSeatFlags,
  withTurnCheat,
} from './tables.test-fixtures';
import { useTurnNotice } from './useTurnNotice';

function panel(over: Partial<TablePanelProps> = {}) {
  const onMove = vi.fn();
  render(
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
  return onMove;
}
const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement;
const diceButtons = () =>
  screen.queryAllByRole('button', { name: /^Die showing/ });

describe('TablePanel', () => {
  it('between hands only Deal, Sit out and Leave are live', () => {
    panel();
    expect(button('Deal').disabled).toBe(false);
    expect(button('Sit out').disabled).toBe(false);
    expect(button('Leave').disabled).toBe(false);
    expect(button('Roll').disabled).toBe(true);
    expect(button('Keep').disabled).toBe(true);
    expect(screen.queryByTestId('table-dice')).toBeNull();
    expect(screen.getByTestId('table-status').textContent).toContain(
      'Between hands: any seated player can deal'
    );
    expect(screen.getByText(/Stake 2 sp a hand/).textContent).toContain(
      'Stake 2 sp a hand · Hands played 2'
    );
  });

  it('Deal sends a deal', () => {
    const onMove = panel();
    fireEvent.click(button('Deal'));
    expect(onMove).toHaveBeenCalledWith({ case: 'deal', value: {} });
  });

  it('Sit out sends sit out, Deal me in sends sit in', () => {
    const onMove = panel();
    fireEvent.click(button('Sit out'));
    expect(onMove).toHaveBeenCalledWith({
      case: 'sitOut',
      value: { out: true },
    });
  });

  it('Deal me in sends sit in', () => {
    const out = create(GameTableSchema, {
      ...BETWEEN_HANDS,
      seats: BETWEEN_HANDS.seats.map((s) =>
        s.memberId === ANA ? { ...s, sittingOut: true } : s
      ),
    });
    const onMove = panel({ table: out });
    fireEvent.click(button('Deal me in'));
    expect(onMove).toHaveBeenCalledWith({
      case: 'sitOut',
      value: { out: false },
    });
  });

  it('while you sit out Deal is off with the reason, and Deal me in stays offered', () => {
    const out = create(GameTableSchema, {
      ...BETWEEN_HANDS,
      seats: BETWEEN_HANDS.seats.map((s) =>
        s.memberId === ANA ? { ...s, sittingOut: true } : s
      ),
    });
    panel({ table: out });
    expect(button('Deal').disabled).toBe(true);
    expect(button('Deal me in').disabled).toBe(false);
    expect(screen.getByTestId('table-deal-note').textContent).toBe(
      'You are sitting out. Another seated player deals, or deal yourself in.'
    );
  });

  it('seated and dealt in there is no deal note', () => {
    panel();
    expect(screen.queryByTestId('table-deal-note')).toBeNull();
  });

  it('a refused move shows its sentence in the panel', () => {
    panel({ notice: 'It is not your turn.' });
    expect(screen.getByTestId('table-notice').textContent).toBe(
      'It is not your turn.'
    );
  });

  it('on your turn you pick dice and Keep sends their indexes', () => {
    const onMove = panel({ table: ANA_ACTIVE });
    expect(diceButtons()).toHaveLength(4);
    expect(button('Keep').disabled).toBe(true);
    fireEvent.click(diceButtons()[3]!);
    fireEvent.click(diceButtons()[1]!);
    expect(button('Keep').disabled).toBe(false);
    fireEvent.click(button('Keep'));
    expect(onMove).toHaveBeenCalledWith({
      case: 'keep',
      value: { picks: [1, 3] },
    });
  });

  it("the totals shown are the server's", () => {
    const t = create(GameTableSchema, {
      ...ANA_ACTIVE,
      hand: {
        ...ANA_ACTIVE.hand!,
        seats: ANA_ACTIVE.hand!.seats.map((s) =>
          s.memberId === DOV ? { ...s, total: 99 } : s
        ),
      },
    });
    panel({ table: t });
    expect(screen.getByTestId(`table-seat-${DOV}`).textContent).toContain(
      'Total 99'
    );
  });

  it("a guard's turn leaves you nothing to press but Sit out and Leave", () => {
    panel({ table: GUARD_ACTIVE });
    expect(button('Deal').disabled).toBe(true);
    expect(button('Roll').disabled).toBe(true);
    expect(button('Keep').disabled).toBe(true);
    const dice = screen.getByTestId('table-dice');
    expect(within(dice).getAllByRole('img')).toHaveLength(4);
    expect(diceButtons()).toHaveLength(0);
    // The step line says what Bo did; the dice area does not say it again.
    expect(dice.textContent).not.toContain('Bo rolled');
    expect(screen.getByTestId('table-status').textContent).toContain(
      "Bo's turn"
    );
  });

  it("a seat shows its badges, a guard's purse and your own coins", () => {
    panel({ table: GUARD_ACTIVE, walletCopper: 125 });
    const dov = screen.getByTestId(`table-seat-${DOV}`);
    expect(dov.textContent).toContain('Button');
    expect(dov.textContent).toContain('Done');
    expect(dov.textContent).toContain('2 gp 1 ep');
    const ana = screen.getByTestId(`table-seat-${ANA}`);
    expect(ana.textContent).toContain('You');
    expect(ana.textContent).toContain('1 gp 2 sp 5 cp');
    expect(ana.textContent).toContain('Done');
    const bo = screen.getByTestId(`table-seat-${BO}`);
    expect(bo.textContent).toContain('Turn');
    expect(bo.textContent).toContain('3 gp');
    expect(screen.getByText(/Pot 1 ep 1 sp/)).toBeTruthy();
  });

  it('no move is live while the shown table is behind the latest one', () => {
    panel({ table: ANA_ACTIVE, behind: true });
    for (const name of ['Deal', 'Roll', 'Keep', 'Sit out', 'Leave']) {
      expect(button(name).disabled).toBe(true);
    }
  });

  it('the played step line is announced politely', () => {
    panel({
      playing: create(TableStepActSchema, {
        kind: TableStepKind.SAT,
        seatMemberId: ANA,
      }),
    });
    expect(screen.getByTestId('table-step').getAttribute('aria-live')).toBe(
      'polite'
    );
  });

  it('between hands with a result the result shows and Deal reads Deal the next hand', () => {
    panel({ table: BETWEEN_HANDS_WITH_RESULT });
    expect(screen.getByTestId('table-result').textContent).toBe(
      'You win 1 ep 1 sp with a total of 0'
    );
    expect(screen.getByTestId('table-status').textContent).toBe(
      'Hand 3 is over'
    );
    expect(button('Deal the next hand').disabled).toBe(false);
  });

  it('while steps are still queued the result waits', () => {
    panel({ table: BETWEEN_HANDS_WITH_RESULT, behind: true });
    expect(screen.queryByTestId('table-result')).toBeNull();
    expect(screen.getByTestId('table-status').textContent).toBe(
      'Between hands: any seated player can deal'
    );
  });

  it('once a hand is dealt the result is gone', () => {
    const dealt = create(GameTableSchema, {
      ...ANA_ACTIVE,
      lastHand: BETWEEN_HANDS_WITH_RESULT.lastHand,
    });
    panel({ table: dealt });
    expect(screen.queryByTestId('table-result')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Deal the next hand' })
    ).toBeNull();
  });

  it('Leave and Sit out stay offered under a result', () => {
    panel({ table: BETWEEN_HANDS_WITH_RESULT });
    expect(button('Leave').disabled).toBe(false);
    expect(button('Sit out').disabled).toBe(false);
  });

  it('without a result Deal reads Deal', () => {
    panel();
    expect(screen.getByRole('button', { name: 'Deal' })).toBeTruthy();
    expect(screen.queryByTestId('table-result')).toBeNull();
  });

  it("the hands list shows the source's rows, never the shown table's pastHands", () => {
    const shown = create(GameTableSchema, {
      ...BETWEEN_HANDS_WITH_RESULT,
      pastHands: [],
    });
    panel({
      table: shown,
      pastHands: {
        hands: () => [RESULT_ANA_WINS, RESULT_BO_WINS],
        read: vi.fn().mockResolvedValue(undefined),
        error: null,
      },
    });
    expect(screen.getByTestId('table-hand-3').textContent).toContain('Hand 3');
    expect(screen.getByTestId('table-hand-2').textContent).toContain('Hand 2');
    expect(screen.queryByText('No hands finished yet this sitting')).toBeNull();
  });

  it('busy disables every control', () => {
    panel({ busy: true });
    for (const b of screen.getAllByRole('button'))
      expect((b as HTMLButtonElement).disabled).toBe(true);
  });

  it('the step being played is one line', () => {
    panel({
      table: GUARD_ACTIVE,
      playing: create(TableStepActSchema, {
        kind: TableStepKind.ROLLED,
        seatMemberId: BO,
        faces: [4, 4, 2, 6],
      }),
    });
    expect(screen.getByTestId('table-step').textContent).toContain(
      'Bo rolls 4, 4, 2, 6'
    );
  });
});

describe('TablePanel, the cup', () => {
  it('my dice show to me under the cup, with a line that the table has not seen them', () => {
    panel({ table: ANA_UNDER_CUP });
    // Under my own cup the dice are pickable, as after the show.
    expect(diceButtons()).toHaveLength(4);
    const dice = screen.getByTestId('table-dice');
    expect(dice.textContent).toContain(
      'Your roll is under the cup. The table has not seen it yet.'
    );
  });

  it('Roll and Keep are off under the cup, and on without it', () => {
    panel({ table: ANA_ACTIVE });
    expect(button('Keep').disabled).toBe(true); // nothing picked
    cleanup();
    panel({ table: ANA_UNDER_CUP });
    expect(button('Roll').disabled).toBe(true);
    expect(button('Keep').disabled).toBe(true);
  });

  it('another seat under the cup shows a cup and no dice, where a shown seat shows dice', () => {
    panel({ table: BO_UNDER_CUP });
    // Positive first: a seat that has shown its dice draws them.
    expect(
      within(screen.getByTestId(`table-seat-${DOV}`)).getAllByRole('img').length
    ).toBeGreaterThan(0);
    expect(screen.getByTestId(`table-cup-${BO}`)).toBeTruthy();
    expect(screen.getByTestId(`table-cup-${BO}`).textContent).toBe(
      'Under the cup'
    );
    expect(
      within(screen.getByTestId('table-dice')).queryAllByRole('img')
    ).toHaveLength(0);
  });

  it('once the roll is shown the cup is gone and the dice appear', () => {
    panel({ table: GUARD_ACTIVE });
    expect(screen.queryByTestId(`table-cup-${BO}`)).toBeNull();
    expect(
      within(screen.getByTestId('table-dice')).getAllByRole('img').length
    ).toBeGreaterThan(0);
  });

  it('shows my roll by itself once, with no Show button', async () => {
    vi.useFakeTimers();
    const onShow = vi.fn().mockResolvedValue(undefined);
    panel({ table: ANA_UNDER_CUP, onShow, rollAck: { at: Date.now() } });
    expect(screen.queryByRole('button', { name: /^show$/i })).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(onShow).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("another seat's cup draws no dice even when its faces arrive", () => {
    // Positive first: a shown roll with the same faces draws them.
    panel({ table: GUARD_ACTIVE });
    expect(
      within(screen.getByTestId('table-dice')).getAllByRole('img')
    ).toHaveLength(4);
    cleanup();
    panel({ table: underCupOf(BO_UNDER_CUP, BO, [4, 4, 2, 6]) });
    expect(screen.getByTestId(`table-cup-${BO}`)).toBeTruthy();
    expect(
      within(screen.getByTestId('table-dice')).queryAllByRole('img')
    ).toHaveLength(0);
  });

  it('my own seat row draws no cup in place of my dice', () => {
    panel({ table: BO_UNDER_CUP });
    expect(screen.getByTestId(`table-cup-${BO}`)).toBeTruthy(); // drawn for another seat
    cleanup();
    panel({ table: ANA_UNDER_CUP });
    expect(screen.queryByTestId(`table-cup-${ANA}`)).toBeNull();
    expect(diceButtons()).toHaveLength(4);
  });

  it('one line while the cup is down: rolls under the cup, said once', () => {
    panel({
      table: BO_UNDER_CUP,
      playing: create(TableStepActSchema, {
        kind: TableStepKind.CUPPED,
        seatMemberId: BO,
      }),
    });
    const text = screen.getByTestId('table-panel').textContent ?? '';
    expect(text.match(/rolls under the cup/g)).toHaveLength(1);
    expect(text).not.toMatch(/Bo rolled/);
  });

  it('one line once shown: shows the faces, with no leftover rolled line', () => {
    panel({
      table: GUARD_ACTIVE,
      playing: create(TableStepActSchema, {
        kind: TableStepKind.SHOWN,
        seatMemberId: BO,
        faces: [4, 4, 2, 6],
      }),
    });
    const text = screen.getByTestId('table-panel').textContent ?? '';
    expect(text.match(/Bo shows 4, 4, 2, 6/g)).toHaveLength(1);
    expect(text).not.toMatch(/Bo rolled/);
  });

  it('the cup chip is words, not a picture', () => {
    panel({ table: BO_UNDER_CUP });
    expect(screen.getByTestId(`table-cup-${BO}`).textContent).not.toMatch(
      /\p{Extended_Pictographic}/u
    );
  });
});

describe('TablePanel, watch and turn', () => {
  const turnButtons = () =>
    screen.queryAllByRole('button', { name: /^Turn die \d$/ });

  it('Watch is offered in an open hand, sends watch, and goes once my seat says watching', () => {
    const onMove = panel({ table: ANA_ACTIVE });
    fireEvent.click(button('Watch'));
    expect(onMove).toHaveBeenCalledWith({ case: 'watch', value: {} });
    cleanup();
    panel({ table: withSeatFlags(ANA_ACTIVE, ANA, { watching: true }) });
    expect(screen.queryByRole('button', { name: 'Watch' })).toBeNull();
    cleanup();
    panel({ table: BETWEEN_HANDS });
    expect(screen.queryByRole('button', { name: 'Watch' })).toBeNull();
  });

  it("another seat's watching or turned flag draws nothing and changes nothing for me", () => {
    // Positive first: my own flag does change my panel.
    panel({ table: withSeatFlags(ANA_ACTIVE, ANA, { watching: true }) });
    expect(screen.queryByRole('button', { name: 'Watch' })).toBeNull();
    cleanup();
    const plain = ANA_ACTIVE;
    const flagged = withSeatFlags(ANA_ACTIVE, BO, {
      watching: true,
      turned: true,
    });
    panel({ table: plain });
    const before = screen.getByTestId(`table-seat-${BO}`).textContent;
    cleanup();
    panel({ table: flagged });
    expect(screen.getByTestId(`table-seat-${BO}`).textContent).toBe(before);
    expect(button('Watch').disabled).toBe(false);
    expect(screen.getByTestId('table-panel').textContent).not.toMatch(
      /watching|turned/i
    );
  });

  it('turn is offered only under my own cup when the table allows it', () => {
    const onTurn = vi.fn().mockResolvedValue(undefined);
    panel({ table: withTurnCheat(ANA_UNDER_CUP), onTurn });
    expect(turnButtons()).toHaveLength(4);
    cleanup();
    panel({ table: ANA_UNDER_CUP, onTurn }); // the table allows none
    expect(turnButtons()).toHaveLength(0);
    cleanup();
    panel({ table: withTurnCheat(ANA_ACTIVE), onTurn }); // not under my cup
    expect(turnButtons()).toHaveLength(0);
    cleanup();
    // Another seat's cup, even with its faces arriving, is not mine to turn.
    panel({
      table: withTurnCheat(underCupOf(BO_UNDER_CUP, BO, [4, 4, 2, 6])),
      onTurn,
    });
    expect(turnButtons()).toHaveLength(0);
    cleanup();
    // Having turned once does not hide it; a limit reached does.
    panel({
      table: withSeatFlags(withTurnCheat(ANA_UNDER_CUP), ANA, { turned: true }),
      onTurn,
    });
    expect(turnButtons()).toHaveLength(4);
    cleanup();
    panel({
      table: withSeatFlags(withTurnCheat(ANA_UNDER_CUP), ANA, {
        turned: true,
        turnsLeft: 0,
      }),
      onTurn,
    });
    expect(turnButtons()).toHaveLength(0);
  });

  it('the face picker offers the faces the game has, minus the die’s own, and Cancel closes it', () => {
    panel({
      table: withTurnCheat(ANA_UNDER_CUP),
      onTurn: vi.fn().mockResolvedValue(undefined),
    });
    expect(screen.queryByTestId('turn-picker')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Turn die 3' })); // a 6
    const faces = within(screen.getByTestId('turn-picker'))
      .getAllByRole('button', { name: /^Turn to \d$/ })
      .map((b) => b.textContent);
    expect(faces).toEqual(['1', '2', '3', '4', '5']);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('turn-picker')).toBeNull();
  });

  it('choosing a face sends the die index and the face', async () => {
    const onTurn = vi.fn().mockResolvedValue(undefined);
    panel({ table: withTurnCheat(ANA_UNDER_CUP), onTurn });
    fireEvent.click(screen.getByRole('button', { name: 'Turn die 3' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Turn to 1' }));
    });
    expect(onTurn).toHaveBeenCalledWith(2, 1, { timeoutMs: 5000 });
    expect(screen.queryByTestId('turn-picker')).toBeNull();
  });

  it('the face picker holds the auto-Show and releases it on cancel, at once once the beat has passed', async () => {
    vi.useFakeTimers();
    const onShow = vi.fn().mockResolvedValue(undefined);
    panel({
      table: withTurnCheat(ANA_UNDER_CUP),
      onShow,
      onTurn: vi.fn().mockResolvedValue(undefined),
      rollAck: { at: Date.now() },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Turn die 1' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000); // far past the 3 s beat
    });
    expect(onShow).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(onShow).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('closing the picker before the beat sends the Show at the beat', async () => {
    vi.useFakeTimers();
    const onShow = vi.fn().mockResolvedValue(undefined);
    panel({
      table: withTurnCheat(ANA_UNDER_CUP),
      onShow,
      onTurn: vi.fn().mockResolvedValue(undefined),
      rollAck: { at: Date.now() },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Turn die 1' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1999);
    });
    expect(onShow).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(onShow).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('the Show waits for the turn to be answered, then goes', async () => {
    vi.useFakeTimers();
    const onShow = vi.fn().mockResolvedValue(undefined);
    let answer: () => void = () => {};
    const onTurn = vi.fn(() => new Promise<void>((r) => (answer = r)));
    panel({
      table: withTurnCheat(ANA_UNDER_CUP),
      onShow,
      onTurn,
      rollAck: { at: Date.now() - 10000 },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Turn die 1' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Turn to 2' }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(onShow).not.toHaveBeenCalled(); // the turn is still in flight
    await act(async () => {
      answer();
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(onShow).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('the picker closes when my cup clears under it', () => {
    const view = render(
      <TablePanel
        table={withTurnCheat(ANA_UNDER_CUP)}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={null}
        busy={false}
        onTurn={vi.fn().mockResolvedValue(undefined)}
        onMove={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Turn die 1' }));
    expect(screen.getByTestId('turn-picker')).toBeTruthy();
    view.rerender(
      <TablePanel
        table={withTurnCheat(ANA_ACTIVE)}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={null}
        busy={false}
        onTurn={vi.fn().mockResolvedValue(undefined)}
        onMove={vi.fn()}
      />
    );
    expect(screen.queryByTestId('turn-picker')).toBeNull();
  });

  it('a picker left open when my cup cleared does not hold the next roll’s Show', async () => {
    vi.useFakeTimers();
    const onShow = vi.fn().mockResolvedValue(undefined);
    const props = (table: ReturnType<typeof withTurnCheat>) => (
      <TablePanel
        table={table}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={null}
        busy={false}
        onShow={onShow}
        rollAck={{ at: Date.now() }}
        onTurn={vi.fn().mockResolvedValue(undefined)}
        onMove={vi.fn()}
      />
    );
    const view = render(props(withTurnCheat(ANA_UNDER_CUP)));
    fireEvent.click(screen.getByRole('button', { name: 'Turn die 1' }));
    view.rerender(props(withTurnCheat(ANA_ACTIVE))); // the cup cleared
    view.rerender(
      props(withTurnCheat(underCupOf(ANA_UNDER_CUP, ANA, [2, 2, 3, 4])))
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(onShow).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe('TablePanel, my own flags and lines for the hand', () => {
  const nextHand = (t: GameTable) =>
    create(GameTableSchema, { ...t, handsPlayed: t.handsPlayed + 1 });
  const harness = (
    first: GameTable,
    playing: TablePanelProps['playing'] = null
  ) => {
    const onMove = vi.fn();
    const props = (
      table: GameTable,
      step: TablePanelProps['playing'] = null
    ) => (
      <TablePanel
        table={table}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={step}
        busy={false}
        onTurn={vi.fn().mockResolvedValue(undefined)}
        onMove={onMove}
      />
    );
    const view = render(props(first, playing));
    return {
      show: (table: GameTable, step: TablePanelProps['playing'] = null) =>
        view.rerender(props(table, step)),
    };
  };
  const watchOffered = () =>
    screen.queryByRole('button', { name: 'Watch' }) !== null;
  const turnOffered = () =>
    screen.queryAllByRole('button', { name: /^Turn die \d$/ }).length > 0;
  const step = (
    init: Parameters<typeof create<typeof TableStepActSchema>>[1]
  ) => create(TableStepActSchema, init);
  const rollOf = (total: number) =>
    create(RollSchema, { expression: '1d20+1', dice: [total - 1], total });

  it('Watch stays gone when a public step with no flags arrives, and comes back with the next hand', () => {
    const { show } = harness(ANA_ACTIVE);
    expect(watchOffered()).toBe(true); // positive first
    show(withSeatFlags(ANA_ACTIVE, ANA, { watching: true }));
    expect(watchOffered()).toBe(false);
    show(ANA_ACTIVE); // a public step's table: no flags for anyone
    expect(watchOffered()).toBe(false);
    show(withSeatFlags(ANA_ACTIVE, BO, {})); // another public step
    expect(watchOffered()).toBe(false);
    // A later table that says only `turned` does not undo that I am watching.
    show(withSeatFlags(ANA_ACTIVE, ANA, { turned: true }));
    expect(watchOffered()).toBe(false);
    show(nextHand(ANA_ACTIVE)); // the next hand is dealt
    expect(watchOffered()).toBe(true);
  });

  it('with no limit Turn stays offered after a turn, a show and a second roll in the same hand', () => {
    const cupped = withTurnCheat(ANA_UNDER_CUP);
    const { show } = harness(cupped);
    expect(turnOffered()).toBe(true); // positive first
    show(withSeatFlags(cupped, ANA, { turned: true }));
    expect(turnOffered()).toBe(true);
    show(withTurnCheat(ANA_ACTIVE)); // the show: a public table
    expect(turnOffered()).toBe(false); // not under a cup
    show(withTurnCheat(underCupOf(ANA_UNDER_CUP, ANA, [2, 2, 3, 4]))); // a second roll
    expect(turnOffered()).toBe(true);
  });

  it('with a limit Turn goes at the limit, and a stale public step cannot bring it back', () => {
    const cupped = withTurnCheat(ANA_UNDER_CUP);
    const { show } = harness(withSeatFlags(cupped, ANA, { turnsLeft: 1 }));
    expect(turnOffered()).toBe(true); // positive first
    show(withSeatFlags(cupped, ANA, { turned: true, turnsLeft: 0 }));
    expect(turnOffered()).toBe(false);
    show(withTurnCheat(ANA_ACTIVE)); // the show
    show(withTurnCheat(underCupOf(ANA_UNDER_CUP, ANA, [2, 2, 3, 4]))); // a second roll, public view
    expect(turnOffered()).toBe(false); // the count is kept: 0 left
    // A stale view that still says 1 never raises it.
    show(
      withSeatFlags(
        withTurnCheat(underCupOf(ANA_UNDER_CUP, ANA, [2, 2, 3, 4])),
        ANA,
        { turnsLeft: 1 }
      )
    );
    expect(turnOffered()).toBe(false);
    // The next hand: offered again.
    show(nextHand(withSeatFlags(cupped, ANA, { turnsLeft: 2 })));
    expect(turnOffered()).toBe(true);
  });

  it('turns left shows only when a limit is written, and only for my own seat', () => {
    const cupped = withTurnCheat(ANA_UNDER_CUP);
    const { show } = harness(withSeatFlags(cupped, ANA, { turnsLeft: 2 }));
    expect(screen.getByTestId('table-turns-left').textContent).toBe(
      'Turns left this hand: 2'
    ); // present first
    show(cupped); // no limit written: no count
    // (the count is kept for the hand, so it is a new hand that drops it)
    show(nextHand(cupped));
    expect(screen.queryByTestId('table-turns-left')).toBeNull();
    // Another seat's count is never drawn as mine.
    show(withSeatFlags(nextHand(cupped), BO, { turnsLeft: 1 }));
    expect(screen.queryByTestId('table-turns-left')).toBeNull();
  });

  describe('the turns-left line is about the cup I hold', () => {
    const hint = () => screen.queryByTestId('table-turns-left');

    it('shows the count under my own cup, and nothing once I have shown', () => {
      const cupped = withTurnCheat(ANA_UNDER_CUP);
      const { show } = harness(withSeatFlags(cupped, ANA, { turnsLeft: 2 }));
      expect(hint()?.textContent).toBe('Turns left this hand: 2'); // positive first
      show(withSeatFlags(withTurnCheat(ANA_ACTIVE), ANA, { turnsLeft: 2 })); // my Show: not under a cup
      expect(hint()).toBeNull();
      expect(screen.queryByText(/Turns left/)).toBeNull();
    });

    it('is gone on another seat’s turn', () => {
      // Positive first: under my own cup the line is there.
      const mine = withSeatFlags(withTurnCheat(ANA_UNDER_CUP), ANA, {
        turnsLeft: 2,
      });
      const { show } = harness(mine);
      expect(screen.getByText('Turns left this hand: 2')).toBeTruthy();
      // The next hand is Bo's roll, under Bo's cup; I hold nothing.
      show(
        withSeatFlags(
          withSeatFlags(
            withTurnCheat(underCupOf(BO_UNDER_CUP, BO, [4, 4, 2, 6])),
            BO,
            { turnsLeft: 2 } // the roller's own count, never drawn as mine
          ),
          ANA,
          { turnsLeft: 2 }
        )
      );
      expect(screen.queryByText(/Turns left/)).toBeNull();
      expect(screen.queryByText(/No turns left/)).toBeNull();
    });

    it('with none left it says so in words, and offers no Turn', () => {
      const cupped = withTurnCheat(ANA_UNDER_CUP);
      const { show } = harness(withSeatFlags(cupped, ANA, { turnsLeft: 1 }));
      expect(screen.getByText('Turns left this hand: 1')).toBeTruthy(); // counted at 1
      expect(
        screen.queryAllByRole('button', { name: /^Turn die/ }).length
      ).toBeGreaterThan(0);
      show(withSeatFlags(cupped, ANA, { turned: true, turnsLeft: 0 }));
      expect(screen.getByText('No turns left this hand')).toBeTruthy();
      expect(screen.queryByText(/Turns left this hand: 0/)).toBeNull();
      expect(
        screen.queryAllByRole('button', { name: /^Turn die/ })
      ).toHaveLength(0);
    });
  });

  it('the count only goes down within a hand', () => {
    const cupped = withTurnCheat(ANA_UNDER_CUP);
    const { show } = harness(withSeatFlags(cupped, ANA, { turnsLeft: 2 }));
    expect(screen.getByTestId('table-turns-left').textContent).toBe(
      'Turns left this hand: 2'
    );
    show(withSeatFlags(cupped, ANA, { turned: true, turnsLeft: 1 }));
    expect(screen.getByTestId('table-turns-left').textContent).toBe(
      'Turns left this hand: 1'
    );
    show(cupped); // a public step: no count
    expect(screen.getByTestId('table-turns-left').textContent).toBe(
      'Turns left this hand: 1'
    );
    show(withSeatFlags(cupped, ANA, { turnsLeft: 2 })); // a stale view
    expect(screen.getByTestId('table-turns-left').textContent).toBe(
      'Turns left this hand: 1'
    );
    show(withSeatFlags(nextHand(cupped), ANA, { turnsLeft: 2 })); // the next hand
    expect(screen.getByTestId('table-turns-left').textContent).toBe(
      'Turns left this hand: 2'
    );
  });

  describe('after a turn the cup waits a grace, ended by Keep or the last turn', () => {
    // The beat is 3 s. The roll was answered at mount (`at`).
    const WAITING = 'Keeping when the cup lifts…'; // placeholder words
    const setup = (turnsLeft: number | undefined, ackAgo = 0) => {
      vi.useFakeTimers();
      const calls: string[] = [];
      const onShow = vi.fn(async () => {
        calls.push('show');
      });
      const onTurn = vi.fn().mockResolvedValue(undefined);
      const onMove = vi.fn((m: { case: string }) => {
        calls.push(m.case);
      });
      const cupped = withSeatFlags(
        withTurnCheat(ANA_UNDER_CUP),
        ANA,
        turnsLeft === undefined ? {} : { turnsLeft }
      );
      let at = Date.now() - ackAgo;
      const Host = ({ table, ack }: { table: GameTable; ack: number }) => (
        <TablePanel
          table={table}
          viewerMember={ANA}
          memberNames={NAMES}
          playing={null}
          busy={false}
          onShow={onShow}
          rollAck={{ at: ack }}
          onTurn={onTurn}
          onMove={onMove}
        />
      );
      const view = render(<Host table={cupped} ack={at} />);
      return {
        onShow,
        onMove,
        calls,
        cupped,
        // `answeredNow` is a new roll: its answer is a fresh one.
        rerender: (t: GameTable, answeredNow = false) => {
          if (answeredNow) at = Date.now();
          view.rerender(<Host table={t} ack={at} />);
        },
      };
    };
    const tick = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    const turned = (cupped: GameTable, left?: number) =>
      withSeatFlags(cupped, ANA, {
        turned: true,
        ...(left === undefined ? {} : { turnsLeft: left }),
      });
    const openPicker = (n = 1) =>
      fireEvent.click(screen.getByRole('button', { name: `Turn die ${n}` }));
    const confirmTurn = async (
      host: { rerender: (table: GameTable, answeredNow?: boolean) => void },
      after: GameTable
    ) => {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Turn to 2' }));
      });
      host.rerender(after); // my turned step arrives
      await tick(0);
    };

    it('a roll with no turn shows at the beat end', async () => {
      const h = setup(2);
      await tick(2999);
      expect(h.onShow).not.toHaveBeenCalled();
      await tick(1);
      expect(h.onShow).toHaveBeenCalledTimes(1);
      vi.useRealTimers();
    });

    it('a turn landing at 1 s of a 3 s beat shows one beat after its answer, not at the beat end', async () => {
      const h = setup(3);
      await tick(1000);
      openPicker();
      await confirmTurn(h, turned(h.cupped, 2)); // lands at 1 s
      await tick(2999); // 3999 ms from the roll: past the original beat end
      expect(h.onShow).not.toHaveBeenCalled(); // the grace is still running
      await tick(1);
      expect(h.onShow).toHaveBeenCalledTimes(1); // one beat after the answer
      vi.useRealTimers();
    });

    it('a second turn restarts the grace', async () => {
      const h = setup(3);
      await tick(1000);
      openPicker(1);
      await confirmTurn(h, turned(h.cupped, 2));
      await tick(2000);
      openPicker(2);
      await confirmTurn(h, turned(h.cupped, 1)); // lands at 3 s
      await tick(2999);
      expect(h.onShow).not.toHaveBeenCalled(); // a new full beat from that turn
      await tick(1);
      expect(h.onShow).toHaveBeenCalledTimes(1);
      vi.useRealTimers();
    });

    it('Keep pressed in the grace after the original beat end ends it: Show at once, then Keep', async () => {
      const h = setup(3);
      await tick(1000);
      openPicker();
      await confirmTurn(h, turned(h.cupped, 2)); // grace until 4 s
      await tick(2500); // 3.5 s: past the original beat end
      expect(h.onShow).not.toHaveBeenCalled(); // positive first: still waiting
      fireEvent.click(diceButtons()[0]!);
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      await tick(0);
      expect(h.onShow).toHaveBeenCalledTimes(1); // at once, not at 4 s
      expect(h.onMove).not.toHaveBeenCalled(); // Keep waits for the lifted cup
      h.rerender(ANA_ACTIVE);
      expect(h.calls).toEqual(['show', 'keep']);
      vi.useRealTimers();
    });

    it('Keep pressed in the grace before the original beat end waits for that moment only, then Show, then Keep', async () => {
      const h = setup(3);
      await tick(300);
      openPicker();
      await confirmTurn(h, turned(h.cupped, 2)); // grace until 3.3 s
      await tick(500); // 0.8 s
      fireEvent.click(diceButtons()[0]!);
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      expect(screen.getByText(WAITING)).toBeTruthy();
      await tick(2100); // 2.9 s
      expect(h.onShow).not.toHaveBeenCalled(); // never before the server's beat
      await tick(100); // 3.0 s: the original beat end, not 3.3
      expect(h.onShow).toHaveBeenCalledTimes(1);
      h.rerender(ANA_ACTIVE);
      expect(h.calls).toEqual(['show', 'keep']);
      vi.useRealTimers();
    });

    it('a Keep queued and then cancelled inside the grace lets the grace resume: no early lift', async () => {
      const h = setup(3);
      await tick(1000);
      openPicker();
      await confirmTurn(h, turned(h.cupped, 2)); // grace until 4 s
      await tick(500);
      fireEvent.click(diceButtons()[0]!);
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      expect(screen.getByText(WAITING)).toBeTruthy(); // positive first
      await tick(500);
      fireEvent.click(screen.getByText(WAITING)); // cancelled at 2 s
      expect(screen.getByRole('button', { name: 'Keep' })).toBeTruthy();
      await tick(1750); // 3.75 s: past the original beat end
      expect(h.onShow).not.toHaveBeenCalled(); // the grace is back, not ended
      await tick(250); // 4 s: one beat after the turn
      expect(h.onShow).toHaveBeenCalledTimes(1);
      expect(h.onMove).not.toHaveBeenCalled(); // the keep was cancelled
      vi.useRealTimers();
    });

    it('after a keep is sent, the next roll in the hand gets a full grace after a turn', async () => {
      const h = setup(3);
      fireEvent.click(diceButtons()[0]!);
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      await tick(3000);
      expect(h.onShow).toHaveBeenCalledTimes(1); // positive first
      h.rerender(ANA_ACTIVE); // the lifted table arrives
      expect(h.calls).toEqual(['show', 'keep']);
      // The next roll: dice already kept, three left, a fresh answer.
      const next = withSeatFlags(
        create(GameTableSchema, {
          ...h.cupped,
          hand: {
            ...h.cupped.hand!,
            seats: h.cupped.hand!.seats.map((x) =>
              x.memberId === ANA
                ? { ...x, kept: [3, 5], rolled: [4, 3, 6], underCup: true }
                : x
            ),
          },
        }),
        ANA,
        { turnsLeft: 2 }
      );
      h.rerender(next, true);
      await tick(1000);
      openPicker();
      await confirmTurn(h, turned(next, 1)); // lands at 1 s of the new roll
      await tick(2750); // 3.75 s of the new roll
      expect(h.onShow).toHaveBeenCalledTimes(1); // the grace is running
      await tick(250); // 4 s: one beat after the turn
      expect(h.onShow).toHaveBeenCalledTimes(2);
      vi.useRealTimers();
    });

    it('the last allowed turn ends the grace: the Show goes at the original beat end, or at once when that has passed', async () => {
      const h = setup(2);
      await tick(1000);
      openPicker();
      await confirmTurn(h, turned(h.cupped, 1)); // one left: the grace runs
      await tick(2500);
      expect(h.onShow).not.toHaveBeenCalled(); // 3.5 s, positive first
      openPicker(2);
      await confirmTurn(h, turned(h.cupped, 0)); // the last allowed turn
      expect(h.onShow).toHaveBeenCalledTimes(1); // beat end passed: at once
      vi.useRealTimers();
    });

    it('the picker open holds the Show and the queued keep, and cancelling past the beat shows at once', async () => {
      const h = setup(3);
      fireEvent.click(diceButtons()[0]!);
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      openPicker();
      await tick(20000);
      expect(h.onShow).not.toHaveBeenCalled(); // held with the queued keep
      expect(h.onMove).not.toHaveBeenCalled();
      expect(screen.getByText(WAITING)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      await tick(0);
      expect(h.onShow).toHaveBeenCalledTimes(1);
      vi.useRealTimers();
    });

    it('nothing waits for a button after a turn', async () => {
      const h = setup(undefined);
      openPicker();
      await confirmTurn(h, turned(h.cupped));
      expect(screen.queryByRole('button', { name: 'Done turning' })).toBeNull();
      await tick(3000);
      expect(h.onShow).toHaveBeenCalledTimes(1);
      vi.useRealTimers();
    });
  });

  describe('dice are chosen under my own cup', () => {
    // The beat is 3 s. `at` is when my roll was answered.
    const setup = (table: GameTable = withTurnCheat(ANA_UNDER_CUP)) => {
      vi.useFakeTimers();
      const onMove = vi.fn();
      const calls: string[] = [];
      const onShow = vi.fn(async () => {
        calls.push('show');
      });
      onMove.mockImplementation((m: { case: string }) => calls.push(m.case));
      const onShowFailed = vi.fn();
      const at = Date.now();
      const Host = ({ t }: { t: GameTable }) => (
        <TablePanel
          table={t}
          viewerMember={ANA}
          memberNames={NAMES}
          playing={null}
          busy={false}
          onShow={onShow}
          onShowFailed={onShowFailed}
          rollAck={{ at }}
          onTurn={vi.fn().mockResolvedValue(undefined)}
          onMove={onMove}
        />
      );
      const view = render(<Host t={table} />);
      return {
        onMove,
        onShow,
        onShowFailed,
        calls,
        rerender: (t: GameTable) => view.rerender(<Host t={t} />),
      };
    };
    const tick = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    const die = (n: number) => diceButtons()[n]!;
    const WAITING = 'Keeping when the cup lifts…'; // placeholder words

    it('with Turn offered, two dice can be selected and read as selected, and stay selected after the show', () => {
      const h = setup();
      expect(
        screen.getAllByRole('button', { name: /^Turn die/ }).length
      ).toBeGreaterThan(0); // positive first: Turn is offered
      expect(die(0).getAttribute('aria-pressed')).toBe('false');
      fireEvent.click(die(0));
      fireEvent.click(die(2));
      expect(die(0).getAttribute('aria-pressed')).toBe('true');
      expect(die(2).getAttribute('aria-pressed')).toBe('true');
      expect(die(1).getAttribute('aria-pressed')).toBe('false');
      h.rerender(ANA_ACTIVE); // the show: the same roll, no longer under the cup
      expect(die(0).getAttribute('aria-pressed')).toBe('true');
      expect(die(2).getAttribute('aria-pressed')).toBe('true');
      vi.useRealTimers();
    });

    it('with no turns left the dice can still be selected', () => {
      setup(withSeatFlags(withTurnCheat(ANA_UNDER_CUP), ANA, { turnsLeft: 0 }));
      expect(screen.getByText('No turns left this hand')).toBeTruthy();
      expect(
        screen.queryAllByRole('button', { name: /^Turn die/ })
      ).toHaveLength(0);
      fireEvent.click(die(1));
      expect(die(1).getAttribute('aria-pressed')).toBe('true');
      vi.useRealTimers();
    });

    it('Keep pressed at 1 s of a 3 s beat sends nothing until the beat end, then Show, then Keep, with no refusal drawn', async () => {
      const h = setup();
      fireEvent.click(die(0));
      expect(screen.getByRole('button', { name: 'Keep' })).toBeTruthy(); // positive first
      await tick(1000);
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      expect(screen.getByText(WAITING)).toBeTruthy(); // waiting is said
      await tick(1900);
      expect(h.onShow).not.toHaveBeenCalled();
      expect(h.onMove).not.toHaveBeenCalled();
      await tick(100); // 3 s from the roll: the beat's own Show
      expect(h.onShow).toHaveBeenCalledTimes(1);
      expect(h.onMove).not.toHaveBeenCalled(); // Keep waits for the lifted cup
      h.rerender(ANA_ACTIVE); // the Shown step arrives
      expect(h.calls).toEqual(['show', 'keep']);
      expect(h.onMove).toHaveBeenCalledWith({
        case: 'keep',
        value: { picks: [0] },
      });
      expect(screen.queryByText(WAITING)).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull(); // no refusal ever drawn
      expect(h.onShowFailed).not.toHaveBeenCalled();
      vi.useRealTimers();
    });

    it('changing the selection while it waits changes what is kept', async () => {
      const h = setup();
      fireEvent.click(die(0));
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      expect(screen.getByText(WAITING)).toBeTruthy();
      fireEvent.click(die(2)); // picked after the press
      await tick(3000);
      h.rerender(ANA_ACTIVE);
      expect(h.onMove).toHaveBeenCalledWith({
        case: 'keep',
        value: { picks: [0, 2] },
      });
      vi.useRealTimers();
    });

    it('deselecting everything while it waits sends the Show only', async () => {
      const h = setup();
      fireEvent.click(die(0));
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      expect(screen.getByText(WAITING)).toBeTruthy(); // positive first
      fireEvent.click(die(0));
      await tick(3000);
      expect(h.onShow).toHaveBeenCalledTimes(1);
      h.rerender(ANA_ACTIVE);
      expect(h.onMove).not.toHaveBeenCalled();
      vi.useRealTimers();
    });

    it('pressing it again cancels the queued keep', async () => {
      const h = setup();
      fireEvent.click(die(0));
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      fireEvent.click(screen.getByText(WAITING));
      expect(screen.getByRole('button', { name: 'Keep' })).toBeTruthy();
      await tick(3000);
      h.rerender(ANA_ACTIVE);
      expect(h.onShow).toHaveBeenCalledTimes(1);
      expect(h.onMove).not.toHaveBeenCalled();
      vi.useRealTimers();
    });

    it('the picker open holds the Show and the queued keep with it, and a turn meanwhile stays in the queue', async () => {
      const h = setup(
        withSeatFlags(withTurnCheat(ANA_UNDER_CUP), ANA, { turnsLeft: 2 })
      );
      fireEvent.click(die(0));
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      fireEvent.click(screen.getByRole('button', { name: 'Turn die 2' }));
      await tick(20000); // far past the beat, picker open
      expect(h.onShow).not.toHaveBeenCalled();
      expect(h.onMove).not.toHaveBeenCalled();
      expect(screen.getByText(WAITING)).toBeTruthy();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Turn to 2' }));
      });
      h.rerender(
        withSeatFlags(withTurnCheat(ANA_UNDER_CUP), ANA, {
          turned: true,
          turnsLeft: 1,
        })
      );
      await tick(0);
      expect(h.onShow).toHaveBeenCalledTimes(1); // shown after the turn
      expect(screen.getByText(WAITING)).toBeTruthy(); // still queued
      h.rerender(ANA_ACTIVE);
      expect(h.calls).toEqual(['show', 'keep']);
      vi.useRealTimers();
    });

    it('the seat gone drops the queued keep and sends nothing', async () => {
      const h = setup();
      fireEvent.click(die(0));
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      expect(screen.getByText(WAITING)).toBeTruthy(); // positive first
      h.rerender(BETWEEN_HANDS); // the hand is gone
      await tick(5000);
      expect(h.onMove).not.toHaveBeenCalled();
      expect(screen.queryByText(WAITING)).toBeNull();
      vi.useRealTimers();
    });

    describe('the picks belong to one roll, not to its faces', () => {
      const cupped = () => withTurnCheat(ANA_UNDER_CUP);
      const facesNow = () =>
        diceButtons().map((b) =>
          Number(b.getAttribute('aria-label')!.replace('Die showing ', ''))
        );
      // The same roll after my turn: one die's face really changed.
      const turnedAt = (index: number) => {
        const faces = facesNow();
        faces[index] = faces[index]! === 1 ? 2 : 1;
        return withSeatFlags(underCupOf(cupped(), ANA, faces), ANA, {
          turned: true,
        });
      };

      it('a turn that changes an unpicked die leaves the picks', () => {
        const h = setup();
        fireEvent.click(die(0));
        fireEvent.click(die(2));
        expect(die(0).getAttribute('aria-pressed')).toBe('true'); // positive first
        const before = facesNow();
        h.rerender(turnedAt(1));
        expect(facesNow()[1]).not.toBe(before[1]); // the face really changed
        expect(die(0).getAttribute('aria-pressed')).toBe('true');
        expect(die(2).getAttribute('aria-pressed')).toBe('true');
        expect(die(1).getAttribute('aria-pressed')).toBe('false');
        vi.useRealTimers();
      });

      it('a turn that changes a picked die keeps it picked, now showing the new face', () => {
        const h = setup();
        fireEvent.click(die(0));
        fireEvent.click(die(2));
        const before = facesNow();
        h.rerender(turnedAt(0));
        expect(facesNow()[0]).not.toBe(before[0]);
        expect(die(0).getAttribute('aria-pressed')).toBe('true');
        expect(die(2).getAttribute('aria-pressed')).toBe('true');
        vi.useRealTimers();
      });

      it('a queued keep survives a turn and goes, with those dice, after the Show', async () => {
        const h = setup();
        fireEvent.click(die(0));
        fireEvent.click(die(2));
        fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
        expect(screen.getByText(WAITING)).toBeTruthy(); // positive first
        h.rerender(turnedAt(1));
        expect(screen.getByText(WAITING)).toBeTruthy(); // still queued
        await tick(3000);
        expect(h.onShow).toHaveBeenCalledTimes(1);
        h.rerender(ANA_ACTIVE);
        expect(h.calls).toEqual(['show', 'keep']);
        expect(h.onMove).toHaveBeenCalledWith({
          case: 'keep',
          value: { picks: [0, 2] },
        });
        vi.useRealTimers();
      });

      it('a new roll clears the picks and the queued keep', () => {
        const h = setup();
        fireEvent.click(die(0));
        fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
        expect(die(0).getAttribute('aria-pressed')).toBe('true'); // positive first
        expect(screen.getByText(WAITING)).toBeTruthy();
        // After a keep the next roll has dice already kept and fewer in it.
        const next = create(GameTableSchema, {
          ...cupped(),
          hand: {
            ...cupped().hand!,
            seats: cupped().hand!.seats.map((x) =>
              x.memberId === ANA ? { ...x, kept: [3], rolled: [4, 2, 6] } : x
            ),
          },
        });
        h.rerender(next);
        expect(die(0).getAttribute('aria-pressed')).toBe('false');
        expect(screen.queryByText(WAITING)).toBeNull();
        vi.useRealTimers();
      });

      it('a new hand clears the picks and the queued keep', () => {
        const h = setup();
        fireEvent.click(die(0));
        fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
        expect(screen.getByText(WAITING)).toBeTruthy(); // positive first
        h.rerender(
          create(GameTableSchema, {
            ...cupped(),
            handsPlayed: cupped().handsPlayed + 1,
          })
        );
        expect(die(0).getAttribute('aria-pressed')).toBe('false');
        expect(screen.queryByText(WAITING)).toBeNull();
        vi.useRealTimers();
      });
    });

    it('a roll already shown keeps at once with no Show sent', () => {
      const h = setup(ANA_ACTIVE);
      fireEvent.click(die(0));
      fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
      expect(h.onShow).not.toHaveBeenCalled();
      expect(h.onMove).toHaveBeenCalledTimes(1);
      vi.useRealTimers();
    });
  });

  it('a reload mid-hand reads the flag from the table read', () => {
    harness(withSeatFlags(ANA_ACTIVE, ANA, { watching: true }));
    expect(watchOffered()).toBe(false);
    cleanup();
    harness(ANA_ACTIVE);
    expect(watchOffered()).toBe(true); // no read says watching, so it is offered
  });

  it('my watch line stays after the next step line replaces it', () => {
    const watching = withSeatFlags(ANA_ACTIVE, ANA, { watching: true });
    const { show } = harness(ANA_ACTIVE);
    expect(screen.queryByTestId('table-private')).toBeNull(); // positive after
    show(
      watching,
      step({
        kind: TableStepKind.WATCHED,
        seatMemberId: ANA,
        roll: rollOf(19),
        total: 19,
      })
    );
    expect(screen.getByTestId('table-private').textContent).toContain(
      'Yours alone this hand'
    );
    expect(screen.getByTestId('table-private').textContent).toContain(
      'You are watching the table. Perception 19.'
    );
    show(watching, step({ kind: TableStepKind.CUPPED, seatMemberId: BO }));
    expect(screen.getByTestId('table-step').textContent).toContain(
      'Bo rolls under the cup'
    );
    expect(screen.getByTestId('table-private').textContent).toContain(
      'You are watching the table. Perception 19.'
    );
  });

  it('my turn line stays after the show, with the skill and the total, and the lines keep their order', () => {
    const cupped = withTurnCheat(ANA_UNDER_CUP);
    const { show } = harness(cupped);
    show(
      cupped,
      step({
        kind: TableStepKind.WATCHED,
        seatMemberId: ANA,
        roll: rollOf(19),
        total: 19,
      })
    );
    show(
      withSeatFlags(cupped, ANA, { turned: true }),
      step({
        kind: TableStepKind.TURNED,
        seatMemberId: ANA,
        fromFace: 6,
        toFace: 1,
        roll: rollOf(12),
        table: cupped,
      })
    );
    show(
      withTurnCheat(ANA_ACTIVE),
      step({
        kind: TableStepKind.SHOWN,
        seatMemberId: ANA,
        faces: [5, 1, 1, 2],
      })
    );
    show(
      withTurnCheat(ANA_ACTIVE),
      step({
        kind: TableStepKind.SPOTTED,
        seatMemberId: BO,
        spotterMemberId: ANA,
      })
    );
    const items = within(screen.getByTestId('table-private'))
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(items).toEqual([
      'You are watching the table. Perception 19.Perception 19Breakdown[18] = 19',
      'You turn a 6 to a 1. Sleight of Hand 12.Sleight of Hand 12Breakdown[11] = 12',
      'You saw Bo turn a die.',
    ]);
  });

  it('the next hand clears my lines', () => {
    const watching = withSeatFlags(ANA_ACTIVE, ANA, { watching: true });
    const { show } = harness(ANA_ACTIVE);
    show(
      watching,
      step({
        kind: TableStepKind.WATCHED,
        seatMemberId: ANA,
        roll: rollOf(19),
        total: 19,
      })
    );
    expect(screen.getByTestId('table-private')).toBeTruthy(); // positive first
    show(nextHand(ANA_ACTIVE));
    expect(screen.queryByTestId('table-private')).toBeNull();
  });

  it('a panel that holds no private line has no such area at all', () => {
    const { show } = harness(ANA_ACTIVE);
    show(ANA_ACTIVE, step({ kind: TableStepKind.CUPPED, seatMemberId: BO }));
    // Positive first: the public line shows.
    expect(screen.getByTestId('table-step').textContent).toContain(
      'Bo rolls under the cup'
    );
    expect(screen.queryByTestId('table-private')).toBeNull();
    show(
      ANA_ACTIVE,
      step({ kind: TableStepKind.SHOWN, seatMemberId: BO, faces: [3, 3] })
    );
    expect(screen.queryByTestId('table-private')).toBeNull();
  });

  it("another seat's watched or turned step draws no line and no private entry", () => {
    const watching = withSeatFlags(ANA_ACTIVE, ANA, { watching: true });
    const mineAndBo = (seat: string) =>
      step({
        kind: TableStepKind.WATCHED,
        seatMemberId: seat,
        roll: rollOf(17),
        total: 17,
      });
    const { show } = harness(ANA_ACTIVE);
    // Positive first: my own watch draws a line and a private entry.
    show(watching, mineAndBo(ANA));
    expect(screen.getByTestId('table-private').textContent).toContain(
      'You are watching the table. Perception 17.'
    );
    cleanup();
    const other = harness(ANA_ACTIVE);
    other.show(ANA_ACTIVE, mineAndBo(BO));
    expect(screen.queryByTestId('table-private')).toBeNull();
    expect(screen.queryByTestId('table-step')).toBeNull();
    expect(screen.getByTestId('table-panel').textContent).not.toMatch(
      /You are watching/
    );
    other.show(
      ANA_ACTIVE,
      step({
        kind: TableStepKind.TURNED,
        seatMemberId: BO,
        fromFace: 6,
        toFace: 1,
        roll: rollOf(12),
      })
    );
    expect(screen.queryByTestId('table-private')).toBeNull();
    expect(screen.getByTestId('table-panel').textContent).not.toMatch(
      /You turn/
    );
  });

  it('my lines stay through the result moment and clear only at the next deal', () => {
    const watching = withSeatFlags(ANA_ACTIVE, ANA, { watching: true });
    const { show } = harness(ANA_ACTIVE);
    show(
      watching,
      step({
        kind: TableStepKind.WATCHED,
        seatMemberId: ANA,
        roll: rollOf(19),
        total: 19,
      })
    );
    show(BETWEEN_HANDS_WITH_RESULT); // the hand closed: its result is showing
    expect(screen.getByTestId('table-private').textContent).toContain(
      'You are watching the table'
    );
    show(nextHand(ANA_ACTIVE)); // the next hand is dealt
    expect(screen.queryByTestId('table-private')).toBeNull();
  });

  it('a flag at one table does not show at another', () => {
    const otherTable = (t: GameTable) =>
      create(GameTableSchema, { ...t, id: 'the-other-table' });
    const { show } = harness(ANA_ACTIVE);
    show(withSeatFlags(ANA_ACTIVE, ANA, { watching: true }));
    expect(watchOffered()).toBe(false); // positive first
    show(otherTable(ANA_ACTIVE));
    expect(watchOffered()).toBe(true);
  });

  it('no Turn control is drawn when no turn is wired', () => {
    panel({ table: withTurnCheat(ANA_UNDER_CUP) });
    expect(turnOffered()).toBe(false);
    cleanup();
    panel({
      table: withTurnCheat(ANA_UNDER_CUP),
      onTurn: vi.fn().mockResolvedValue(undefined),
    });
    expect(turnOffered()).toBe(true);
  });

  it('a Turn that never answers releases the hold, reports once, and the Show goes', async () => {
    vi.useFakeTimers();
    const onShow = vi.fn().mockResolvedValue(undefined);
    const onTurnFailed = vi.fn();
    render(
      <TablePanel
        table={withTurnCheat(ANA_UNDER_CUP)}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={null}
        busy={false}
        onShow={onShow}
        rollAck={{ at: Date.now() - 10000 }}
        onTurn={() => new Promise<void>(() => {})}
        onTurnFailed={onTurnFailed}
        onMove={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Turn die 1' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Turn to 2' }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4999);
    });
    expect(onShow).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveProperty(
      'disabled',
      true
    ); // held back only until the deadline
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(onTurnFailed).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('turn-picker')).toBeNull();
    expect(turnOffered()).toBe(true); // Turn is offered again
    expect(onShow).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('a reload mid-hand keeps my lines for this hand from the catch-up run, and no one else’s', () => {
    const watching = withSeatFlags(ANA_ACTIVE, ANA, { watching: true });
    const mine = step({
      kind: TableStepKind.WATCHED,
      seatMemberId: ANA,
      roll: rollOf(19),
      total: 19,
      table: watching,
    });
    const bos = step({
      kind: TableStepKind.WATCHED,
      seatMemberId: BO,
      roll: rollOf(17),
      total: 17,
      table: watching,
    });
    const earlierHand = step({
      kind: TableStepKind.WATCHED,
      seatMemberId: ANA,
      roll: rollOf(11),
      total: 11,
      table: create(GameTableSchema, { ...watching, handsPlayed: 1 }),
    });
    // Positive first: with no catch-up there is no private area.
    render(
      <TablePanel
        table={watching}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={null}
        busy={false}
        onMove={vi.fn()}
      />
    );
    expect(screen.queryByTestId('table-private')).toBeNull();
    cleanup();
    render(
      <TablePanel
        table={watching}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={null}
        busy={false}
        caughtUp={[earlierHand, bos, mine]}
        onMove={vi.fn()}
      />
    );
    const items = within(screen.getByTestId('table-private'))
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(items).toEqual([
      'You are watching the table. Perception 19.Perception 19Breakdown[18] = 19',
    ]);
  });

  it('a step delivered live and again by a catch-up replay gives one line', () => {
    const watching = withSeatFlags(ANA_ACTIVE, ANA, { watching: true });
    const watched = () =>
      tagStepActId(
        step({
          kind: TableStepKind.WATCHED,
          seatMemberId: ANA,
          roll: rollOf(19),
          total: 19,
          table: watching,
        }),
        'act-77'
      );
    const live = watched();
    const view = harness(ANA_ACTIVE);
    view.show(watching, live);
    expect(
      within(screen.getByTestId('table-private')).getAllByRole('listitem')
    ).toHaveLength(1);
    // A server restart replays the record: the same act, a new object.
    cleanup();
    render(
      <TablePanel
        table={watching}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={live}
        busy={false}
        caughtUp={[watched()]}
        onMove={vi.fn()}
      />
    );
    expect(
      within(screen.getByTestId('table-private')).getAllByRole('listitem')
    ).toHaveLength(1);
  });

  it('two genuinely different turns of the same die to the same face give two lines', () => {
    const turned = (id: string) =>
      tagStepActId(
        step({
          kind: TableStepKind.TURNED,
          seatMemberId: ANA,
          fromFace: 6,
          toFace: 1,
          die: 3,
          roll: rollOf(12),
          table: withTurnCheat(ANA_UNDER_CUP),
        }),
        id
      );
    const cupped = withSeatFlags(withTurnCheat(ANA_UNDER_CUP), ANA, {
      turned: true,
    });
    const { show } = harness(withTurnCheat(ANA_UNDER_CUP));
    show(cupped, turned('act-10'));
    show(cupped, turned('act-11'));
    expect(
      within(screen.getByTestId('table-private')).getAllByRole('listitem')
    ).toHaveLength(2);
    // Replayed by a catch-up with the same ids: still two.
    cleanup();
    render(
      <TablePanel
        table={cupped}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={null}
        busy={false}
        caughtUp={[turned('act-10'), turned('act-11'), turned('act-10')]}
        onMove={vi.fn()}
      />
    );
    expect(
      within(screen.getByTestId('table-private')).getAllByRole('listitem')
    ).toHaveLength(2);
  });

  it('steps that carry no act id are told apart by identity only, never by content', () => {
    const watching = withSeatFlags(ANA_ACTIVE, ANA, { watching: true });
    const noId = () =>
      step({
        kind: TableStepKind.WATCHED,
        seatMemberId: ANA,
        roll: rollOf(19),
        total: 19,
        table: watching,
      });
    const a = noId();
    render(
      <TablePanel
        table={watching}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={null}
        busy={false}
        caughtUp={[a, a, noId()]}
        onMove={vi.fn()}
      />
    );
    expect(
      within(screen.getByTestId('table-private')).getAllByRole('listitem')
    ).toHaveLength(2);
  });

  it('a Turn notice goes when my TURNED step arrives, and another move’s notice stays', async () => {
    vi.useFakeTimers();
    function Host({ table }: { table: GameTable }) {
      const [notice, setNotice] = useState<string | null>(null);
      const turn = useTurnNotice(setNotice);
      return (
        <>
          <button onClick={() => setNotice('It is not your turn.')}>
            other
          </button>
          <div data-testid="notice">{notice}</div>
          <TablePanel
            table={table}
            viewerMember={ANA}
            memberNames={NAMES}
            playing={null}
            busy={false}
            onTurn={() => new Promise<void>(() => {})}
            onTurnFailed={turn.onFailed}
            onTurnSettled={turn.onTurned}
            onMove={vi.fn()}
          />
        </>
      );
    }
    const cupped = withTurnCheat(ANA_UNDER_CUP);
    const view = render(<Host table={cupped} />);
    fireEvent.click(screen.getByRole('button', { name: 'Turn die 1' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Turn to 2' }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.getByTestId('notice').textContent).toBe(
      'The table could not be reached.'
    ); // positive first
    view.rerender(
      <Host table={withSeatFlags(cupped, ANA, { turned: true })} />
    );
    expect(screen.getByTestId('notice').textContent).toBe('');
    vi.useRealTimers();
  });
});

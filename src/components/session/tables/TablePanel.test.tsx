import { create } from '@bufbuild/protobuf';
import {
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { GameTableSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TablePanel, type TablePanelProps } from './TablePanel';
import {
  ANA,
  ANA_ACTIVE,
  BETWEEN_HANDS,
  BETWEEN_HANDS_WITH_RESULT,
  BO,
  DOV,
  GUARD_ACTIVE,
  NAMES,
  RESULT_ANA_WINS,
  RESULT_BO_WINS,
} from './tables.test-fixtures';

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
    expect(dice.textContent).toContain('Bo rolled');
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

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
import { TablePanel } from './TablePanel';
import {
  ANA,
  ANA_UNDER_CUP,
  NAMES,
  offer,
  offers,
  withTurnCheat,
} from './tables.test-fixtures';

const S = TableMoveSend;
let seq = 0;
const said = (...moves: TableMoveOffer[]): ViewerAnswer => ({
  offers: offers(...moves),
  arrivedAt: Date.now(),
  seq: ++seq,
});
const SKILL = 'dnd5e:skill:sleight-of-hand';
const palm = (init = {}) =>
  offer(S.TURN, {
    move: 'palm',
    skill: SKILL,
    pieces: [0, 2],
    faces: [2, 4, 5],
    ...init,
  });
const swap = (init = {}) =>
  offer(S.TURN, {
    move: 'swap',
    skill: SKILL,
    pieces: [0, 2],
    faces: [3, 6],
    ...init,
  });

function panel(answer: ViewerAnswer) {
  const onTurn = vi.fn().mockResolvedValue(undefined);
  render(
    <TablePanel
      table={withTurnCheat(ANA_UNDER_CUP)} // dice 5 1 6 2
      viewerMember={ANA}
      memberNames={NAMES}
      playing={null}
      busy={false}
      onMove={() => {}}
      onTurn={onTurn}
      answer={answer}
    />
  );
  return { onTurn };
}
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }));
const faceButtons = () =>
  screen
    .getAllByRole('button', { name: /^Turn to \d$/ })
    .map((b) => b.textContent);

afterEach(cleanup);

describe('a turn by its move’s name (rpg-project#1683)', () => {
  it('one offer: the button is named by the offer, reads as today otherwise, and the turn carries the name', async () => {
    const { onTurn } = panel(said(palm()));
    const button = screen.getByRole('button', { name: 'Turn die 1' });
    expect(button.textContent).toBe('palm'); // was "Turn"
    expect(
      screen.getAllByRole('button', { name: /^Turn die \d$/ })
    ).toHaveLength(2);
    fireEvent.click(button);
    expect(faceButtons()).toEqual(['2', '4']);
    await act(async () => {
      click('Turn to 4');
    });
    expect(onTurn).toHaveBeenCalledWith(0, 4, {
      timeoutMs: 5000,
      move: 'palm',
    });
  });

  it('an offer with no move name (an older server) is labelled Turn and sends an unnamed turn', async () => {
    const { onTurn } = panel(said(palm({ move: '' })));
    expect(screen.getByRole('button', { name: 'Turn die 1' }).textContent).toBe(
      'Turn'
    );
    click('Turn die 1');
    await act(async () => {
      click('Turn to 4');
    });
    expect(onTurn).toHaveBeenCalledWith(0, 4, { timeoutMs: 5000 });
  });

  it('two offers: a control for each, each with its own faces, and a click sends its own name only', async () => {
    const { onTurn } = panel(said(palm(), swap()));
    // Die 1 has both controls, named by the offers.
    expect(
      screen.getByRole('button', { name: 'Turn die 1 (palm)' }).textContent
    ).toBe('palm');
    expect(
      screen.getByRole('button', { name: 'Turn die 1 (swap)' }).textContent
    ).toBe('swap');
    click('Turn die 1 (swap)');
    expect(faceButtons()).toEqual(['3', '6']); // swap's faces, not palm's
    await act(async () => {
      click('Turn to 6');
    });
    expect(onTurn).toHaveBeenCalledTimes(1);
    expect(onTurn).toHaveBeenCalledWith(0, 6, {
      timeoutMs: 5000,
      move: 'swap',
    });
    expect(onTurn).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ move: 'palm' })
    );
  });

  it('two offers: the other control sends the other name', async () => {
    const { onTurn } = panel(said(palm(), swap()));
    click('Turn die 1 (palm)');
    expect(faceButtons()).toEqual(['2', '4']);
    await act(async () => {
      click('Turn to 4');
    });
    expect(onTurn).toHaveBeenCalledWith(0, 4, {
      timeoutMs: 5000,
      move: 'palm',
    });
  });

  it('turns left: one total with one offer; each offer’s own count with two', () => {
    panel(said(palm({ usesLeft: 2 })));
    expect(screen.getByTestId('table-turns-left').textContent).toBe(
      'Turns left this hand: 2'
    ); // positive first
    cleanup();
    panel(said(palm({ usesLeft: 2 }), swap({ usesLeft: 1 })));
    expect(screen.queryByTestId('table-turns-left')).toBeNull();
    expect(screen.getByTestId('table-turns-left-palm').textContent).toBe(
      'palm: Turns left this hand: 2'
    );
    expect(screen.getByTestId('table-turns-left-swap').textContent).toBe(
      'swap: Turns left this hand: 1'
    );
  });

  it('a spent offer draws no control while the other stays', () => {
    panel(said(palm({ usesLeft: 0 }), swap({ usesLeft: 1 })));
    expect(screen.getByRole('button', { name: 'Turn die 1' }).textContent).toBe(
      'swap'
    );
    expect(screen.queryByRole('button', { name: /palm/ })).toBeNull();
  });
});

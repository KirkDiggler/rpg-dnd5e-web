import { create } from '@bufbuild/protobuf';
import {
  GameTableSchema,
  TableHandResultSchema,
  TableMoveSend,
  type GameTable,
  type TableMoveOffer,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { gameListsDice } from './gameListsDice';
import type { ViewerAnswer } from './tableOffers';
import { TablePanel, type TablePanelProps } from './TablePanel';
import { ResultSeats } from './TableResult';
import {
  ANA,
  ANA_ACTIVE,
  BETWEEN_HANDS,
  BO,
  NAMES,
  offer,
  offers,
} from './tables.test-fixtures';

const S = TableMoveSend;
let seq = 0;
function said(...moves: TableMoveOffer[]): ViewerAnswer {
  return { offers: offers(...moves), arrivedAt: Date.now(), seq: ++seq };
}
/** The same table, its game listing no dice (the wire's zero count). */
function pieceless(table: GameTable): GameTable {
  return create(GameTableSchema, {
    ...table,
    game: {
      ...table.game!,
      dice: 0,
      sides: 0,
      keepAtLeast: 0,
      faceScores: [],
      lowWins: false,
    },
  });
}
const noRoll = (table: GameTable) =>
  create(GameTableSchema, {
    ...table,
    hand: {
      ...table.hand!,
      seats: table.hand!.seats.map((s) => ({ ...s, rolled: [], total: 0 })),
    },
  });
const resulted = (table: GameTable) =>
  create(GameTableSchema, {
    ...table,
    lastHand: create(TableHandResultSchema, {
      handNumber: 3,
      potCopper: 60,
      seats: [
        { memberId: ANA, kept: [], done: true, total: 0 },
        { memberId: BO, kept: [], done: true, total: 0 },
      ],
      winnerMemberIds: [ANA],
      paid: [{ memberId: ANA, amountCopper: 60 }],
    }),
  });

function panel(table: GameTable, answer?: ViewerAnswer) {
  const props: TablePanelProps = {
    table,
    viewerMember: ANA,
    memberNames: NAMES,
    playing: null,
    busy: false,
    onMove: () => {},
    answer,
  };
  return render(<TablePanel {...props} />);
}
const text = () => screen.getByTestId('table-panel').textContent ?? '';
const button = (name: string) => screen.queryByRole('button', { name });

afterEach(cleanup);

const MID_HAND = noRoll(ANA_ACTIVE);

describe('the one read of whether a game lists dice (rpg-project#1674)', () => {
  it('a count above zero lists dice; zero or no game does not', () => {
    expect(gameListsDice(BETWEEN_HANDS.game)).toBe(true); // positive first
    expect(gameListsDice(pieceless(BETWEEN_HANDS).game)).toBe(false);
    expect(gameListsDice(undefined)).toBe(false);
  });
});

describe('a game that lists no dice is drawn with no dice furniture (rpg-project#1674)', () => {
  it('Roll and Keep: drawn on the dice table, not at all without dice; the play button is drawn on both', () => {
    const answer = said(offer(S.LEAVE), offer(S.PLAY, { move: 'Quaff' }));
    panel(MID_HAND, answer);
    expect((button('Roll') as HTMLButtonElement).disabled).toBe(true); // positive: drawn, disabled
    expect(button('Keep')).not.toBeNull();
    expect(button('Quaff')).not.toBeNull();
    cleanup();
    panel(pieceless(MID_HAND), answer);
    expect(button('Roll')).toBeNull();
    expect(button('Keep')).toBeNull();
    expect(button('Quaff')).not.toBeNull();
    expect(button('Leave')).not.toBeNull();
  });

  it('the roll heading, the totals and the legend', () => {
    panel(MID_HAND, said(offer(S.LEAVE)));
    expect(text()).toContain('Roll your dice');
    expect(text()).toContain('Total 0');
    expect(text()).toMatch(/total wins/);
    cleanup();
    panel(pieceless(MID_HAND), said(offer(S.LEAVE)));
    expect(screen.getByTestId('table-status')).toBeTruthy(); // the panel is drawn
    expect(text()).not.toContain('Roll your dice');
    expect(text()).not.toContain('Total');
    expect(text()).not.toMatch(/total wins/);
    expect(text()).not.toContain('Scores');
  });

  it('a result reads who won and what, with no totals and no kept dice', () => {
    panel(resulted(BETWEEN_HANDS));
    expect(text()).toContain('with a total of 0'); // positive first
    expect(text()).toContain('no dice kept');
    cleanup();
    panel(resulted(pieceless(BETWEEN_HANDS)));
    const result = screen.getByTestId('table-result').textContent ?? '';
    expect(result).toBe('You win 1 ep 1 sp');
    expect(text()).toContain('Winner');
    expect(text()).not.toContain('total of');
    expect(text()).not.toContain('no dice kept');
    expect(text()).not.toContain('Total');
  });

  it('a past hand reads its seats without dice or totals', () => {
    const result = resulted(BETWEEN_HANDS).lastHand!;
    const view = render(
      <ResultSeats
        result={result}
        viewerMember={ANA}
        memberNames={NAMES}
        sides={6}
      />
    );
    expect(view.container.textContent).toContain('Total 0'); // positive first
    view.unmount();
    const bare = render(
      <ResultSeats
        result={result}
        viewerMember={ANA}
        memberNames={NAMES}
        sides={0}
        dice={false}
      />
    );
    expect(bare.container.textContent).toContain('Winner');
    expect(bare.container.textContent).not.toContain('Total');
    expect(bare.container.textContent).not.toContain('no dice kept');
  });
});

import { create } from '@bufbuild/protobuf';
import {
  RollSchema,
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  GameTableSchema,
  TableHandResultSchema,
  TableMoveSend,
  TableScoreSchema,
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

function panel(
  table: GameTable,
  answer?: ViewerAnswer,
  playing: TablePanelProps['playing'] = null
) {
  const props: TablePanelProps = {
    table,
    viewerMember: ANA,
    memberNames: NAMES,
    playing,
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
        dice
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

describe('what stays when a game lists no dice (rpg-project#1674)', () => {
  const kept = (table: GameTable) =>
    create(GameTableSchema, {
      ...table,
      scores: [
        create(TableScoreSchema, { name: 'Bar', value: 7 }),
        create(TableScoreSchema, { name: 'Count', value: 3, memberId: ANA }),
      ],
    });
  const save = create(TableStepActSchema, {
    kind: TableStepKind.SAVE_WORKING,
    seatMemberId: ANA,
    move: 'Brace',
    total: 14,
    roll: create(RollSchema, { expression: '1d20+5', dice: [9], total: 14 }),
  });
  const answer = (): ViewerAnswer => ({
    ...said(
      offer(S.DEAL),
      offer(S.SIT_OUT),
      offer(S.WATCH),
      offer(S.PLAY, { move: 'Quaff' })
    ),
    watchingNext: true,
  });
  const drawn = () => {
    expect(button('Deal')).not.toBeNull();
    expect(button('Sit out')).not.toBeNull();
    expect(button('Quaff')).not.toBeNull();
    expect(screen.getByTestId('table-scores').textContent).toContain('Bar: 7');
    expect(screen.getByTestId(`table-seat-${ANA}`).textContent).toContain(
      'Count: 3'
    );
    expect(screen.getByTestId('table-watching-next')).toBeTruthy();
    expect(screen.getByTestId('table-private').textContent).toContain(
      'You Brace: 14'
    );
  };

  it('Deal, Sit out, play, both kinds of score, the watch mark and my own save line are drawn on a dice table and on one with none', () => {
    panel(kept(BETWEEN_HANDS), answer(), save);
    drawn(); // positive first: the dice table draws them
    cleanup();
    panel(kept(pieceless(BETWEEN_HANDS)), answer(), save);
    drawn();
  });
});

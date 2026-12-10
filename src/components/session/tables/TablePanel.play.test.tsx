import { create } from '@bufbuild/protobuf';
import {
  RollSchema,
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  TableMoveSend,
  TableScoreSchema,
  type TableMoveOffer,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { staleSafe, type ViewerAnswer } from './tableOffers';
import { TablePanel, type TablePanelProps } from './TablePanel';
import {
  ANA,
  BETWEEN_HANDS,
  NAMES,
  offer,
  offers,
} from './tables.test-fixtures';

const S = TableMoveSend;
let seq = 0;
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
const score = (name: string, value: number, memberId = '') =>
  create(TableScoreSchema, { name, value, memberId });
const withScores = (...scores: ReturnType<typeof score>[]) =>
  ({ ...BETWEEN_HANDS, scores }) as typeof BETWEEN_HANDS;

afterEach(cleanup);

describe('TablePanel plays the moves a game offers by name (rpg-project#1660)', () => {
  it('an offer to play draws a button named by the offer, which sends play with that name', () => {
    const { onMove } = panel({
      answer: said(offer(S.PLAY, { move: 'Quaff' })),
    });
    const btn = screen.getByRole('button', { name: 'Quaff' });
    fireEvent.click(btn);
    expect(onMove).toHaveBeenCalledWith({
      case: 'play',
      value: { move: 'Quaff' },
    });
  });

  it('no play offer, no button', () => {
    panel({ answer: said(offer(S.DEAL)) });
    expect(screen.getByRole('button', { name: 'Deal' })).toBeTruthy(); // positive first
    expect(screen.queryByRole('button', { name: 'Quaff' })).toBeNull();
    expect(screen.queryAllByTestId('table-play')).toHaveLength(0);
  });

  it('two play offers draw two buttons in order', () => {
    panel({
      answer: said(
        offer(S.PLAY, { move: 'Second' }),
        offer(S.DEAL),
        offer(S.PLAY, { move: 'First' })
      ),
    });
    const names = screen.getAllByTestId('table-play').map((b) => b.textContent);
    expect(names).toEqual(['Second', 'First']);
  });
});

describe('TablePanel draws the scores a game keeps (rpg-project#1660)', () => {
  it('scores are listed by name; a seat score sits by its seat', () => {
    panel({
      table: withScores(score('Bar', 7), score('Count', 3, ANA)),
    });
    expect(screen.getByTestId('table-scores').textContent).toContain('Bar: 7');
    expect(screen.getByTestId('table-scores').textContent).not.toContain(
      'Count'
    );
    expect(screen.getByTestId(`table-seat-${ANA}`).textContent).toContain(
      'Count: 3'
    );
  });

  it('no scores, no list', () => {
    panel({ table: withScores(score('Count', 3, ANA)) });
    expect(screen.getByTestId(`table-seat-${ANA}`)).toBeTruthy(); // positive first
    expect(screen.queryByTestId('table-scores')).toBeNull();
    cleanup();
    panel({ table: withScores() });
    expect(screen.queryByTestId('table-scores')).toBeNull();
  });
});

describe('scores keep their order and their place (rpg-project#1660)', () => {
  it('table-wide scores are drawn in the order given', () => {
    panel({
      table: withScores(score('Zed', 1), score('Alpha', 2), score('Mid', 3)),
    });
    const items = screen.getByTestId('table-scores').querySelectorAll('li');
    expect([...items].map((li) => li.textContent)).toEqual([
      'Zed: 1',
      'Alpha: 2',
      'Mid: 3',
    ]);
  });

  it("a seat's chip shows only that seat's scores, never a table-wide one", () => {
    panel({
      table: withScores(score('Bar', 7), score('Count', 3, ANA)),
    });
    const chips = screen.getAllByTestId('table-seat-score');
    expect(chips.map((c) => c.textContent)).toEqual(['Count: 3']); // positive first
    expect(screen.getByTestId(`table-seat-${ANA}`).textContent).not.toContain(
      'Bar'
    );
  });
});

describe('play buttons wait while a move is sent (rpg-project#1660)', () => {
  it('are disabled while busy and enabled when not', () => {
    panel({ answer: said(offer(S.PLAY, { move: 'Quaff' })) });
    expect(
      (screen.getByTestId('table-play') as HTMLButtonElement).disabled
    ).toBe(false);
    cleanup();
    panel({ busy: true, answer: said(offer(S.PLAY, { move: 'Quaff' })) });
    expect(
      (screen.getByTestId('table-play') as HTMLButtonElement).disabled
    ).toBe(true);
  });
});

describe('an older server (rpg-project#1660)', () => {
  it('draws exactly as today: no scores, no play offers', () => {
    const { view } = panel();
    expect(
      view.container.innerHTML.replace(/ class="[^"]*"/g, '')
    ).toMatchInlineSnapshot(
      `"<section role="region" aria-label="Table: The mess hall table" data-testid="table-panel"><div>The mess hall table · Lady's Favor</div><div><div>Stake 2 sp a hand · Hands played 2</div><div>Scores 1→1 2→2 3→0 4→4 5→5 6→6 · lowest total wins</div><div data-testid="table-status">Between hands: any seated player can deal</div><ul><li data-testid="table-seat-guard-bo"><span>Bo</span><span>Guard</span><span>3 gp</span></li><li data-testid="table-seat-guard-dov"><span>Button</span><span>Dov</span><span>Guard</span><span>2 gp 1 ep</span></li><li data-testid="table-seat-pc-ana"><span>You</span><span>Player</span></li></ul><div><button type="button">Deal</button><button type="button" disabled="">Roll</button><button type="button" disabled="" data-selected="0">Keep</button><button type="button">Sit out</button><button type="button">Leave</button></div></div></section>"`
    );
  });
});

describe('a save at the panel (rpg-project#1660)', () => {
  const step = (kind: TableStepKind, seat: string) =>
    create(TableStepActSchema, {
      kind,
      seatMemberId: seat,
      move: 'Brace',
      total: 14,
      roll: create(RollSchema, { expression: '1d20+5', dice: [9], total: 14 }),
    });
  it("my own working is kept as a line of mine; another seat's is not", () => {
    const { view } = panel({
      playing: step(TableStepKind.SAVE_WORKING, ANA),
    });
    expect(screen.getByTestId('table-private').textContent).toContain(
      'You Brace: 14'
    );
    view.unmount();
    panel({ playing: step(TableStepKind.SAVE_WORKING, 'guard-bo') });
    expect(screen.queryByTestId('table-private')).toBeNull();
  });
});

describe('the mark to watch the next hand (rpg-project#1668)', () => {
  const watchAnswer = (watchingNext?: boolean): ViewerAnswer => ({
    ...said(offer(S.WATCH)),
    watchingNext,
  });
  it('a marked seat shows the mark, not the Watch button', () => {
    panel({ answer: watchAnswer(true) });
    expect(screen.getByTestId('table-watching-next').textContent).toBe(
      'Watching the next hand'
    );
    expect(screen.queryByRole('button', { name: 'Watch' })).toBeNull();
  });
  it('an unmarked seat shows the button, not the mark', () => {
    panel({ answer: watchAnswer(false) });
    expect(screen.getByRole('button', { name: 'Watch' })).toBeTruthy(); // positive first
    expect(screen.queryByTestId('table-watching-next')).toBeNull();
  });
  it("an older server's answer (no field) draws the button as today", () => {
    panel({ answer: watchAnswer(undefined) });
    expect(screen.getByRole('button', { name: 'Watch' })).toBeTruthy();
    expect(screen.queryByTestId('table-watching-next')).toBeNull();
  });
  it('the mark shows even when the server no longer lists Watch', () => {
    panel({ answer: { ...said(offer(S.DEAL)), watchingNext: true } });
    expect(screen.getByTestId('table-watching-next')).toBeTruthy();
  });
  it("the table's own field is not the mark: only the viewer's read is", () => {
    panel({
      table: { ...BETWEEN_HANDS, watchingNext: true } as typeof BETWEEN_HANDS,
      answer: watchAnswer(false),
    });
    expect(screen.getByRole('button', { name: 'Watch' })).toBeTruthy();
    expect(screen.queryByTestId('table-watching-next')).toBeNull();
  });
});

describe('the mark never outlives what it was read from (rpg-project#1668)', () => {
  it('a stale answer carries no mark, where a fresh one does', () => {
    const answer: ViewerAnswer = {
      ...said(offer(S.WATCH)),
      watchingNext: true,
    };
    panel({ answer: staleSafe(answer, false) });
    expect(screen.getByTestId('table-watching-next')).toBeTruthy(); // positive first
    cleanup();
    panel({ answer: staleSafe(answer, true) });
    expect(screen.queryByTestId('table-watching-next')).toBeNull();
  });

  it("a click on Watch never sets the mark: only the server's answer does", () => {
    const { onMove } = panel({
      answer: { ...said(offer(S.WATCH)), watchingNext: false },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Watch' }));
    expect(onMove).toHaveBeenCalledWith({ case: 'watch', value: {} });
    expect(screen.getByRole('button', { name: 'Watch' })).toBeTruthy();
    expect(screen.queryByTestId('table-watching-next')).toBeNull();
  });
});

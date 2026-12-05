/**
 * A GUARD'S TABLE ROWS AND EACH ASK, in the studio (rpg-project#1458): the
 * Machine tab draws the rows a game table asks a guard from, the timeline
 * and All decisions say each ask as what happened, and a refused site says
 * why there is no machine. The read-back and the record are real (the two
 * gamblers of the table games walk, played on rpg-api `dev` 8b1e0f31).
 */
import type { RecordFeedSnapshot } from '@/components/session/recordFeed';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoomDraft } from '../world-building/roomDraft';
import { castleMachinesReadBack } from './fixtures/engineReadBack';
import {
  GAMBLER_ONE,
  GAMBLER_TWO,
  guardTableRunRows,
} from './fixtures/guardTableRun';
import { guardTablesReadBack } from './fixtures/guardTablesReadBack';
import { timelineOf } from './runTimeline';
import { useRunFold, type WatchedRun } from './runWatch';
import { StudioWatch } from './StudioWatch';
import { StudioWatchTimeline } from './StudioWatchTimeline';

afterEach(cleanup);

const WATCH: WatchedRun = {
  session: 'run-1',
  member: 'char_d391cae8-d41f-4821-affc-72c5bd85c2cc',
};
const feed: RecordFeedSnapshot = {
  rows: guardTableRunRows(),
  notice: undefined,
};
const draft = createRoomDraft(
  { version: 1, id: 'scene', name: 'Watch', items: [], groups: [] },
  'room'
);

function Harness({
  selected,
  readBack = guardTablesReadBack(),
  refusals,
  unavailable,
  shownFeed = feed,
}: {
  shownFeed?: RecordFeedSnapshot;
  selected: string;
  readBack?: ReturnType<typeof guardTablesReadBack> | null;
  refusals?: readonly { place: string; message: string }[];
  unavailable?: string | null;
}): React.JSX.Element {
  const run = useRunFold(WATCH, draft, shownFeed);
  if (run.selected !== selected) run.setSelected(selected);
  return (
    <StudioWatch
      watch={WATCH}
      run={run}
      readBack={readBack}
      readBackRefusals={refusals}
      readBackUnavailable={unavailable}
      names={new Map([[GAMBLER_ONE, 'Off-duty gambler']])}
      onStop={vi.fn()}
      onPlayInGame={vi.fn()}
    />
  );
}

const rowsPanel = () => screen.getByTestId('machine-table-rows');

describe('the Machine tab draws the rows a table asks', () => {
  it('gambler-1: the three drunk rows with their weights and ways, and the sober row', () => {
    render(<Harness selected={GAMBLER_ONE} />);
    // Positive first: his machine is drawn.
    expect(screen.getByText('gambler-one')).toBeTruthy();
    const panel = within(rowsPanel());
    expect(panel.getByText('When a table asks how it plays')).toBeTruthy();
    const items = panel.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toHaveLength(4);
    expect(items[0]).toContain('holds the status `drunk`');
    expect(items[0]).toContain('plays the way “reckless”');
    expect(items[0]).toContain('(weight 3)');
    expect(items[1]).toContain('plays the way “only-threes”');
    expect(items[1]).toContain('(weight 2)');
    expect(items[2]).toContain('plays the way “best-two”');
    expect(items[3]).toContain('NOT (');
    expect(items[3]).toContain('plays the way “careful”');
  });

  it('gambler-2: the pot row, then the way it otherwise plays', () => {
    render(<Harness selected={GAMBLER_TWO} />);
    const items = within(rowsPanel())
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(items).toHaveLength(2);
    expect(items[0]).toContain("the asker's `pot` is at least 40");
    expect(items[0]).toContain('plays the way “watcher”');
    expect(items[1]).toContain('plays the way “best-two”');
    expect(items[1]).not.toContain('if ');
  });

  it('a machine with only time rows draws exactly as before: no heading, no list', () => {
    const castleFeed: RecordFeedSnapshot = {
      notice: undefined,
      rows: [
        {
          id: '2',
          at: 1n,
          act: 'move:1',
          beat: 'state',
          fields: {
            beat: 'state',
            member: 'gate-1',
            from: 'posted',
            to: 'alert',
          },
        },
      ],
    };
    render(
      <Harness
        selected="gate-1"
        readBack={castleMachinesReadBack()}
        shownFeed={castleFeed}
      />
    );
    // Positive first: the castle's machine is drawn for gate-1.
    expect(
      document.querySelector('[data-machine="gate-1-policy"]')
    ).not.toBeNull();
    expect(screen.queryByTestId('machine-table-rows')).toBeNull();
    expect(screen.queryByText('When a table asks how it plays')).toBeNull();
  });
});

describe('a refused site says why there is no machine', () => {
  it('shows the refusal’s own sentence, not "has not said"', () => {
    render(
      <Harness
        selected={GAMBLER_ONE}
        readBack={null}
        refusals={[
          {
            place: 'File key',
            message: 'that key is a reference; save it under your own key',
          },
        ]}
      />
    );
    expect(
      screen.getByText(
        /The site is refused, so the engine has not read the machines back\./
      )
    ).toBeTruthy();
    expect(
      screen.getByText(
        /File key: that key is a reference; save it under your own key/
      )
    ).toBeTruthy();
    expect(screen.queryByText(/has not said the machines/)).toBeNull();
  });

  it('with no refusal and no cause it still says the old words', () => {
    render(<Harness selected={GAMBLER_ONE} readBack={null} />);
    expect(
      screen.getByText('The engine has not said the machines yet.')
    ).toBeTruthy();
  });

  it('with no refusal but a cause, it says the cause', () => {
    render(
      <Harness
        selected={GAMBLER_ONE}
        readBack={null}
        unavailable="The server has not checked this draft yet."
      />
    );
    expect(
      screen.getByText('The server has not checked this draft yet.')
    ).toBeTruthy();
  });
});

describe('the timeline says each ask as what happened', () => {
  const start = {
    creatures: [
      { id: GAMBLER_ONE, cell: { q: -1, r: 0 } },
      { id: GAMBLER_TWO, cell: { q: 1, r: 0 } },
    ],
    partyStart: { q: 0, r: 0 },
    self: WATCH.member,
  };
  const names = new Map([
    [GAMBLER_ONE, 'Off-duty gambler'],
    [GAMBLER_TWO, 'Off-duty gambler'],
  ]);
  const textsOf = (id: string): string[] =>
    timelineOf(start, guardTableRunRows(), names)
      .rows.find((r) => r.id === id)!
      .cells.flatMap((c) => (c.did?.text ? [c.did.text] : []));

  it('names the way, the numbers handed and which row it was; record only', () => {
    const texts = textsOf(GAMBLER_ONE);
    // Positive first: the sober ask is there.
    const sober = texts.find((t) => t.includes('→ careful'));
    expect(sober).toBeTruthy();
    expect(sober).toContain('asked how it plays → careful');
    expect(sober).toContain('pot 60, stake 20');
    expect(sober).toContain('row 4 of its table');
    expect(sober).toContain('record only');
    const drunk = texts.join(' ');
    expect(drunk).toContain('asked how it plays → only-threes');
    expect(drunk).toContain('asked how it plays → reckless');
    expect(drunk).toContain('row 2 of its table');
    expect(drunk).toContain('row 1 of its table');
  });

  it('tells the two same-named gamblers apart by their own ways', () => {
    const two = textsOf(GAMBLER_TWO).join(' ');
    expect(two).toContain('asked how it plays → watcher');
    expect(two).toContain('asked how it plays → best-two');
    expect(two).not.toContain('careful');
  });
});

describe('the timeline cell reads the ask in visible text', () => {
  const TIMELINE_NAMES = new Map([
    [GAMBLER_ONE, 'Off-duty gambler'],
    [GAMBLER_TWO, 'Off-duty gambler (2)'],
  ]);
  function TimelineHarness(): React.JSX.Element {
    const run = useRunFold(WATCH, draft, feed);
    return (
      <StudioWatchTimeline
        watch={WATCH}
        run={run}
        draft={draft}
        names={TIMELINE_NAMES}
      />
    );
  }
  const cellTexts = (member: string): string[] =>
    screen
      .getAllByTestId('timeline-cell')
      .filter((c) => c.dataset.member === member)
      .map((c) => c.textContent ?? '')
      .filter(Boolean);

  it('says the way in the cell, not only "play"', () => {
    render(<TimelineHarness />);
    const texts = cellTexts(GAMBLER_ONE);
    // Positive first: the cell has text, and it names the sober way.
    expect(texts).toContain('→ careful');
    expect(texts).not.toContain('play');
  });

  it('several asks with different ways in one cell: the last way and how many others', () => {
    render(<TimelineHarness />);
    // gambler-1 was asked twice in one step and answered only-threes, then reckless.
    expect(cellTexts(GAMBLER_ONE)).toContain('→ reckless +1');
    // gambler-2 was asked best-two, then watcher.
    expect(cellTexts(GAMBLER_TWO)).toContain('→ watcher +1');
  });

  it('the hover still carries the full line', () => {
    render(<TimelineHarness />);
    const cell = screen
      .getAllByTestId('timeline-cell')
      .find((c) => c.textContent === '→ careful')!;
    expect(cell.getAttribute('title')).toContain(
      'asked how it plays → careful · pot 60, stake 20 · row 4 of its table · record only'
    );
  });
});

describe('a same-named row keeps its number visible', () => {
  function TimelineHarness({
    names,
  }: {
    names: ReadonlyMap<string, string>;
  }): React.JSX.Element {
    const run = useRunFold(WATCH, draft, feed);
    return (
      <StudioWatchTimeline
        watch={WATCH}
        run={run}
        draft={draft}
        names={names}
      />
    );
  }

  it('the (2) is its own element that never shrinks, apart from the name that is cut', () => {
    render(
      <TimelineHarness
        names={
          new Map([
            [GAMBLER_ONE, 'Off-duty gambler'],
            [GAMBLER_TWO, 'Off-duty gambler (2)'],
          ])
        }
      />
    );
    const header = screen
      .getAllByRole('rowheader')
      .find((h) => h.textContent === 'Off-duty gambler (2)')!;
    // Positive first: the whole name reads in full.
    expect(header).toBeTruthy();
    const tail = within(header).getByTestId('timeline-name-tail');
    expect(tail.textContent).toBe(' (2)');
    expect(tail.style.flexShrink).toBe('0');
    // The first guard, with no number, has none.
    const first = screen
      .getAllByRole('rowheader')
      .find((h) => h.textContent === 'Off-duty gambler')!;
    expect(within(first).queryByTestId('timeline-name-tail')).toBeNull();
  });
});

describe('All decisions counts the table asks', () => {
  it('lists each of gambler-1’s asks, labelled as a table ask', () => {
    render(<Harness selected={GAMBLER_ONE} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Trace' }));
    fireEvent.click(screen.getByRole('button', { name: 'All decisions' }));
    expect(
      screen.getByText(/3 recorded decisions across the run/)
    ).toBeTruthy();
    const trace = within(screen.getByTestId('watch-trace'));
    expect(trace.getAllByText(/Table ask/)).toHaveLength(3);
    expect(trace.getByText(/asked how it plays → reckless/)).toBeTruthy();
    expect(trace.getByText(/asked how it plays → careful/)).toBeTruthy();
  });
});

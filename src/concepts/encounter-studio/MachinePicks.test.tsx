/**
 * WHAT EACH STATE PICKS FROM (rpg-project#1583, slice S8): under a routine's
 * drawing, a line per picking step built only from what the engine serves, and
 * the list's own rows behind a fold. The read-back and the machine words are
 * the real ones of the one-door engine (fixtures/door*.ts).
 */
import type { RecordFeedSnapshot } from '@/components/session/recordFeed';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoomDraft } from '../world-building/roomDraft';
import { doorMachineWords } from './fixtures/doorMachineWords';
import { doorReadBack } from './fixtures/doorReadBack';
import { DOOR_PARTY, doorRunRows } from './fixtures/doorRun';
import { MachinePicks } from './MachinePicks';
import { machineOf } from './machineView';
import type { MachineWords } from './machineWords';
import { useRunFold, type WatchedRun } from './runWatch';
import { StudioWatch } from './StudioWatch';

let servedWords: MachineWords | null = null;
vi.mock('./useMachineWords', () => ({
  useMachineWords: () =>
    servedWords
      ? { status: 'ready', words: servedWords }
      : { status: 'unavailable', words: null, reason: 'none' },
}));

afterEach(() => {
  cleanup();
  servedWords = null;
});

const WATCH: WatchedRun = { session: 'run-door', member: DOOR_PARTY };
const draft = createRoomDraft(
  { version: 1, id: 'scene', name: 'Watch', items: [], groups: [] },
  'room'
);
const readBack = doorReadBack();
const feed: RecordFeedSnapshot = { rows: doorRunRows(), notice: undefined };

function Tab({ creature }: { creature: string }): React.JSX.Element {
  const run = useRunFold(WATCH, draft, feed);
  if (run.selected !== creature) run.setSelected(creature);
  return (
    <StudioWatch
      watch={WATCH}
      run={run}
      readBack={readBack}
      names={new Map([[creature, 'Off-duty gambler']])}
      onStop={vi.fn()}
      onPlayInGame={vi.fn()}
    />
  );
}
const lineOf = (state: string, key: string) =>
  within(document.querySelector(`[data-picks-state="${state}"]`) as HTMLElement)
    .getAllByTestId('machine-pick-says')
    .find((n) => n.closest('li')!.getAttribute('data-pick-line') === key)!;

describe('what each state picks from, on the Machine tab', () => {
  it('a line per picking step: the moment’s served label, "(the table)" from its sender, the list', () => {
    servedWords = doorMachineWords();
    render(<Tab creature="off-duty-gambler-1" />);
    // Positive first: both states have lines.
    expect(screen.getByTestId('machine-picks')).toBeTruthy();
    expect(
      [...document.querySelectorAll('[data-picks-state]')].map((n) =>
        n.getAttribute('data-picks-state')
      )
    ).toEqual(['sober', 'drunk']);
    expect(lineOf('sober', 'rolled>sober-hand').textContent).toBe(
      'sees the roll (the table): picks from `sober-hand`'
    );
    expect(lineOf('drunk', 'rolled>drunk-hand').textContent).toBe(
      'sees the roll (the table): picks from `drunk-hand`'
    );
    // The world's own moment says no sender, so no "(the …)" is added.
    expect(lineOf('drunk', 'time>time').textContent).toBe(
      'time passes: picks from `time`'
    );
  });

  it('"(the table)" is only said when the words say the moment has a sender', () => {
    const words = doorMachineWords();
    for (const beat of words.beats) beat.sender = '';
    servedWords = words;
    render(<Tab creature="off-duty-gambler-1" />);
    // Positive first: the line is still drawn, with its served label.
    expect(lineOf('drunk', 'rolled>drunk-hand').textContent).toBe(
      'sees the roll: picks from `drunk-hand`'
    );
    expect(document.body.textContent).not.toContain('(the table)');
  });

  it('with no machine words the engine’s ids stand in: nothing is guessed', () => {
    servedWords = null;
    render(<Tab creature="off-duty-gambler-1" />);
    expect(lineOf('drunk', 'rolled>drunk-hand').textContent).toBe(
      'rolled: picks from `drunk-hand`'
    );
    expect(document.body.textContent).not.toContain('(the table)');
  });

  it('the list’s rows are the read-back’s sentences, unchanged, behind a fold', () => {
    servedWords = doorMachineWords();
    render(<Tab creature="off-duty-gambler-1" />);
    const line = lineOf('drunk', 'rolled>drunk-hand').closest('li')!;
    const fold = within(line).getByTestId(
      'machine-pick-rows'
    ) as HTMLDetailsElement;
    // A fold, closed until asked.
    expect(fold.tagName).toBe('DETAILS');
    expect(fold.open).toBe(false);
    const said = machineOf(readBack, 'gambler-one')!.tableRows.filter(
      (r) => r.key === 'drunk-hand'
    );
    expect(said.length).toBeGreaterThan(0);
    expect([...fold.querySelectorAll('li')].map((l) => l.textContent)).toEqual(
      said.map((r) => r.sentence)
    );
    // The other list's rows are not under this line.
    expect(fold.textContent).not.toContain('steady-gambler');
  });

  it('gambler-two reads the same way, with his own lists', () => {
    servedWords = doorMachineWords();
    render(<Tab creature="off-duty-gambler-2" />);
    expect(lineOf('ready', 'dealt>deal-hand').textContent).toBe(
      'dealt a hand (the table): picks from `deal-hand`'
    );
    expect(lineOf('wary', 'dealt>watch-hand').textContent).toBe(
      'dealt a hand (the table): picks from `watch-hand`'
    );
  });
});

describe('MachinePicks on its own', () => {
  it('a state whose steps pick nothing has no heading; one that does has', () => {
    const view = machineOf(readBack, 'gambler-one')!;
    const { rerender } = render(
      <MachinePicks view={view} words={doorMachineWords()} />
    );
    expect(document.querySelector('[data-picks-state="drunk"]')).toBeTruthy();
    rerender(
      <MachinePicks
        view={{ ...view, steps: view.steps.filter((s) => s.from !== 'drunk') }}
        words={doorMachineWords()}
      />
    );
    expect(document.querySelector('[data-picks-state="sober"]')).toBeTruthy();
    expect(document.querySelector('[data-picks-state="drunk"]')).toBeNull();
    rerender(
      <MachinePicks view={{ ...view, steps: [] }} words={doorMachineWords()} />
    );
    expect(screen.queryByTestId('machine-picks')).toBeNull();
  });
});

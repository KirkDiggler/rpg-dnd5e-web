/* eslint-disable @typescript-eslint/no-explicit-any -- the tests edit the fixtures' JSON freely */
/**
 * A STATE'S PLAY LIST, shown and edited (rpg-project#1458, ruling 20): the
 * Behaviours page draws the same play-list sections the run view's Machine tab
 * does, and the Edit tab sets a state's `play:` and the rows of its list (a
 * way and a weight), keeping what it cannot draw byte for byte. The
 * definitions are the states walk site's, as its file writes them.
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RowRefusalsContext } from '../world-building/rowRefusals';
import { readDraftYaml } from './draftFile';
import { guardStatesDefinitions } from './fixtures/guardStatesDefinitions';
import { guardStatesReadBack } from './fixtures/guardStatesReadBack';
import served from './fixtures/the-mad-king-served.yaml?raw';
import { gameWaysOf } from './gameWays';
import {
  isPlayRow,
  newPlayRow,
  playKeyOf,
  playListKeysOf,
  playRowOf,
  playShareOf,
  tableRowsOf,
  withPlayRowWay,
  withPlayRowWeight,
  withStatePlay,
  type Node,
} from './machineEdit';
import { MachineStateEdit, STUDIO_ROOT } from './MachineStateEdit';
import { RevealProvider } from './reveal';
import { StudioBehaviours } from './StudioBehaviours';

afterEach(cleanup);

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const defOf = (id: string): Node => clone(guardStatesDefinitions[id]) as Node;
const readBack = guardStatesReadBack();

function Edit({
  id = 'gambler-one',
  state = 'drunk',
  initial,
  commits,
  refusals = [],
}: {
  id?: string;
  state?: string;
  initial?: Node;
  commits: Node[];
  refusals?: { path: string; message: string }[];
}) {
  const [d, setD] = useState<Node>(initial ?? defOf(id));
  return (
    <div className={STUDIO_ROOT}>
      <RowRefusalsContext.Provider value={{ refusals }}>
        <RevealProvider>
          <MachineStateEdit
            routine={id}
            state={state}
            definition={d}
            readBack={readBack}
            readBackIsCurrent
            onCommit={(edit) => {
              const next = edit(d);
              commits.push(next);
              setD(next);
              return true;
            }}
          />
        </RevealProvider>
      </RowRefusalsContext.Provider>
    </div>
  );
}

describe('which lists are play lists', () => {
  it('a state names it, or it is `table`, or every row plays a way and no step picks it', () => {
    // Positive first: the two named lists.
    expect(playListKeysOf(defOf('gambler-one'))).toEqual(['steady', 'wild']);
    // `time` holds a hold row and a step picks it: a combat list.
    expect(playListKeysOf(defOf('gambler-one'))).not.toContain('time');
    // gambler-two: `table` with no state naming it.
    expect(playListKeysOf(defOf('gambler-two'))).toEqual(['table']);
    // Every row plays a way and nothing picks it, though no state names it.
    const loose = defOf('gambler-two');
    (loose.table as any).extra = [{ play: 'best-two' }];
    expect(playListKeysOf(loose)).toEqual(['table', 'extra']);
    // A step picking it makes it a combat list again.
    (loose.recipe as any).states.ready.transitions[0].do = [{ pick: 'extra' }];
    expect(playListKeysOf(loose)).toEqual(['table']);
    // `table` is a play list by its key, even with a row that plays no way.
    const keyed = defOf('gambler-two');
    (keyed.table as any).table.push({ hold: {} });
    expect(playListKeysOf(keyed)).toEqual(['table']);
    // A list a state names is a play list even when a row is not a play row.
    const odd = defOf('gambler-one');
    (odd.table as any).wild.push({ hold: {} });
    expect(playListKeysOf(odd)).toContain('wild');
  });
});

describe('the pure play edits keep everything they do not set', () => {
  it('a state’s play is set before its steps, removed to the original, and nothing else moves', () => {
    const def = defOf('gambler-two');
    const set = withStatePlay(def, 'ready', 'table');
    expect(Object.keys((set.recipe as any).states.ready)).toEqual([
      'play',
      'transitions',
    ]);
    expect(playKeyOf(set, 'ready')).toBe('table');
    // Removing it gives back the definition exactly, key order included.
    expect(JSON.stringify(withStatePlay(set, 'ready', null))).toBe(
      JSON.stringify(def)
    );
    // Setting what is written changes nothing.
    const one = defOf('gambler-one');
    expect(JSON.stringify(withStatePlay(one, 'drunk', 'wild'))).toBe(
      JSON.stringify(one)
    );
    // The other state and the table are the same objects' text.
    const moved = withStatePlay(one, 'drunk', 'steady');
    expect((moved.recipe as any).states.sober).toEqual(
      (one.recipe as any).states.sober
    );
    expect(moved.table).toEqual(one.table);
    expect(() => withStatePlay(one, 'nowhere', 'wild')).toThrow(
      /no such state/
    );
  });

  it('a row’s way and weight edit keep its `when`, its unknown keys and their order', () => {
    const row = {
      when: [{ number: { name: 'pot', at_least: 40 } }],
      play: 'watcher',
      mystery: { a: 1 },
    };
    const way = withPlayRowWay(row, 'best-two');
    expect(JSON.stringify(way)).toBe(
      JSON.stringify({ ...row, play: 'best-two' })
    );
    const weighted = withPlayRowWeight(row, 4);
    expect(Object.keys(weighted)).toEqual([
      'when',
      'play',
      'mystery',
      'weight',
    ]);
    expect(weighted.when).toEqual(row.when);
    expect(JSON.stringify(withPlayRowWeight(weighted, null))).toBe(
      JSON.stringify(row)
    );
    expect(newPlayRow('careful')).toEqual({ play: 'careful' });
    expect(isPlayRow({ hold: {} })).toBe(false);
    expect(playRowOf({ play: 'x' }).weight).toBeNull();
  });

  it('a share counts a row with no weight as 1 and says when not every row is open', () => {
    const wild = tableRowsOf(defOf('gambler-one'), 'wild');
    expect(playShareOf(wild, 0)).toEqual({ mine: 3, of: 6, allOpen: true });
    const table = tableRowsOf(defOf('gambler-two'), 'table');
    expect(playShareOf(table, 1)).toEqual({ mine: 1, of: 2, allOpen: false });
    expect(playShareOf([{ hold: {} }, { play: 'a' }], 0)).toBeNull();
  });

  it('every no-op edit of both gamblers round-trips byte for byte', () => {
    for (const id of Object.keys(guardStatesDefinitions)) {
      const def = defOf(id);
      const text = JSON.stringify(def);
      const states = Object.keys((def.recipe as any).states);
      for (const state of states)
        expect(
          JSON.stringify(withStatePlay(def, state, playKeyOf(def, state)))
        ).toBe(text);
      for (const [key, rows] of Object.entries(def.table as Node))
        (rows as unknown[]).forEach((row, i) => {
          const r = playRowOf(row);
          if (!r.drawable) return;
          expect(JSON.stringify(withPlayRowWay(row, r.way))).toBe(
            JSON.stringify(row)
          );
          expect(JSON.stringify(withPlayRowWeight(row, r.weight))).toBe(
            JSON.stringify(row)
          );
          void key;
          void i;
        });
    }
  });
});

describe('the Edit tab of a state that plays from a list', () => {
  it('says the list it plays from and draws its rows as a way and a weight with the share', () => {
    const commits: Node[] = [];
    render(<Edit commits={commits} />);
    const select = screen.getByLabelText(
      'The list drunk plays from'
    ) as HTMLSelectElement;
    expect(select.value).toBe('wild');
    expect([...select.options].map((o) => o.value)).toEqual([
      '',
      'time',
      'steady',
      'wild',
    ]);
    const rows = document.querySelectorAll(
      '[data-play-rows="wild"] [data-play-row]'
    );
    expect(rows).toHaveLength(3);
    expect(
      (screen.getByLabelText('The way of wild row 1') as HTMLSelectElement)
        .value
    ).toBe('reckless');
    expect(
      (screen.getByLabelText('Weight of wild row 1') as HTMLInputElement).value
    ).toBe('3');
    expect(rows[0]!.querySelector('[data-share]')!.textContent).toBe(
      'weight 3 of 6'
    );
    // The engine's sentence for the way is offered beside it.
    expect(rows[0]!.querySelector('[data-way-says]')!.textContent).not.toBe('');
    expect(commits).toHaveLength(0);
  });

  it('picks another list, or none, as one commit each, writing and removing `play`', () => {
    const commits: Node[] = [];
    render(<Edit commits={commits} />);
    fireEvent.change(screen.getByLabelText('The list drunk plays from'), {
      target: { value: 'steady' },
    });
    expect(commits).toHaveLength(1);
    expect(playKeyOf(commits[0]!, 'drunk')).toBe('steady');
    fireEvent.change(screen.getByLabelText('The list drunk plays from'), {
      target: { value: '' },
    });
    expect(commits).toHaveLength(2);
    expect(playKeyOf(commits[1]!, 'drunk')).toBeNull();
    // Nothing else moved.
    expect(commits[1]!.table).toEqual(defOf('gambler-one').table);
    expect((commits[1]!.recipe as any).states.sober).toEqual(
      (defOf('gambler-one').recipe as any).states.sober
    );
  });

  it('makes a new list and plays from it in ONE commit', () => {
    const commits: Node[] = [];
    render(<Edit commits={commits} />);
    fireEvent.change(screen.getByLabelText('New list to play from name'), {
      target: { value: 'calm' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add a list' }));
    expect(commits).toHaveLength(1);
    expect(playKeyOf(commits[0]!, 'drunk')).toBe('calm');
    expect((commits[0]!.table as any).calm).toEqual([]);
    // A taken name is refused in words and writes nothing.
    fireEvent.change(screen.getByLabelText('New list to play from name'), {
      target: { value: 'wild' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add a list' }));
    expect(commits).toHaveLength(1);
    expect(screen.getByRole('alert').textContent).toContain('already a list');
  });

  it('changes a way and a weight, one commit each, touching only that row', () => {
    const commits: Node[] = [];
    render(<Edit commits={commits} />);
    const before = defOf('gambler-one');
    fireEvent.change(screen.getByLabelText('The way of wild row 2'), {
      target: { value: 'careful' },
    });
    expect(commits).toHaveLength(1);
    expect((commits[0]!.table as any).wild).toEqual([
      { play: 'reckless', weight: 3 },
      { play: 'careful', weight: 2 },
      { play: 'best-two', weight: 1 },
    ]);
    const w = screen.getByLabelText('Weight of wild row 3');
    fireEvent.change(w, { target: { value: '4' } });
    fireEvent.blur(w);
    expect(commits).toHaveLength(2);
    expect((commits[1]!.table as any).wild[2]).toEqual({
      play: 'best-two',
      weight: 4,
    });
    // The share follows.
    expect(
      document.querySelector('[data-play-row="2"] [data-share]')!.textContent
    ).toBe('weight 4 of 9');
    // The untouched parts are the file's text.
    expect(JSON.stringify(commits[1]!.recipe)).toBe(
      JSON.stringify(before.recipe)
    );
    expect(JSON.stringify((commits[1]!.table as any).steady)).toBe(
      JSON.stringify((before.table as any).steady)
    );
  });

  it('an unchanged weight (blur, Enter) writes nothing; an emptied one removes the key', () => {
    const commits: Node[] = [];
    render(<Edit commits={commits} />);
    const w = screen.getByLabelText('Weight of wild row 1');
    fireEvent.blur(w);
    fireEvent.keyDown(w, { key: 'Enter' });
    expect(commits).toHaveLength(0);
    fireEvent.change(w, { target: { value: '' } });
    fireEvent.blur(w);
    expect(commits).toHaveLength(1);
    expect((commits[0]!.table as any).wild[0]).toEqual({ play: 'reckless' });
  });

  it('adds a way as a PLAY row of the picked way, never the combat default', () => {
    const commits: Node[] = [];
    render(<Edit commits={commits} />);
    const add = screen.getByLabelText(
      'The way to add to wild'
    ) as HTMLSelectElement;
    // The game's ways, authored and built in, are the choices.
    const names = gameWaysOf(readBack).map((w) => w.way);
    expect(names.length).toBeGreaterThan(2);
    expect(
      [...add.options].map((o) => o.value.replace(/ \(built in\)$/, ''))
    ).toEqual(names);
    fireEvent.change(add, { target: { value: 'watcher' } });
    expect(
      document.querySelector(
        '[data-play-add] [data-way-says], .es-play-add [data-way-says]'
      )!.textContent
    ).toBe(gameWaysOf(readBack).find((w) => w.way === 'watcher')!.sentence);
    fireEvent.click(screen.getByRole('button', { name: 'Add a way to wild' }));
    expect(commits).toHaveLength(1);
    const wild = (commits[0]!.table as any).wild;
    expect(wild).toHaveLength(4);
    expect(wild[3]).toEqual({ play: 'watcher' });
    expect(wild[3]).not.toHaveProperty('hold');
    expect(wild[3]).not.toHaveProperty('when');
  });

  it('moves and removes rows, each one commit, every key kept', () => {
    const commits: Node[] = [];
    render(<Edit commits={commits} />);
    fireEvent.click(screen.getByLabelText('Move wild row 2 up'));
    expect((commits[0]!.table as any).wild.map((r: any) => r.play)).toEqual([
      'only-threes',
      'reckless',
      'best-two',
    ]);
    fireEvent.click(screen.getByLabelText('Remove wild row 3'));
    expect(commits).toHaveLength(2);
    expect((commits[1]!.table as any).wild).toHaveLength(2);
  });

  it('every edit is exactly one commit to the whole definition, so one Undo undoes it', () => {
    const onCommit = vi.fn(() => true);
    render(
      <div className={STUDIO_ROOT}>
        <RevealProvider>
          <MachineStateEdit
            routine="gambler-one"
            state="drunk"
            definition={defOf('gambler-one')}
            readBack={readBack}
            readBackIsCurrent
            onCommit={onCommit}
          />
        </RevealProvider>
      </div>
    );
    fireEvent.change(screen.getByLabelText('The list drunk plays from'), {
      target: { value: 'steady' },
    });
    fireEvent.change(screen.getByLabelText('The way of wild row 1'), {
      target: { value: 'careful' },
    });
    fireEvent.click(screen.getByLabelText('Add a way to wild'));
    fireEvent.click(screen.getByLabelText('Remove wild row 1'));
    expect(onCommit).toHaveBeenCalledTimes(4);
  });
});

describe('what the form cannot draw is shown and kept', () => {
  it('a row’s `when` is shown in the engine’s words, read-only, and survives every edit of its row and the list', () => {
    const commits: Node[] = [];
    render(<Edit id="gambler-two" state="ready" commits={commits} />);
    // gambler-two's state names no list: the `table` list is shown, and said so.
    expect(
      document.querySelector('[data-play-default]')!.textContent
    ).toContain('`table`');
    const when = document.querySelector(
      '[data-play-row="0"] [data-play-when]'
    )!;
    expect(when.textContent).toContain("if the asker's `pot` is at least 40");
    expect(
      document.querySelector('[data-play-row="0"] input[aria-label*="when" i]')
    ).toBeNull();
    // Positive first: row 2 has no `when` and shows none.
    expect(
      document.querySelector('[data-play-row="1"] [data-play-when]')
    ).toBeNull();
    const original = defOf('gambler-two');
    fireEvent.change(screen.getByLabelText('The way of table row 1'), {
      target: { value: 'best-two' },
    });
    const w = screen.getByLabelText('Weight of table row 1');
    fireEvent.change(w, { target: { value: '2' } });
    fireEvent.blur(w);
    fireEvent.click(screen.getByLabelText('Move table row 1 down'));
    fireEvent.click(screen.getByLabelText('Move table row 2 up'));
    const last = (commits.at(-1)!.table as any).table[0];
    expect(last.when).toEqual((original.table as any).table[0].when);
    expect(JSON.stringify(last.when)).toBe(
      JSON.stringify((original.table as any).table[0].when)
    );
  });

  it('a `when` is shown as written when the read-back is not this document’s', () => {
    const commits: Node[] = [];
    const def = defOf('gambler-two');
    render(
      <div className={STUDIO_ROOT}>
        <RevealProvider>
          <MachineStateEdit
            routine="gambler-two"
            state="ready"
            definition={def}
            readBack={readBack}
            readBackIsCurrent={false}
            onCommit={(e) => {
              commits.push(e(def));
              return true;
            }}
          />
        </RevealProvider>
      </div>
    );
    const when = document.querySelector(
      '[data-play-row="0"] [data-play-when] code'
    )!;
    expect(when.textContent).toBe(
      JSON.stringify((def.table as any).table[0].when)
    );
  });

  it('an unknown key on a play row is named and kept; a row that plays no way is shown as written and kept', () => {
    const def = defOf('gambler-one');
    (def.table as any).wild[1] = {
      play: 'only-threes',
      weight: 2,
      mystery: 'x',
    };
    (def.table as any).wild.push({ hold: {} });
    const commits: Node[] = [];
    render(<Edit initial={def} commits={commits} />);
    expect(
      document.querySelector('[data-play-row="1"] [data-play-other]')!
        .textContent
    ).toContain('mystery');
    const undrawn = document.querySelector('[data-play-row="3"]')!;
    // Positive first: the three play rows are drawn.
    expect(
      document.querySelectorAll('[data-play-row][data-drawable]')
    ).toHaveLength(3);
    expect(undrawn.hasAttribute('data-drawable')).toBe(false);
    expect(undrawn.textContent).toContain('{"hold":{}}');
    expect(undrawn.querySelector('select, input')).toBeNull();
    // Editing another row writes the undrawn row and the unknown key unchanged.
    fireEvent.change(screen.getByLabelText('The way of wild row 1'), {
      target: { value: 'careful' },
    });
    const wild = (commits[0]!.table as any).wild;
    expect(wild[1]).toEqual({ play: 'only-threes', weight: 2, mystery: 'x' });
    expect(wild[3]).toEqual({ hold: {} });
    // And it can be moved and removed.
    fireEvent.click(screen.getByLabelText('Remove wild row 4'));
    expect((commits.at(-1)!.table as any).wild).toHaveLength(3);
  });
});

describe('a play list never opens the combat form; the engine is the validator', () => {
  it('"List" of a step that does one of a play list shows the play rows editor; a combat list still shows the combat form', () => {
    const def = defOf('gambler-one');
    (def.recipe as any).states.drunk.transitions.push({
      on: 'time',
      do: [{ pick: 'wild' }],
    });
    const commits: Node[] = [];
    render(<Edit initial={def} commits={commits} />);
    // Positive first: the `time` list is a combat list and gets the combat form.
    fireEvent.click(screen.getByLabelText('Open the list of drunk step 1'));
    let dialog = document.querySelector('.es-dialog')!;
    expect(dialog.querySelector('[data-play-rows]')).toBeNull();
    expect(
      within(dialog as HTMLElement).getByLabelText('Add a row to time')
    ).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close the list'));
    // The `wild` list is a play list: no combat controls at all.
    fireEvent.click(screen.getByLabelText('Open the list of drunk step 2'));
    dialog = document.querySelector('.es-dialog')!;
    expect(dialog.querySelector('[data-play-rows="wild"]')).toBeTruthy();
    expect(
      within(dialog as HTMLElement).queryByLabelText('Add a row to wild')
    ).toBeNull();
    expect(dialog.querySelector('[aria-label^="Edit wild row"]')).toBeNull();
    expect(dialog.textContent).not.toContain('Remove condition');
    expect(dialog.querySelector('[aria-label^="Do for"]')).toBeNull();
    // Editing a row there writes a play row, with no hold or fact added.
    fireEvent.change(
      within(dialog as HTMLElement).getByLabelText('The way of wild row 1'),
      {
        target: { value: 'careful' },
      }
    );
    expect((commits.at(-1)!.table as any).wild[0]).toEqual({
      play: 'careful',
      weight: 3,
    });
  });

  it('the engine’s refusals show on the row or list they name, and nowhere else', () => {
    const message =
      'behaviors "gambler-one": the list "wild", which a state answers the table from: row 2 takes only `play`';
    const commits: Node[] = [];
    const none = render(<Edit commits={commits} />);
    // Positive first: with no refusal there is no alert on any row.
    expect(
      document.querySelectorAll('[data-play-row] [data-testid=row-refusal]')
    ).toHaveLength(0);
    none.unmount();
    render(
      <Edit
        commits={commits}
        refusals={[
          { path: 'behaviorDefinitions.gambler-one.table.wild[1]', message },
          {
            path: 'behaviorDefinitions.gambler-one.table.wild',
            message: 'the whole list',
          },
          {
            path: 'behaviorDefinitions.gambler-one.table.steady[0]',
            message: 'not mine',
          },
        ]}
      />
    );
    const row2 = document.querySelector('[data-play-row="1"]')!;
    expect(row2.querySelector('[data-testid=row-refusal]')!.textContent).toBe(
      message
    );
    expect(
      document.querySelector('[data-play-row="0"] [data-testid=row-refusal]')
    ).toBeNull();
    expect(document.querySelector('[data-play-rows]')!.textContent).toContain(
      'the whole list'
    );
    expect(document.body.textContent).not.toContain('not mine');
  });
});

describe('the Behaviours page draws the play lists as the run view does', () => {
  it('lists each state’s list with its rows in the engine’s words, and what the ways do', () => {
    const read = readDraftYaml(served);
    if (!read.ok) throw new Error(read.refusal);
    const scope = {
      ...read.scope,
      unread: {
        ...read.scope.unread,
        behaviorDefinitions: clone(guardStatesDefinitions),
      },
    };
    render(
      <RevealProvider>
        <StudioBehaviours
          document={{ draft: read.draft, scope }}
          readBack={{ readBack, readBackIsCurrent: true, unavailable: null }}
          focus="gambler-one"
          onSelect={vi.fn()}
          onCommitDefinition={vi.fn(() => true)}
        />
      </RevealProvider>
    );
    const panel = screen.getByRole('region', { name: 'Behaviours' });
    // Positive first: the drawing is there.
    expect(panel.querySelector('[data-machine="gambler-one"]')).toBeTruthy();
    const wild = panel.querySelector('ul[data-play-list="wild"]')!;
    expect(wild.querySelectorAll('li')).toHaveLength(3);
    expect(wild.textContent).toContain('plays the way “reckless”');
    expect(
      panel.querySelector('ul[data-play-list="steady"]')!.querySelectorAll('li')
    ).toHaveLength(1);
    expect(
      within(panel).getByText(
        'His play list `wild`: how he plays at a game table while he is `drunk`'
      )
    ).toBeTruthy();
    const ways = [
      ...screen.getByTestId('machine-ways').querySelectorAll('li'),
    ].map((l) => l.textContent);
    expect(ways).toHaveLength(4);
    expect(ways.join(' ')).not.toContain('does not yet say');
    // Each way says what the engine says it does.
    expect([...ways].sort()).toEqual(
      ['careful', 'reckless', 'only-threes', 'best-two']
        .map((w) => gameWaysOf(readBack).find((g) => g.way === w)!.sentence!)
        .sort()
    );
  });
});

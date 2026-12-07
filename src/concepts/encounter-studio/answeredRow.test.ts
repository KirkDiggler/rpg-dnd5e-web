/**
 * A SENDER'S ROW PICK (rpg-project#1583, slice S8): an `answered` beat that
 * names its sender says the pick by itself, the list's `table` beat adds the
 * bundle and the conditions by list and path, and an unanswered landing is the
 * `behavior_decision` beat's own. Real record, machine words and read-back of
 * the one-door engine (fixtures/door*.ts).
 */
import { describe, expect, it } from 'vitest';
import {
  isSenderPick,
  noAnswerOf,
  senderPickOf,
  tableBeatsOf,
} from './answeredRow';
import { doorMachineWords } from './fixtures/doorMachineWords';
import { doorRunRows } from './fixtures/doorRun';

const rows = doorRunRows();
const words = doorMachineWords();
type F = Record<string, unknown>;
const answered = rows
  .filter((r) => r.beat === 'answered')
  .map((r) => r.fields as F);
const tables = tableBeatsOf(rows);
const drunk = (words_: string) =>
  answered.find((f) => f.state === 'drunk' && f.words === words_)!;

describe('which answered beats are a sender’s pick', () => {
  it('one that names its sender, moment, list and path is; the hold row, which carries none, is not', () => {
    const picks = answered.filter(isSenderPick);
    // Positive first: the run has sender picks.
    expect(picks.length).toBeGreaterThan(10);
    expect(picks.every((f) => f.sender === 'table')).toBe(true);
    const hold = answered.filter((f) => !isSenderPick(f));
    expect(hold).toHaveLength(1);
    expect(hold[0]!.sender).toBeUndefined();
    // Each missing piece alone is enough to say it is not one.
    const one = drunk('turns the worst die');
    expect(isSenderPick(one)).toBe(true);
    for (const key of ['sender', 'moment', 'list', 'path'])
      expect(isSenderPick({ ...one, [key]: key === 'path' ? [] : '' })).toBe(
        false
      );
  });
});

describe('what a pick says, from the beat and the list’s table beat', () => {
  it('the drunk gambler with no 3 and turns left: row 2 of `wild-gambler`, his words, why, what he read', () => {
    const f = drunk('turns the worst die');
    expect(f.path).toEqual([0, 1]);
    const said = senderPickOf(f, tables, words);
    expect(said.row).toBe('row 2');
    expect(said.of).toBe('wild-gambler');
    expect(said.list).toBe('drunk-hand');
    const [head, ...rest] = said.text.split(' · ');
    expect(head).toBe(
      'sees the roll (the table): picked row 2 of `wild-gambler`: turns the worst die, because showing.3 at most 0 and turns_left at least 1'
    );
    const text = rest.join(' · ');
    expect(text).toContain('he read: ');
    expect(text).toContain('showing.3 0');
    expect(text).toContain('turns_left 3');
    // The other rows of the bundle: held or not, and the share of those held.
    expect(text).toContain(
      'row 1: not held; row 2: held, loaded 100; row 3: not held; row 4: not held'
    );
    expect(text).toContain(`the die drew ${String(f.roll)} of ${String(f.of)}`);
  });

  it('rolling two 3s: row 1 of the same bundle, because showing.3 at least 2', () => {
    const f = drunk('keeps every die showing 3');
    expect(f.path).toEqual([0, 0]);
    const said = senderPickOf(f, tables, words);
    expect(said.text.split(' · ')[0]).toBe(
      'sees the roll (the table): picked row 1 of `wild-gambler`: keeps every die showing 3, because showing.3 at least 2'
    );
    expect(said.text).toContain('row 1: held, loaded 100; row 2: not held');
  });

  it('a list with no bundle (gambler-two’s) says its own row of the list', () => {
    const f = answered.find(
      (x) => x.creature === 'off-duty-gambler-2' && x.moment === 'dealt'
    )!;
    expect(f.path).toEqual([0]);
    const said = senderPickOf(f, tables, words);
    expect(said.of).toBe('deal-hand');
    expect(said.text.split(' · ')[0]).toBe(
      'dealt a hand (the table): picked row 1 of `deal-hand`: watches the hand, because pot at least 40'
    );
  });

  it('the join is by creature and list key, never by order in the record', () => {
    const f = drunk('turns the worst die');
    const forward = senderPickOf(f, tables, words).text;
    // The same table beats found from the record in the opposite order.
    expect(senderPickOf(f, tableBeatsOf([...rows].reverse()), words).text).toBe(
      forward
    );
    // Another creature's table beat under the same key is not this one's.
    const other = tableBeatsOf(
      rows.map((r) =>
        r.beat === 'table' && (r.fields as F).key === f.key
          ? { ...r, fields: { ...r.fields, creature: 'someone-else' } }
          : r
      )
    );
    const without = senderPickOf(f, other, words).text;
    expect(without).not.toContain('because');
    expect(without).not.toContain('wild-gambler');
  });

  it('without its table beat the bundle and the conditions are left out, not guessed', () => {
    const f = drunk('turns the worst die');
    const said = senderPickOf(f, new Map(), words);
    expect(said.text.split(' · ')[0]).toBe(
      'sees the roll (the table): picked row 2 of entry 1 of `drunk-hand`: turns the worst die'
    );
    // What the beat itself carries is still said.
    expect(said.text).toContain('showing.3 0');
  });

  it('a pick from another sender goes through the same path: no branch on the sender', () => {
    const f = {
      ...drunk('turns the worst die'),
      sender: 'world',
      moment: 'time',
    };
    const said = senderPickOf(f, tables, words);
    // The moment's label is the served one for `time`, and it has no sender.
    expect(said.text.split(' · ')[0]).toBe(
      'time passes: picked row 2 of `wild-gambler`: turns the worst die, because showing.3 at most 0 and turns_left at least 1'
    );
  });

  it('with no machine words the moment is the engine’s id', () => {
    const said = senderPickOf(drunk('turns the worst die'), tables, null);
    expect(said.text.split(' · ')[0]).toMatch(
      /^rolled: picked row 2 of `wild-gambler`/
    );
  });
});

describe('a landing no one answered, from the decision beat alone', () => {
  const decisions = rows
    .filter((r) => r.beat === 'behavior_decision')
    .map((r) => r.fields as F);
  const withResult = (result: string) =>
    decisions.find((d) => (d.landing as F | undefined)?.result === result);

  it('says the moment, the result word and the engine’s reason', () => {
    const d = decisions.find(
      (x) =>
        (x.landing as F | undefined)?.result === 'no_step_picked' &&
        x.member === 'off-duty-gambler-1'
    )!;
    expect(noAnswerOf(d, words)).toEqual({
      result: 'no_step_picked',
      text: 'dealt a hand (the table): no answer (no_step_picked): state sober does not listen for dealt',
    });
  });

  it('draws nothing for a landing that was answered, moved his state, or woke no step', () => {
    // Positive first: the run holds each of them.
    for (const result of ['answered', 'stepped', 'no_step'])
      expect(withResult(result)).toBeTruthy();
    for (const result of ['answered', 'stepped', 'no_step'])
      expect(noAnswerOf(withResult(result)!, words)).toBeNull();
    expect(noAnswerOf({ member: 'x' }, words)).toBeNull();
  });

  it('a result word it does not know is shown as served', () => {
    const d = {
      ...withResult('no_step_picked')!,
      landing: { moment: 'rolled', result: 'no_open_row', sender: 'table' },
    };
    expect(noAnswerOf(d, words)!.result).toBe('no_open_row');
    expect(noAnswerOf(d, words)!.text).toContain('no answer (no_open_row)');
  });
});

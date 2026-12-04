import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isNoSuchTable,
  refusalMeansStaleList,
  tableRefusalSentence,
  UNKNOWN_REFUSAL,
} from './tableRefusal';

afterEach(() => vi.restoreAllMocks());

describe('tableRefusalSentence, the reworded engine', () => {
  it("shows the server's sentence without the code or the sentinel words", () => {
    expect(
      tableRefusalSentence(
        new Error(
          '[failed_precondition] table move: the stake is not covered: You are sitting out of this hand, so you cannot deal it.'
        )
      )
    ).toBe('You are sitting out of this hand, so you cannot deal it.');
  });

  it('reads the same with no handler prefix', () => {
    expect(
      tableRefusalSentence(
        new Error(
          '[failed_precondition] not your turn: Wait for your turn to roll.'
        )
      )
    ).toBe('Wait for your turn to roll.');
  });

  it('prefers the server sentence over a pattern that would also match', () => {
    expect(
      tableRefusalSentence(
        new Error(
          "[failed_precondition] table move: not your turn: It is Bo's turn to roll."
        )
      )
    ).toBe("It is Bo's turn to roll.");
  });

  it('falls back to the pattern table for a message with no such sentence', () => {
    expect(
      tableRefusalSentence(
        new Error('[failed_precondition] target out of range')
      )
    ).toBe('You are too far from the table.');
  });
});

describe('tableRefusalSentence, the cup', () => {
  it.each([
    ['no cup', 'You have no roll under the cup to show.'],
    [
      'beat not passed',
      'The roll has not been under the cup long enough to show yet.',
    ],
    ['not shown', 'Show the roll under the cup to the table first.'],
  ])('%s reads as the server sent it', (words, sentence) => {
    expect(
      tableRefusalSentence(
        new Error(`[failed_precondition] table move: ${words}: ${sentence}`)
      )
    ).toBe(sentence);
  });
});

describe('tableRefusalSentence, the turn limit', () => {
  it('reads as the server sent it, with the number in it', () => {
    for (const sentence of [
      "You have turned 2 dice this hand, the most this table's game allows.",
      "You have turned 1 die this hand, the most this table's game allows.",
    ]) {
      expect(
        tableRefusalSentence(
          new Error(
            `[failed_precondition] table move: already turned: ${sentence}`
          )
        )
      ).toBe(sentence);
    }
  });
});

describe('tableRefusalSentence, a dropped connection', () => {
  it('reads as a connection sentence, not as a refusal by the table', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const text of [
      '[unavailable] fetch failed',
      '[deadline_exceeded] the Show did not answer in time',
      'network error',
    ]) {
      expect(tableRefusalSentence(new Error(text))).toBe(
        'The table could not be reached.'
      );
    }
    expect(warn).not.toHaveBeenCalled();
    // Positive control: an unknown refusal still reads the generic sentence.
    expect(tableRefusalSentence(new Error('[internal] boom'))).toBe(
      UNKNOWN_REFUSAL
    );
  });
});

describe('tableRefusalSentence, watch and turn', () => {
  it.each([
    ['already watching', 'You are already watching this hand.'],
    ['already turned', 'You have already turned a die this hand.'],
    ['cheat not allowed', 'This table does not allow that.'],
    [
      'not at table',
      'You were not dealt in to this hand, so you cannot do that.',
    ],
  ])('%s reads as the server sent it', (words, sentence) => {
    expect(
      tableRefusalSentence(
        new Error(`[failed_precondition] table move: ${words}: ${sentence}`)
      )
    ).toBe(sentence);
  });
});

describe('tableRefusalSentence, the older engine', () => {
  it('a sitting-out dealer reads plainly and never shows the id', () => {
    const s = tableRefusalSentence(
      new Error(
        '[failed_precondition] table move: the stake is not covered: dnd5e tableplay: cannot cover the stake: dealer char_9712ae0d is not dealt in'
      )
    );
    expect(s).toBe('You are sitting out. Deal yourself in first.');
    expect(s).not.toMatch(/char_|failed_precondition/);
  });

  it('a stake nobody can cover reads plainly', () => {
    expect(
      tableRefusalSentence(
        new Error(
          '[failed_precondition] dnd5e tableplay: cannot cover the stake'
        )
      )
    ).toBe('Someone at the table cannot cover the stake.');
  });

  it('other known refusals map to sentences', () => {
    expect(
      tableRefusalSentence(new Error('x: dnd5e tableplay: not your turn'))
    ).toBe('It is not your turn.');
    expect(
      tableRefusalSentence(new Error('x: dnd5e tableplay: table is full'))
    ).toBe('The table is full.');
  });

  it('a sit that is out of reach or short of coins has its own sentence', () => {
    expect(
      tableRefusalSentence(
        new Error('[failed_precondition] target out of range')
      )
    ).toBe('You are too far from the table.');
    expect(
      tableRefusalSentence(
        new Error('[failed_precondition] actor cannot afford this trade')
      )
    ).toBe('You do not have the coins for the stake.');
  });

  it('the session-seat refusal is not the table-seat one', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(
      tableRefusalSentence(
        new Error('[permission_denied] player is not seated in this session')
      )
    ).toBe(UNKNOWN_REFUSAL);
    expect(warn).toHaveBeenCalled();
    expect(
      tableRefusalSentence(new Error('x: dnd5e tableplay: not seated: pc'))
    ).toBe('You are not seated at that table.');
  });

  it('an unknown refusal reads the generic sentence and the raw text goes to the console', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = tableRefusalSentence(new Error('[internal] boom char_abc'));
    expect(s).toBe(UNKNOWN_REFUSAL);
    expect(warn).toHaveBeenCalledWith(
      'table move refused:',
      '[internal] boom char_abc'
    );
  });
});

describe('tableRefusalSentence, a table out of sight', () => {
  it('reads plainly, and is told from other refusals', () => {
    const err = new Error('[not_found] table move: no such table');
    expect(isNoSuchTable(err)).toBe(true);
    expect(tableRefusalSentence(err)).toBe(
      'You cannot see that table from here.'
    );
    // Positive control: another refusal is not "no such table".
    expect(
      isNoSuchTable(new Error('[failed_precondition] not your turn'))
    ).toBe(false);
  });
});

describe('refusalMeansStaleList', () => {
  // The session's own sentences, as the engine words them today
  // (rpg-toolkit rulebooks/dnd5e/session: ErrNoTable, ErrAlreadyAtTable,
  // ErrNotAtTable, then the sentence a player reads).
  const refused = (words: string) =>
    new Error(`[failed_precondition] table move: ${words}`);

  it('an ordinary refusal does not ask for the list again', () => {
    expect(
      refusalMeansStaleList(
        refused(
          "not your turn: You have turned 1 die this hand, the most this table's game allows."
        )
      )
    ).toBe(false);
    expect(
      refusalMeansStaleList(
        refused('table is full: Every seat at this table is taken.')
      )
    ).toBe(false);
  });

  it('no such table asks for the list again', () => {
    expect(
      refusalMeansStaleList(
        refused('no such table: There is no such table in this run.')
      )
    ).toBe(true);
  });

  it('already at this table asks for the list again', () => {
    expect(
      refusalMeansStaleList(
        refused(
          'already seated at this table: You are already sitting at this table.'
        )
      )
    ).toBe(true);
  });

  it('not seated at this table asks for the list again', () => {
    expect(
      refusalMeansStaleList(
        refused(
          'not seated at this table: You are not sitting at this table. Sit down first.'
        )
      )
    ).toBe(true);
  });

  it('the older tableplay wording still does', () => {
    expect(
      refusalMeansStaleList(new Error('dnd5e tableplay: already seated'))
    ).toBe(true);
    expect(
      refusalMeansStaleList(new Error('dnd5e tableplay: not seated'))
    ).toBe(true);
  });
});

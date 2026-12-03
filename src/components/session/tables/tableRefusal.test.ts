import { afterEach, describe, expect, it, vi } from 'vitest';
import { tableRefusalSentence, UNKNOWN_REFUSAL } from './tableRefusal';

afterEach(() => vi.restoreAllMocks());

describe('tableRefusalSentence', () => {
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

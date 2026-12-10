import { create } from '@bufbuild/protobuf';
import { TableWordFormsSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { wordFor } from './gameWords';

const forms = (one = '', many = '', a = '') =>
  create(TableWordFormsSchema, { one, many, a });

describe('the one function that puts a game’s word where a fixed word is (rpg-project#1716)', () => {
  const words = {
    hand: forms('round', 'rounds', 'a round'),
    pot: forms('kitty'),
  };

  it('gives the form asked for, exactly as the author wrote it', () => {
    expect(wordFor(words, 'hand', 'one', 'hand')).toBe('round'); // positive first
    expect(wordFor(words, 'hand', 'many', 'hands')).toBe('rounds');
    expect(wordFor(words, 'hand', 'a', 'a hand')).toBe('a round');
    expect(wordFor(words, 'pot', 'one', 'pot')).toBe('kitty');
  });

  it('adds nothing: no plural, no article', () => {
    // `pot` has no `many`: the fixed plural is kept, never `kittys`.
    expect(wordFor(words, 'pot', 'many', 'pots')).toBe('pots');
    expect(wordFor(words, 'pot', 'a', 'a pot')).toBe('a pot');
    expect(wordFor({ hand: forms('round') }, 'hand', 'many', 'hands')).toBe(
      'hands'
    );
  });

  it('capitalises only a lower-case first letter, and only at a line start', () => {
    expect(wordFor(words, 'hand', 'one', 'Hand', true)).toBe('Round');
    expect(wordFor(words, 'hand', 'many', 'Hands', true)).toBe('Rounds');
    expect(wordFor(words, 'hand', 'one', 'hand', false)).toBe('round'); // mid-line is as written
    expect(
      wordFor({ hand: forms('3rd round') }, 'hand', 'one', 'Hand', true)
    ).toBe('3rd round');
    expect(
      wordFor({ hand: forms('Round') }, 'hand', 'one', 'hand', false)
    ).toBe('Round');
    expect(wordFor({ hand: forms('Round') }, 'hand', 'one', 'Hand', true)).toBe(
      'Round'
    );
    expect(
      wordFor({ hand: forms('"round"') }, 'hand', 'one', 'Hand', true)
    ).toBe('"round"');
  });

  it('an absent map, an absent key or an empty form keeps the fixed word', () => {
    expect(wordFor(undefined, 'hand', 'one', 'hand')).toBe('hand');
    expect(wordFor({}, 'hand', 'one', 'Hand', true)).toBe('Hand');
    expect(wordFor({ hand: forms('', 'rounds') }, 'hand', 'one', 'hand')).toBe(
      'hand'
    );
    expect(wordFor({ hand: forms('round') }, 'button', 'one', 'button')).toBe(
      'button'
    );
  });

  it('a key the screen does not know is ignored', () => {
    expect(
      wordFor(
        { sitting: forms('session'), hand: forms('round') },
        'hand',
        'one',
        'hand'
      )
    ).toBe('round');
    expect(wordFor({ sitting: forms('session') }, 'pot', 'one', 'pot')).toBe(
      'pot'
    );
  });
});

describe('the line-start capital is locale-free and single-character (rpg-project#1716)', () => {
  afterEach(() => vi.restoreAllMocks());
  const cap = (name: string) =>
    wordFor({ hand: forms(name) }, 'hand', 'one', 'Hand', true);

  it('does not depend on the viewers locale', () => {
    // A Turkish locale would turn "inning" into "İnning" if the locale were read.
    const original = String.prototype.toLocaleUpperCase;
    vi.spyOn(String.prototype, 'toLocaleUpperCase').mockImplementation(
      function (this: string) {
        return original.call(this, 'tr');
      }
    );
    expect(cap('inning')).toBe('Inning'); // positive first
  });

  it('capitalises a lower-case letter whose upper case is one character', () => {
    expect(cap('round')).toBe('Round');
    expect(cap('дом')).toBe('Дом'); // a non-Latin letter with a case
  });

  it('leaves a name as written when its first letter has no single-character capital, or is not a lower-case letter', () => {
    expect(cap('ßtart')).toBe('ßtart'); // ß would expand to SS
    expect(cap('3rd round')).toBe('3rd round');
    expect(cap('Round')).toBe('Round');
    expect(cap('"round"')).toBe('"round"');
    expect(cap('木')).toBe('木'); // a letter with no case
  });
});

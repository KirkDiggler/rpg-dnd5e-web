/**
 * A TABLE ASK, as the record says it (rpg-project#1458): a game table asks a
 * guard how it plays, and the guard's machine answers by one of its `table`
 * rows. The engine writes the answer as a record-only `answered` entry
 * (told to no one) carrying the way it chose (`play`), the numbers handed to
 * it (`numbers`, for example the pot and the stake) and which row it was
 * (`entry`, from 0).
 *
 * The words here are the studio's own (placeholders until Kirk looks): the
 * engine says the row, not this line.
 */

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Whether an `answered` entry's fields are a table's ask: it names the way
 * it played. A `time` pick (a hold, a walk) names none. */
export function isTableAsk(fields: Readonly<Record<string, unknown>>): boolean {
  return str(fields.key) === 'table' && str(fields.play) !== '';
}

/** The numbers handed to the guard, in the order they were handed:
 * "pot 60, stake 20". */
function numbersWords(fields: Readonly<Record<string, unknown>>): string {
  const numbers = Array.isArray(fields.numbers) ? fields.numbers : [];
  return numbers
    .flatMap((n) => {
      const entry = n as { name?: unknown; value?: unknown };
      return typeof entry.name === 'string' && typeof entry.value === 'number'
        ? [`${entry.name} ${entry.value}`]
        : [];
    })
    .join(', ');
}

/** What happened, as two lines: the headline names the way, the detail the
 * numbers handed, which row it was, and that it is the record's alone. */
export function tableAskWords(fields: Readonly<Record<string, unknown>>): {
  headline: string;
  detail: string;
} {
  const entry = fields.entry;
  const numbers = numbersWords(fields);
  return {
    headline: `asked how it plays → ${str(fields.play)}`,
    detail: [
      numbers,
      typeof entry === 'number' ? `row ${entry + 1} of its table` : '',
      'record only',
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

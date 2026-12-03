/**
 * A refused table move, in the panel's own words. The server's refusal reads
 * like `[failed_precondition] table move: ... dnd5e tableplay: ...` and can
 * carry a member id, so it is never shown. Known refusals map to a short
 * sentence; anything else reads {@link UNKNOWN_REFUSAL} and the raw text goes
 * to the console only.
 */
export const UNKNOWN_REFUSAL = 'The table refused that move.';

// Order matters: the first match wins, and "is not dealt in" also contains
// "stake" wording the later rule would otherwise catch.
const KNOWN_REFUSALS: ReadonlyArray<readonly [RegExp, string]> = [
  [/not dealt in/i, 'You are sitting out. Deal yourself in first.'],
  [
    /cannot cover the stake|stake is not covered/i,
    'Someone at the table cannot cover the stake.',
  ],
  [/fewer than two seats/i, 'Not enough players can be dealt in.'],
  [/not your turn/i, 'It is not your turn.'],
  [/a hand is open/i, 'A hand is already being played.'],
  [/no hand is open/i, 'No hand is being played. Deal one first.'],
  [/already seated/i, 'You are already at that table.'],
  [/not seated/i, 'You are not seated at that table.'],
  [/table is full/i, 'The table is full.'],
];

export function tableRefusalSentence(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  for (const [pattern, sentence] of KNOWN_REFUSALS) {
    if (pattern.test(raw)) return sentence;
  }
  console.warn('table move refused:', raw);
  return UNKNOWN_REFUSAL;
}

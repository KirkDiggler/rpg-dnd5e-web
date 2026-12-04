/**
 * A refused table move, in words a player can read. Two shapes arrive:
 *
 * - The reworded engine: `[code] table move: <sentinel words>: <a sentence a
 *   player can read>`. The sentence is shown as the server wrote it, without
 *   the `[code]` prefix or the sentinel words before it.
 * - The older engine: `[code] table move: ... dnd5e tableplay: ...`, which can
 *   carry a package name and a member id and is never shown. Known refusals
 *   there map to a short sentence by pattern (the fallback below).
 *
 * Anything else reads {@link UNKNOWN_REFUSAL} and the raw text goes to the
 * console only.
 */
export const UNKNOWN_REFUSAL = 'The table refused that move.';

// Order matters: the first match wins, and "is not dealt in" also contains
// "stake" wording the later rule would otherwise catch.
/**
 * The answer for a table this player cannot see (or that does not exist): the
 * server answers a move on an unseen table exactly as an unknown one.
 */
export function isNoSuchTable(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return /no such table/i.test(raw);
}

// The session's own sentinel words, ahead of the sentence: "no such table: ...",
// "already seated at this table: ...", "not seated at this table: ..." (the
// toolkit's rulebooks/dnd5e/session errors). The older tableplay wording
// ("dnd5e tableplay: already seated" / "not seated") carries the same words.
// "not seated" is also the sentinel of a guard's seat and of "not dealt in",
// which read the list once more for nothing: harmless.
const STALE_LIST_SENTINELS = /\b(?:already seated|not seated)\b/i;

/**
 * A refusal that says my list of tables is wrong: the table is not one I can
 * see, or I am told I am already at a table my screen has me unseated at (or
 * not at one it has me seated at). The screen reads the list again, once.
 */
export function refusalMeansStaleList(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return isNoSuchTable(err) || STALE_LIST_SENTINELS.test(raw);
}

const KNOWN_REFUSALS: ReadonlyArray<readonly [RegExp, string]> = [
  [/no such table/i, 'You cannot see that table from here.'],
  [/not dealt in/i, 'You are sitting out. Deal yourself in first.'],
  [
    /cannot cover the stake|stake is not covered/i,
    'Someone at the table cannot cover the stake.',
  ],
  [/out of range/i, 'You are too far from the table.'],
  [/cannot afford/i, 'You do not have the coins for the stake.'],
  [/cannot be made at this table/i, 'That move cannot be made right now.'],
  [/fewer than two seats/i, 'Not enough players can be dealt in.'],
  [/not your turn/i, 'It is not your turn.'],
  [/a hand is open/i, 'A hand is already being played.'],
  [/no hand is open/i, 'No hand is being played. Deal one first.'],
  [/tableplay: already seated/i, 'You are already at that table.'],
  [/tableplay: not seated/i, 'You are not seated at that table.'],
  [/table is full/i, 'The table is full.'],
];

/** The server's own sentence, or null when the message carries none. */
function serverSentence(raw: string): string | null {
  // The older engine's text names the package or a member id: not for a player.
  if (/tableplay|tablegame|char_/i.test(raw)) return null;
  const withoutCode = raw.replace(/^\[[a-z_]+\]\s*/i, '');
  const last = withoutCode.split(': ').pop()?.trim() ?? '';
  return /^[A-Z]/.test(last) && /[.!?]$/.test(last) ? last : null;
}

/** A dropped connection or a timeout, not a refusal by the table. */
export function isConnectionError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return /\[(unavailable|deadline_exceeded|canceled|aborted)\]|fetch failed|network|timed out|timeout|failed to fetch/i.test(
    raw
  );
}

export function tableRefusalSentence(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const sentence = serverSentence(raw);
  if (sentence) return sentence;
  if (isConnectionError(err)) return 'The table could not be reached.';
  for (const [pattern, sentence] of KNOWN_REFUSALS) {
    if (pattern.test(raw)) return sentence;
  }
  console.warn('table move refused:', raw);
  return UNKNOWN_REFUSAL;
}

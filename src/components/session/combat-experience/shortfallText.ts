import { refLabel } from '@/utils/refs';
import {
  ShortfallReason,
  type Shortfall,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';

/**
 * A refusal as the player reads it: the server's own `text`, always
 * (rpg-project#1859). A thing's row the world lacks the status for
 * (NOT_IN_THIS_WORLD) also names that status, read the one way an id
 * reads. Held and not-in-this-world never fall through to a generic word:
 * with no text they read as the reason's own enum name. "" for every other
 * reason with no text, so a caller keeps its own fallback.
 */
export function shortfallText(why: Shortfall | undefined): string {
  if (!why) return '';
  const status =
    why.reason === ShortfallReason.NOT_IN_THIS_WORLD && why.status
      ? refLabel(why.status)
      : '';
  const own =
    why.text ||
    (why.reason === ShortfallReason.HELD ||
    why.reason === ShortfallReason.NOT_IN_THIS_WORLD
      ? reasonWords(why.reason)
      : '');
  if (status && !own.includes(status))
    return own ? `${own} (${status})` : status;
  return own;
}

/** The reason's own proto name as words: NOT_IN_THIS_WORLD reads "not in this world". */
function reasonWords(reason: ShortfallReason): string {
  return (ShortfallReason[reason] ?? '').toLowerCase().replace(/_/g, ' ');
}

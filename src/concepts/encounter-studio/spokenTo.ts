/**
 * A LINE SAID TO A CREATURE, and what the read-back says that line gives
 * (rpg-project#1458, #1580, #1582; rpg-toolkit#2823).
 *
 * The record has the `spoke` beat (who said which option to whom, and whether
 * it `beaten`: the line landed) and no entry for a status the line then gave:
 * nothing here says a status WAS held, only that the read-back says the line
 * the player said can give one. A status is offered only when ALL of this
 * holds, and anything less says nothing:
 *
 * - the grant names the line by `{option, <id>, of}` (a note's older `on` is
 *   not the join) and the grant belongs to what the line was spoken on: the
 *   target itself, or a conversation its options use (`shared-lines.use`);
 * - the grant gives the status TO THE ONE SPOKEN TO, `{who, spoken_to,
 *   receives}` (a grant to the speaker, or to the party in sight, is not
 *   something the target was offered);
 * - the grant is in the branch the line took: `success[…]` when the `spoke`
 *   beat says it landed (`beaten`), `failure[…]` when it did not; a beat that
 *   does not say names no branch;
 * - that branch holds exactly ONE row: sibling rows of a branch are
 *   alternatives picked by a die (rpg-project#1582), and the beat does not
 *   record which row was picked, so with more than one the read-back alone
 *   cannot say which landed.
 *
 * Grants of more than one carrier that match say nothing.
 */
import type { ReadBack } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';

const BRANCH = /^(.*)\.(success|failure)\[(\d+)\]\./;

/** The statuses the read-back says the line `option`, said to `target`, offers
 * on the branch the outcome took, or null when it names none or cannot be told. */
export function offeredStatusOf(
  readBack: ReadBack | null,
  spoke: { option: string; target: string; beaten?: boolean }
): string | null {
  const { option, target, beaten } = spoke;
  if (!readBack || !option || !target || beaten === undefined) return null;
  const branch = beaten ? 'success' : 'failure';
  const statements = readBack.sections.flatMap((s) =>
    s.groups.flatMap((g) => g.statements)
  );
  // What the line was spoken on: the target and the conversations its
  // options use.
  const subjects = new Set<string>([`creature:${target}`, `prop:${target}`]);
  for (const st of statements) {
    if (st.kind !== 'shared-lines.use' || st.about?.id !== target) continue;
    for (const c of st.connects)
      if (c.kind === 'shared-lines' && c.role === 'speaks-lines-of')
        subjects.add(`shared-lines:${c.id}`);
  }
  const grants = statements.filter((st) => {
    if (
      st.kind !== 'line.grant' ||
      st.about === undefined ||
      !subjects.has(`${st.about.kind}:${st.about.id}`)
    )
      return false;
    if (
      !st.connects.some(
        (c) => c.kind === 'option' && c.id === option && c.role === 'of'
      ) ||
      !st.connects.some((c) => c.kind === 'status' && c.role === 'gives') ||
      !st.connects.some(
        (c) => c.kind === 'who' && c.id === 'spoken_to' && c.role === 'receives'
      )
    )
      return false;
    // The branch the line took, and only one row in it.
    const place = BRANCH.exec(st.path);
    if (!place || place[2] !== branch) return false;
    const rowsIn = statements.filter(
      (row) =>
        row.kind === 'line.row' &&
        row.about?.kind === st.about!.kind &&
        row.about.id === st.about!.id &&
        new RegExp(`^${escape(place[1]!)}\\.${branch}\\[\\d+\\]$`).test(
          row.path
        )
    );
    return rowsIn.length === 1;
  });
  if (grants.length === 0) return null;
  // Two carriers' lines of the same id are not told apart: nothing is said.
  const carriers = new Set(
    grants.map((g) => `${g.about!.kind}:${g.about!.id}`)
  );
  if (carriers.size > 1) return null;
  return [
    ...new Set(
      grants.flatMap((g) =>
        g.connects
          .filter((c) => c.kind === 'status' && c.role === 'gives')
          .map((c) => c.id)
      )
    ),
  ].join(' and ');
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

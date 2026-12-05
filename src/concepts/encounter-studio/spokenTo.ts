/**
 * A LINE SAID TO A CREATURE, and what the read-back says that line gives
 * (rpg-project#1458, #1580; rpg-toolkit#2823).
 *
 * The record has the `spoke` beat (who said which option to whom) and no
 * entry for a status the line then gave: nothing here says a status WAS held.
 * The read-back says a line can give one: each `line` statement and each of
 * its `line.grant` statements carries `{option, <line id>, of}` (a NOTE's
 * grant carries the older `{option, <id>, on}`, which is not the join), and a
 * `line.grant` gives a status as `{status, <id>, gives}`.
 *
 * A line id is unique per carrier, not per site, so the join is the id AND
 * the subject: the grant must belong to what the line was spoken on. From the
 * `spoke` beat's target that is the creature or prop itself, and every
 * conversation its options use (`shared-lines.use`, `{shared-lines, <id>,
 * speaks-lines-of}`). Grants of more than one subject that match say nothing.
 */
import type { ReadBack } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';

/** The statuses the read-back says the line `option`, said to `target`,
 * offers, or null when it names none, or cannot be told from another carrier's
 * line of the same id. */
export function offeredStatusOf(
  readBack: ReadBack | null,
  spoke: { option: string; target: string }
): string | null {
  const { option, target } = spoke;
  if (!readBack || !option || !target) return null;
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
  const grants = statements.filter(
    (st) =>
      st.kind === 'line.grant' &&
      st.about !== undefined &&
      subjects.has(`${st.about.kind}:${st.about.id}`) &&
      st.connects.some(
        (c) => c.kind === 'option' && c.id === option && c.role === 'of'
      ) &&
      st.connects.some((c) => c.kind === 'status' && c.role === 'gives')
  );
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

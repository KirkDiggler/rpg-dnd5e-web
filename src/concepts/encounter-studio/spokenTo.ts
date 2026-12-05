/**
 * A LINE SAID TO A CREATURE, and what the read-back says that line gives
 * (rpg-project#1458, #1580).
 *
 * The record has the `spoke` beat (who said which option to whom) and no
 * entry for a status the line then gave: nothing here says a status WAS held.
 * The read-back says a line can give one (`line.grant`, `gives>status:<id>`),
 * but today the line's id is only inside the line statement's sentence, so the
 * join from the spoken option to its grant is not on the wire.
 *
 * `offeredStatusOf` is that join, in one place. It looks for a `line.grant`
 * statement that names the line by a connection (`{line, <option id>}`, the
 * shape the engine is asked to write: UNVERIFIED until it does) and says the
 * status it gives; with no such connection it says nothing, and the timeline
 * claims only that the creature was spoken to.
 */
import type { ReadBack } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';

export function offeredStatusOf(
  readBack: ReadBack | null,
  option: string
): string | null {
  if (!readBack || !option) return null;
  for (const section of readBack.sections)
    for (const group of section.groups)
      for (const st of group.statements) {
        if (st.kind !== 'line.grant') continue;
        const named = st.connects.some(
          (c) => c.kind === 'line' && c.id === option
        );
        if (!named) continue;
        const status = st.connects.find(
          (c) => c.kind === 'status' && c.role === 'gives'
        )?.id;
        if (status) return status;
      }
  return null;
}

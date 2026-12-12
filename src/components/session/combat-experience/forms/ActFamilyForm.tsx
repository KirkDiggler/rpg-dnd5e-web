import type { Act } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import type { DescribeContext } from '../describeAct';
import { formLines } from './formLines';
import { FormShell, type FormSize } from './FormShell';

/**
 * A verb's own deed (Family ACT), one case per act body. A deed decided by a
 * roll — a swing, a cast, a line, a save, a door forced, a sneak, a rest —
 * shows its formula and breakdown; a deed that rolled nothing is its line.
 */
export function ActFamilyForm({
  act,
  size,
  context,
}: {
  act: Act;
  size: FormSize;
  context: DescribeContext;
}) {
  const body = act.body;
  let rolled: boolean;
  switch (body.case) {
    case 'attack':
    case 'cast':
    case 'activate':
    case 'save':
    case 'deathSave':
    case 'door':
    case 'sneak':
    case 'rest':
      rolled = true;
      break;
    case 'speech':
      // A line shows its formula only when a roll reached this viewer.
      rolled = body.value.roll !== undefined;
      break;
    // A thing done (rpg-project#959): the check reaches the doer alone.
    case 'interact':
      rolled = body.value.roll !== undefined;
      break;
    // RETIRED (rpg-project#934, #989): a `speak` or `arrest` body is no
    // longer sent.
    case 'speak':
    case 'arrest':
    case 'walk':
    case 'loot':
    case 'hold':
    case 'drop':
    case 'equip':
    case 'stay':
    case 'barred':
    case 'relocate':
    case 'show':
      rolled = false;
      break;
    // A step at a game table: its working reaches only the one it is about.
    case 'tableStep':
      rolled = body.value.roll !== undefined;
      break;
    case 'tableAnswer':
    case 'state':
    case 'perception':
    case 'clock':
    case undefined:
      // Another family's body under FAMILY_ACT: say what it is, no formula.
      rolled = false;
      break;
    default: {
      const never: never = body;
      return never;
    }
  }
  const lines = formLines(act, context, rolled);
  if (!lines) return null;
  return <FormShell size={size} lines={lines} kind={`act:${body.case}`} />;
}

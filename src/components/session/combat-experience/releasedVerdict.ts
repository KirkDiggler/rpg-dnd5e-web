import type { RollVerdict } from '@/components/ui/dice/RollHistoryContext';
import {
  AttackOutcome,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';

// Use only the released Story verdict. Totals and targets do not determine it.
export function releasedVerdict({ body }: Act): RollVerdict | undefined {
  if (body.case === 'save') {
    const roll = body.value.roll;
    if (roll?.beaten === undefined) return;
    return {
      passed: roll.beaten,
      label: roll.beaten ? 'Success' : 'Failure',
      target: roll.against === undefined ? undefined : `DC ${roll.against}`,
    };
  }
  if (body.case === 'attack') {
    const { outcome, critical, roll } = body.value;
    if (outcome !== AttackOutcome.HIT && outcome !== AttackOutcome.MISS) return;
    const passed = outcome === AttackOutcome.HIT;
    return {
      passed,
      label: passed ? (critical ? 'Critical hit' : 'Hit') : 'Miss',
      target: roll?.against === undefined ? undefined : `AC ${roll.against}`,
    };
  }
}

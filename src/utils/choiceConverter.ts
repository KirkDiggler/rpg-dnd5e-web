import { create } from '@bufbuild/protobuf';
import type { ChoiceData } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/choices_pb';
import {
  ChoiceCategory,
  ChoiceDataSchema,
  ChoiceSource,
  EquipmentSelectionItemSchema,
  EquipmentSelectionSchema,
  ExpertiseSelectionSchema,
  FightingStyleSelectionSchema,
  LanguageSelectionSchema,
  SkillSelectionSchema,
  SpellSelectionSchema,
  SubclassSelectionSchema,
  ToolSelectionSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/choices_pb';
import {
  Skill,
  type Subclass,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/enums_pb';
import type {
  CantripChoice,
  EquipmentChoice,
  FeatureChoice,
  LanguageChoice,
  SkillChoice,
  SpellChoice,
  ToolChoice,
} from '../types/choices';

/**
 * Clean converters from structured choices to proto format.
 * No string manipulation, no guessing - just direct enum usage.
 */

export function convertSkillChoiceToProto(
  choice: SkillChoice,
  source: ChoiceSource
): ChoiceData {
  return create(ChoiceDataSchema, {
    choiceId: choice.choiceId,
    category: ChoiceCategory.SKILLS,
    source,
    selection: {
      case: 'skills',
      value: create(SkillSelectionSchema, {
        skills: choice.skills,
      }),
    },
  });
}

export function convertLanguageChoiceToProto(
  choice: LanguageChoice,
  source: ChoiceSource
): ChoiceData {
  return create(ChoiceDataSchema, {
    choiceId: choice.choiceId,
    category: ChoiceCategory.LANGUAGES,
    source,
    selection: {
      case: 'languages',
      value: create(LanguageSelectionSchema, {
        languages: choice.languages,
      }),
    },
  });
}

export function convertToolChoiceToProto(
  choice: ToolChoice,
  source: ChoiceSource
): ChoiceData {
  return create(ChoiceDataSchema, {
    choiceId: choice.choiceId,
    category: ChoiceCategory.TOOLS,
    source,
    selection: {
      case: 'tools',
      value: create(ToolSelectionSchema, {
        tools: choice.tools,
      }),
    },
  });
}

/**
 * A cantrip choice on the wire.
 *
 * WRITES `spell_refs` AND NEVER THE DEPRECATED `spells` ENUM FIELD. The two
 * are not read side by side (design rpg-project#405, R8): a ref string and an
 * enum value naming one spell are two names free to disagree, with every
 * reader left to learn which wins. Producers write the refs alone.
 */
export function convertCantripChoiceToProto(
  choice: CantripChoice,
  source: ChoiceSource
): ChoiceData {
  return convertSpellRefsChoiceToProto(choice, source, ChoiceCategory.CANTRIPS);
}

export function convertSpellChoiceToProto(
  choice: SpellChoice,
  source: ChoiceSource
): ChoiceData {
  return convertSpellRefsChoiceToProto(choice, source, ChoiceCategory.SPELLS);
}

function convertSpellRefsChoiceToProto(
  choice: CantripChoice | SpellChoice,
  source: ChoiceSource,
  category: ChoiceCategory
): ChoiceData {
  return create(ChoiceDataSchema, {
    choiceId: choice.choiceId,
    category,
    source,
    selection: {
      case: 'spells',
      value: create(SpellSelectionSchema, {
        spellRefs: choice.spellRefs,
      }),
    },
  });
}

export function convertEquipmentChoiceToProto(
  choice: EquipmentChoice,
  source: ChoiceSource
): ChoiceData {
  // Convert category selections to EquipmentSelectionItem[]
  const items: ReturnType<
    typeof create<typeof EquipmentSelectionItemSchema>
  >[] = [];

  choice.categorySelections.forEach((catSel) => {
    catSel.equipmentIds.forEach((equipId) => {
      // For now, use otherEquipmentId since we're storing string IDs from the API
      // The backend will need to handle converting these IDs to proper equipment references
      items.push(
        create(EquipmentSelectionItemSchema, {
          equipment: {
            case: 'otherEquipmentId' as const,
            value: equipId,
          },
          quantity: 1,
        })
      );
    });
  });

  return create(ChoiceDataSchema, {
    choiceId: choice.choiceId,
    optionId: choice.bundleId || undefined, // The selected bundle
    category: ChoiceCategory.EQUIPMENT,
    source,
    selection: {
      case: 'equipment',
      value: create(EquipmentSelectionSchema, {
        items,
      }),
    },
  });
}

// Feature choices for fighting styles
export function convertFeatureChoiceToProto(
  choice: FeatureChoice,
  source: ChoiceSource
): ChoiceData {
  return create(ChoiceDataSchema, {
    choiceId: choice.choiceId,
    category: ChoiceCategory.FIGHTING_STYLE,
    source,
    selection: {
      case: 'fightingStyle',
      value: create(FightingStyleSelectionSchema, {
        style: choice.selection,
      }),
    },
  });
}

// Subclass choice, taken at the class's subclass level
export function convertSubclassChoiceToProto(
  choiceId: string,
  subclass: Subclass,
  source: ChoiceSource
): ChoiceData {
  return create(ChoiceDataSchema, {
    choiceId,
    category: ChoiceCategory.SUBCLASS,
    source,
    selection: {
      case: 'subclass',
      value: create(SubclassSelectionSchema, {
        subclass,
      }),
    },
  });
}

export function convertExpertiseChoiceToProto(
  choiceId: string,
  selectedSkills: Skill[],
  source: ChoiceSource
): ChoiceData {
  return create(ChoiceDataSchema, {
    choiceId,
    category: ChoiceCategory.EXPERTISE,
    source,
    selection: {
      case: 'expertise',
      value: create(ExpertiseSelectionSchema, {
        skills: selectedSkills.filter((s) => s !== Skill.UNSPECIFIED),
      }),
    },
  });
}

export function convertTraitChoiceToProto(
  choiceId: string,
  selectedTraits: string[],
  source: ChoiceSource
): ChoiceData {
  // TODO: TraitSelection type doesn't exist in v0.1.49 yet
  // For now, create a minimal ChoiceData without selection
  // This will need to be updated when TraitSelection is added to protos
  return create(ChoiceDataSchema, {
    choiceId,
    category: ChoiceCategory.TRAITS,
    source,
    optionId: selectedTraits[0] || '', // Use first trait as optionId temporarily
    // selection field omitted until TraitSelection type is available
  });
}

// Convert from proto back to structured format (for loading drafts)
export function convertProtoToSkillChoice(
  data: ChoiceData
): SkillChoice | null {
  if (data.selection?.case !== 'skills') return null;

  return {
    choiceId: data.choiceId,
    skills: data.selection.value.skills || [],
  };
}

export function convertProtoToLanguageChoice(
  data: ChoiceData
): LanguageChoice | null {
  if (data.selection?.case !== 'languages') return null;

  return {
    choiceId: data.choiceId,
    languages: data.selection.value.languages || [],
  };
}

export function convertProtoToCantripChoice(
  data: ChoiceData
): CantripChoice | null {
  return convertProtoToSpellRefsChoice(data);
}

export function convertProtoToSpellChoice(
  data: ChoiceData
): SpellChoice | null {
  return convertProtoToSpellRefsChoice(data);
}

function convertProtoToSpellRefsChoice(data: ChoiceData): SpellChoice | null {
  if (data.selection?.case !== 'spells') return null;

  return {
    choiceId: data.choiceId,
    spellRefs: data.selection.value.spellRefs || [],
  };
}

export function convertProtoToEquipmentChoice(
  data: ChoiceData
): EquipmentChoice | null {
  if (data.selection?.case !== 'equipment') return null;

  return {
    choiceId: data.choiceId,
    bundleId: data.optionId || '', // optionId holds the selected bundle
    categorySelections: [], // Equipment items would need to be parsed from selection.value.items if needed
  };
}

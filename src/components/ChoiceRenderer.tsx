import type { Choice } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/choices_pb';
import { ChoiceCategory } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/choices_pb';
import { useSpellCatalog } from '../api/useSpellCatalog';
import { getSubclassInfo } from '../utils/displayNames';
import {
  getFightingStyleInfo,
  getLanguageInfo,
  getSkillAbility,
  getSkillInfo,
  getToolInfo,
} from '../utils/enumRegistry';
import { spellRefLabel } from '../utils/spellRefs';
import { EnumChoice } from './choices/EnumChoice';
import { EquipmentBundleChoice } from './choices/EquipmentBundleChoice';
import { SimpleChoice } from './choices/SimpleChoice';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SelectionValue = any; // Generic type that can be Language[] | Skill[] | string[] based on choice type

interface ChoiceRendererProps {
  choice: Choice;
  onSelectionChange: (choiceId: string, selections: SelectionValue) => void; // Generic handler, will be Language[] | Skill[] | string[] based on choice type
  currentSelections: SelectionValue; // Will be Language[] | Skill[] | string[] etc based on choice type
  /** Persisted equipment data could not be fully assigned to declared slots. */
  hasInvalidPersistedEquipmentSelection?: boolean;
  /** Canonical spell refs already selected in another visible requirement. */
  selectedElsewhereRefs?: string[];
}

/**
 * Main choice renderer that routes to specific choice type components
 * based on the choice rendering guide.
 */
export function ChoiceRenderer({
  choice,
  onSelectionChange,
  currentSelections,
  hasInvalidPersistedEquipmentSelection = false,
  selectedElsewhereRefs = [],
}: ChoiceRendererProps) {
  const spellCatalog = useSpellCatalog(choice.options?.case === 'spellOptions');
  // Check if it's an equipment choice with bundles (the special case we handle properly)
  if (
    choice.choiceType === ChoiceCategory.EQUIPMENT &&
    choice.options?.case === 'equipmentOptions'
  ) {
    // Extract initial bundle ID from currentSelections (first element is the bundleId)
    // Format: [bundleId, 'cat0:itemId:name', 'cat0:itemId2:name2', ...]
    const initialBundleId =
      Array.isArray(currentSelections) && currentSelections.length > 0
        ? currentSelections[0]
        : null;
    // Rehydrate each item into its persisted category. The legacy fallback
    // keeps unprefixed selections in category 0, but indexed selections must
    // never be collapsed there.
    const initialCategoryItemIds = (() => {
      if (!Array.isArray(currentSelections) || currentSelections.length <= 1) {
        return undefined;
      }
      const byCategory = new Map<number, string[]>();
      currentSelections.slice(1).forEach((selection: string) => {
        const match = /^cat(\d+):([^:]+)(?::.*)?$/.exec(selection);
        const categoryIndex = match ? Number(match[1]) : 0;
        const selectionId = match ? match[2] : selection;
        const itemIds = byCategory.get(categoryIndex) ?? [];
        itemIds.push(selectionId);
        byCategory.set(categoryIndex, itemIds);
      });
      return byCategory;
    })();
    return (
      <EquipmentBundleChoice
        choice={choice}
        initialBundleId={initialBundleId}
        initialCategoryItemIds={initialCategoryItemIds}
        hasInvalidPersistedSelection={hasInvalidPersistedEquipmentSelection}
        onSelectionChange={(bundleId, categorySelections) => {
          // Convert EquipmentBundleChoice format back to standard format
          // Store equipment selections with both id and name: "cat0:id:name"
          const selections: string[] = [];
          if (bundleId) selections.push(bundleId);
          [...categorySelections.entries()]
            .sort(([left], [right]) => left - right)
            .forEach(([index, equipment]) => {
              equipment.forEach((item) =>
                // Store the authoritative selection ID and server-provided name.
                selections.push(
                  `cat${index}:${item.selectionId}:${item.equipmentDetail?.name ?? item.selectionId}`
                )
              );
            });
          onSelectionChange(choice.id, selections);
        }}
      />
    );
  }

  // Languages - use EnumChoice
  if (
    choice.choiceType === ChoiceCategory.LANGUAGES &&
    choice.options?.case === 'languageOptions'
  ) {
    return (
      <EnumChoice
        choice={choice}
        available={choice.options.value.available}
        currentSelections={currentSelections}
        getDisplayInfo={getLanguageInfo}
        onSelectionChange={onSelectionChange}
      />
    );
  }

  // Skills - use EnumChoice with grouping
  if (
    choice.choiceType === ChoiceCategory.SKILLS &&
    choice.options?.case === 'skillOptions'
  ) {
    return (
      <EnumChoice
        choice={choice}
        available={choice.options.value.available}
        currentSelections={currentSelections}
        getDisplayInfo={getSkillInfo}
        getGroup={getSkillAbility}
        groupOrder={[
          'Strength',
          'Dexterity',
          'Constitution',
          'Intelligence',
          'Wisdom',
          'Charisma',
        ]}
        onSelectionChange={onSelectionChange}
      />
    );
  }

  // Tools - use EnumChoice
  if (
    choice.choiceType === ChoiceCategory.TOOLS &&
    choice.options?.case === 'toolOptions'
  ) {
    return (
      <EnumChoice
        choice={choice}
        available={choice.options.value.available}
        currentSelections={currentSelections}
        getDisplayInfo={getToolInfo}
        onSelectionChange={onSelectionChange}
      />
    );
  }

  // Expertise - use EnumChoice, grouped like Skills
  // (only skill-based expertise is advertised today; see ExpertiseOptions)
  if (
    choice.choiceType === ChoiceCategory.EXPERTISE &&
    choice.options?.case === 'expertiseOptions'
  ) {
    return (
      <EnumChoice
        choice={choice}
        available={choice.options.value.availableSkills}
        currentSelections={currentSelections}
        getDisplayInfo={getSkillInfo}
        getGroup={getSkillAbility}
        groupOrder={[
          'Strength',
          'Dexterity',
          'Constitution',
          'Intelligence',
          'Wisdom',
          'Charisma',
        ]}
        onSelectionChange={onSelectionChange}
      />
    );
  }

  // Spell choices - use EnumChoice, off the REF STRINGS and never the enum.
  //
  // `SpellOptions.available` is deprecated and no producer writes it (design
  // rpg-project#405, R8); `available_refs` is the live field. The count drives
  // the layout exactly as it does for skills, so a bard's choose-2 gets the
  // same checkbox grid a rogue's choose-4 does — no second control, and no
  // modal of its own.
  //
  // The label is derived from the ref because nothing else is offered: this
  // options message carries no names. Every place the server DOES author a
  // spell's name — the cast row, the save beat — uses that name verbatim.
  if (
    (choice.choiceType === ChoiceCategory.CANTRIPS ||
      choice.choiceType === ChoiceCategory.SPELLS) &&
    choice.options?.case === 'spellOptions'
  ) {
    const visibleRefs = choice.options.value.availableRefs.filter(
      (ref) => !spellCatalog.get(ref)?.notYetImplemented
    );
    const visibleGrants = (choice.options.value.grants ?? []).filter(
      (grant) => !spellCatalog.get(grant.spellRef)?.notYetImplemented
    );
    const lockedRefs = visibleRefs.filter(
      (ref) =>
        selectedElsewhereRefs.includes(ref) && !currentSelections.includes(ref)
    );
    return (
      <div className="space-y-3">
        <EnumChoice
          choice={choice}
          available={visibleRefs.filter((ref) => !lockedRefs.includes(ref))}
          currentSelections={currentSelections}
          getDisplayInfo={(ref: string) => ({
            name: spellCatalog.get(ref)?.name || spellRefLabel(ref),
            description: spellCatalog.get(ref)?.description,
          })}
          onSelectionChange={onSelectionChange}
        />
        {lockedRefs.map((ref) => (
          <button
            key={ref}
            aria-label={[
              spellCatalog.get(ref)?.name || spellRefLabel(ref),
              spellCatalog.get(ref)?.description,
              'Already selected in another cantrip choice',
            ]
              .filter(Boolean)
              .join(' ')}
            type="button"
            disabled
            className="rounded-lg border p-3 text-left cursor-not-allowed"
          >
            <span className="block font-semibold">
              {spellCatalog.get(ref)?.name || spellRefLabel(ref)}
            </span>
            {spellCatalog.get(ref)?.description && (
              <span className="block text-sm">
                {spellCatalog.get(ref)?.description}
              </span>
            )}
            <span className="block text-sm">
              Already selected in another cantrip choice
            </span>
          </button>
        ))}
        {visibleGrants.length > 0 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {visibleGrants.map((grant) => (
              <button
                key={grant.spellRef}
                aria-label={[
                  spellCatalog.get(grant.spellRef)?.name ||
                    spellRefLabel(grant.spellRef),
                  spellCatalog.get(grant.spellRef)?.description,
                  `Granted by ${grant.sourceName}`,
                ]
                  .filter(Boolean)
                  .join(' ')}
                type="button"
                disabled
                className="rounded-lg border p-3 text-left cursor-not-allowed"
                style={{
                  borderColor: 'var(--border-primary)',
                  backgroundColor: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="block font-semibold">
                  {spellCatalog.get(grant.spellRef)?.name ||
                    spellRefLabel(grant.spellRef)}
                </span>
                {spellCatalog.get(grant.spellRef)?.description && (
                  <span className="block text-sm">
                    {spellCatalog.get(grant.spellRef)?.description}
                  </span>
                )}
                <span
                  className="block text-sm"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Granted by {grant.sourceName}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Fighting Styles - use EnumChoice
  if (
    choice.choiceType === ChoiceCategory.FIGHTING_STYLE &&
    choice.options?.case === 'fightingStyleOptions'
  ) {
    return (
      <EnumChoice
        choice={choice}
        available={choice.options.value.available}
        currentSelections={currentSelections}
        getDisplayInfo={getFightingStyleInfo}
        onSelectionChange={onSelectionChange}
      />
    );
  }

  // Subclass - the subclasses the server offers, through EnumChoice
  if (
    choice.choiceType === ChoiceCategory.SUBCLASS &&
    choice.options?.case === 'subclassOptions'
  ) {
    return (
      <EnumChoice
        choice={choice}
        available={choice.options.value.available}
        currentSelections={currentSelections}
        getDisplayInfo={getSubclassInfo}
        onSelectionChange={onSelectionChange}
      />
    );
  }

  // Everything else uses the simple fallback
  return (
    <SimpleChoice
      choice={choice}
      onSelectionChange={onSelectionChange}
      currentSelections={currentSelections}
    />
  );
}

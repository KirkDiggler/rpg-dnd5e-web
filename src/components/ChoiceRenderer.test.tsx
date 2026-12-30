import { create } from '@bufbuild/protobuf';
import { SpellInfoSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/character_pb';
import {
  ChoiceCategory,
  ChoiceSchema,
  ExpertiseOptionsSchema,
  SpellOptionsSchema,
  SubclassOptionsSchema,
  ToolOptionsSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/choices_pb';
import {
  Skill,
  Subclass,
  Tool,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/enums_pb';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getToolInfo } from '../utils/enumRegistry';
import { ChoiceRenderer } from './ChoiceRenderer';

vi.mock('../api/useSpellCatalog', () => ({
  useSpellCatalog: () =>
    new Map([
      [
        'dnd5e:spells:guidance',
        create(SpellInfoSchema, {
          spellRef: 'dnd5e:spells:guidance',
          name: 'Guidance',
          description: 'Add a d4 to one ability check.',
        }),
      ],
      [
        'dnd5e:spells:bless',
        create(SpellInfoSchema, {
          spellRef: 'dnd5e:spells:bless',
          name: 'Bless',
          description: 'Add a d4 to attacks and saves.',
        }),
      ],
      [
        'dnd5e:spells:cure-wounds',
        create(SpellInfoSchema, {
          spellRef: 'dnd5e:spells:cure-wounds',
          name: 'Cure Wounds',
          description: 'Restore hit points by touch.',
        }),
      ],
      [
        'dnd5e:spells:melfs-acid-arrow',
        create(SpellInfoSchema, {
          spellRef: 'dnd5e:spells:melfs-acid-arrow',
          name: "Melf's Acid Arrow",
          description: 'Strike with an arrow of acid.',
        }),
      ],
      [
        'dnd5e:spells:vicious-mockery',
        create(SpellInfoSchema, {
          spellRef: 'dnd5e:spells:vicious-mockery',
          name: 'Vicious Mockery',
          description: 'Psychic damage and disadvantage on the next attack.',
        }),
      ],
      [
        'dnd5e:spells:true-strike',
        create(SpellInfoSchema, {
          spellRef: 'dnd5e:spells:true-strike',
          name: 'True Strike',
          description:
            'Advantage on your next attack against the chosen creature.',
        }),
      ],
      [
        'dnd5e:spells:light',
        create(SpellInfoSchema, {
          spellRef: 'dnd5e:spells:light',
          name: 'Light',
          notYetImplemented: true,
        }),
      ],
      [
        'dnd5e:spells:disguise-self',
        create(SpellInfoSchema, {
          spellRef: 'dnd5e:spells:disguise-self',
          name: 'Disguise Self',
          notYetImplemented: true,
        }),
      ],
    ]),
}));

describe('ChoiceRenderer - catalogue information', () => {
  it('renders descriptions in the counted spell grid used by real class choices', () => {
    const onSelectionChange = vi.fn();
    const choice = create(ChoiceSchema, {
      id: 'bard-cantrips',
      choiceType: ChoiceCategory.CANTRIPS,
      chooseCount: 2,
      options: {
        case: 'spellOptions',
        value: create(SpellOptionsSchema, {
          availableRefs: [
            'dnd5e:spells:vicious-mockery',
            'dnd5e:spells:true-strike',
          ],
        }),
      },
    });
    render(
      <ChoiceRenderer
        choice={choice}
        currentSelections={[]}
        onSelectionChange={onSelectionChange}
      />
    );
    expect(
      screen.getByText('Psychic damage and disadvantage on the next attack.')
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Advantage on your next attack against the chosen creature.'
      )
    ).toBeTruthy();
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('keeps selected and unselected spell descriptions readable without changing the choice', () => {
    const onSelectionChange = vi.fn();
    const chosen = 'dnd5e:spells:vicious-mockery';
    const alternative = 'dnd5e:spells:true-strike';
    const choice = create(ChoiceSchema, {
      id: 'catalogue-cantrip',
      choiceType: ChoiceCategory.CANTRIPS,
      chooseCount: 1,
      options: {
        case: 'spellOptions',
        value: create(SpellOptionsSchema, {
          availableRefs: [chosen, alternative],
        }),
      },
    });
    render(
      <ChoiceRenderer
        choice={choice}
        currentSelections={[chosen]}
        onSelectionChange={onSelectionChange}
      />
    );
    expect(
      screen.getByText('Psychic damage and disadvantage on the next attack.')
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Advantage on your next attack against the chosen creature.'
      )
    ).toBeTruthy();
    expect(onSelectionChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('True Strike'));
    expect(onSelectionChange).toHaveBeenCalledWith('catalogue-cantrip', [
      alternative,
    ]);
  });
});

describe('ChoiceRenderer - SUBCLASS', () => {
  // The options are the server's: the control draws exactly the subclasses
  // the choice carries and keeps no list of its own.
  const subclassChoice = create(ChoiceSchema, {
    id: 'fighter-subclass-3',
    description: 'Choose a Martial Archetype',
    chooseCount: 1,
    choiceType: ChoiceCategory.SUBCLASS,
    options: {
      case: 'subclassOptions',
      value: create(SubclassOptionsSchema, {
        available: [Subclass.CHAMPION],
      }),
    },
  });

  it('renders the subclasses the choice offers instead of falling back to SimpleChoice', () => {
    render(
      <ChoiceRenderer
        choice={subclassChoice}
        currentSelections={[]}
        onSelectionChange={vi.fn()}
      />
    );

    expect(screen.getByText('Champion')).toBeTruthy();
  });

  it('reports the pick as a Subclass enum value', () => {
    const onSelectionChange = vi.fn();
    render(
      <ChoiceRenderer
        choice={subclassChoice}
        currentSelections={[]}
        onSelectionChange={onSelectionChange}
      />
    );

    fireEvent.click(screen.getByText('Champion'));

    expect(onSelectionChange).toHaveBeenCalledWith('fighter-subclass-3', [
      Subclass.CHAMPION,
    ]);
  });
});

describe('ChoiceRenderer - SUBCLASS from the server list', () => {
  // The control draws what the choice offers and nothing else: a subclass the
  // client has no row for still renders, by the readable form of its enum
  // name, and is what the pick reports. Champion, which the client does know,
  // is absent because the server did not offer it.
  const offered = create(ChoiceSchema, {
    id: 'fighter-subclass-3',
    description: 'Choose a Martial Archetype',
    chooseCount: 1,
    choiceType: ChoiceCategory.SUBCLASS,
    options: {
      case: 'subclassOptions',
      value: create(SubclassOptionsSchema, {
        available: [Subclass.BATTLE_MASTER],
      }),
    },
  });

  it('renders the offered subclass by its readable enum name, and only it', () => {
    const onSelectionChange = vi.fn();
    render(
      <ChoiceRenderer
        choice={offered}
        currentSelections={[]}
        onSelectionChange={onSelectionChange}
      />
    );

    expect(screen.queryByText('Champion')).toBeNull();
    fireEvent.click(screen.getByText('Battle Master'));

    expect(onSelectionChange).toHaveBeenCalledWith('fighter-subclass-3', [
      Subclass.BATTLE_MASTER,
    ]);
  });
});

describe('ChoiceRenderer - EXPERTISE', () => {
  const expertiseChoice = create(ChoiceSchema, {
    id: 'rogue-expertise-1',
    description: 'Choose 2 skills or thieves’ tools for expertise',
    chooseCount: 2,
    choiceType: ChoiceCategory.EXPERTISE,
    options: {
      case: 'expertiseOptions',
      value: create(ExpertiseOptionsSchema, {
        availableSkills: [
          Skill.STEALTH,
          Skill.PERCEPTION,
          Skill.SLEIGHT_OF_HAND,
        ],
      }),
    },
  });

  it('renders expertise skill options instead of falling back to SimpleChoice', () => {
    render(
      <ChoiceRenderer
        choice={expertiseChoice}
        currentSelections={[]}
        onSelectionChange={vi.fn()}
      />
    );

    expect(screen.getByText('Stealth')).toBeTruthy();
    expect(screen.getByText('Perception')).toBeTruthy();
    expect(screen.getByText('Sleight of Hand')).toBeTruthy();
  });

  it('reports selected skills as Skill enum values via onSelectionChange', () => {
    const onSelectionChange = vi.fn();

    render(
      <ChoiceRenderer
        choice={expertiseChoice}
        currentSelections={[]}
        onSelectionChange={onSelectionChange}
      />
    );

    fireEvent.click(screen.getByText('Stealth'));

    expect(onSelectionChange).toHaveBeenCalledWith('rogue-expertise-1', [
      Skill.STEALTH,
    ]);
  });

  it('allows choosing up to chooseCount skills', () => {
    const onSelectionChange = vi.fn();

    render(
      <ChoiceRenderer
        choice={expertiseChoice}
        currentSelections={[Skill.STEALTH]}
        onSelectionChange={onSelectionChange}
      />
    );

    fireEvent.click(screen.getByText('Perception'));

    expect(onSelectionChange).toHaveBeenCalledWith('rogue-expertise-1', [
      Skill.STEALTH,
      Skill.PERCEPTION,
    ]);
  });

  it('lets a single-pick choice be changed after it is made', () => {
    // The GROUPED layout's own copy of the limit rule. Expertise is the only
    // grouped choice that can arrive with a count of one, and it locked the
    // same way the ungrouped ones did.
    const onSelectionChange = vi.fn();
    const single = create(ChoiceSchema, {
      ...expertiseChoice,
      chooseCount: 1,
    });

    render(
      <ChoiceRenderer
        choice={single}
        currentSelections={[Skill.STEALTH]}
        onSelectionChange={onSelectionChange}
      />
    );

    fireEvent.click(screen.getByText('Perception'));

    expect(onSelectionChange).toHaveBeenCalledWith('rogue-expertise-1', [
      Skill.PERCEPTION,
    ]);
  });
});

/**
 * A CHOOSE-N REQUIREMENT IS A MULTI-PICK, whatever it is a requirement FOR.
 *
 * The bard's "choose 3 musical instruments" is the case that provoked this
 * (rpg-project#397): a tool requirement whose count is three and whose ten
 * options are the instruments. Nothing about it is bard-shaped — the control
 * follows from the requirement's count and its option kind, so any choose-N
 * tool or language requirement gets the same view, and a choose-1 one keeps
 * the single-pick control it should have.
 */
describe('ChoiceRenderer - TOOLS by count', () => {
  const INSTRUMENTS = [
    Tool.BAGPIPES,
    Tool.DRUM,
    Tool.DULCIMER,
    Tool.FLUTE,
    Tool.LUTE,
    Tool.LYRE,
    Tool.HORN,
    Tool.PAN_FLUTE,
    Tool.SHAWM,
    Tool.VIOL,
  ];

  /** The shape the live server sends, read off rpg-api's ListClasses. */
  function instrumentChoice(chooseCount: number) {
    return create(ChoiceSchema, {
      id: 'bard-instruments',
      description: `Choose ${chooseCount} musical instruments`,
      chooseCount,
      choiceType: ChoiceCategory.TOOLS,
      options: {
        case: 'toolOptions',
        value: create(ToolOptionsSchema, { available: INSTRUMENTS }),
      },
    });
  }

  it('renders all ten instruments as a counted multi-pick, never a dropdown', () => {
    const { container } = render(
      <ChoiceRenderer
        choice={instrumentChoice(3)}
        currentSelections={[]}
        onSelectionChange={vi.fn()}
      />
    );

    INSTRUMENTS.forEach((tool) => {
      expect(screen.getByText(toolName(tool))).toBeTruthy();
    });
    expect(screen.getByText('(0/3 selected)')).toBeTruthy();
    // A SINGLE-SELECT CONTROL WOULD PASS EVERY OTHER ASSERTION HERE while
    // making three picks impossible, so the control itself is asserted: the
    // same checkbox grid the skills are drawn in, one square mark per option.
    expect(container.querySelectorAll('select')).toHaveLength(0);
    expect(container.querySelectorAll('input[type="radio"]')).toHaveLength(0);
    expect(container.querySelectorAll('.grid')).toHaveLength(1);
    const marks = container.querySelectorAll('span[aria-hidden="true"]');
    expect(marks).toHaveLength(INSTRUMENTS.length);
    expect(
      [...marks].every((m) => m.getAttribute('style')?.includes('4px'))
    ).toBe(true);
  });

  it('heads the card with nothing, because instruments have no group', () => {
    // Skills are drawn under ability headers; instruments have no such axis.
    // A card headed "Other" would invent a category the rulebook never named.
    const { container } = render(
      <ChoiceRenderer
        choice={instrumentChoice(3)}
        currentSelections={[]}
        onSelectionChange={vi.fn()}
      />
    );

    const card = container.querySelector('.border.rounded-lg');
    expect(card).toBeTruthy();
    expect(card!.querySelector('.font-medium.mb-3')).toBeNull();
  });

  it('marks every option as pickable, the way the skills above it do', () => {
    // THE AFFORDANCE IS THE CONTROL. Ten instruments under a skills list that
    // draws checkboxes, drawn as ten plain bars with none, read as a list you
    // pick one from — which is how a working multi-pick got reported as a
    // single-select. The mark is what says otherwise.
    const { container } = render(
      <ChoiceRenderer
        choice={instrumentChoice(3)}
        currentSelections={[Tool.LUTE]}
        onSelectionChange={vi.fn()}
      />
    );

    const marks = container.querySelectorAll('span[aria-hidden="true"]');
    expect(marks).toHaveLength(INSTRUMENTS.length);
    // Square for a pick that adds; the filled inner dot marks the one held.
    expect(
      [...marks].every((m) => m.getAttribute('style')?.includes('4px'))
    ).toBe(true);
    expect([...marks].filter((m) => m.children.length === 1)).toHaveLength(1);
  });

  it('adds each pick to the ones already made, up to the count', () => {
    const onSelectionChange = vi.fn();

    render(
      <ChoiceRenderer
        choice={instrumentChoice(3)}
        currentSelections={[Tool.LUTE, Tool.FLUTE]}
        onSelectionChange={onSelectionChange}
      />
    );

    expect(screen.getByText('(2/3 selected)')).toBeTruthy();
    fireEvent.click(screen.getByText('Drum'));

    // ALL THREE GO UP TOGETHER. The caller submits this array whole in the one
    // UpdateClass call; a control that replaced instead of added would send
    // one ref and lose two.
    expect(onSelectionChange).toHaveBeenCalledWith('bard-instruments', [
      Tool.LUTE,
      Tool.FLUTE,
      Tool.DRUM,
    ]);
  });

  it('refuses a fourth once three are held', () => {
    const onSelectionChange = vi.fn();

    render(
      <ChoiceRenderer
        choice={instrumentChoice(3)}
        currentSelections={[Tool.LUTE, Tool.FLUTE, Tool.DRUM]}
        onSelectionChange={onSelectionChange}
      />
    );

    expect(screen.getByText('(3/3 selected)')).toBeTruthy();
    fireEvent.click(screen.getByText('Viol'));

    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it('keeps the single-pick control when the count is one', () => {
    const onSelectionChange = vi.fn();
    const { container } = render(
      <ChoiceRenderer
        choice={instrumentChoice(1)}
        currentSelections={[Tool.LUTE]}
        onSelectionChange={onSelectionChange}
      />
    );

    expect(container.querySelectorAll('input[type="radio"]')).toHaveLength(
      INSTRUMENTS.length
    );
    expect(container.querySelectorAll('input[type="checkbox"]')).toHaveLength(
      0
    );
    // The rows control, not the checkbox grid.
    expect(container.querySelectorAll('.grid')).toHaveLength(0);
    expect(screen.queryByText(/selected\)/)).toBeNull();

    // One replaces the other rather than joining it.
    fireEvent.click(screen.getByText('Viol'));
    expect(onSelectionChange).toHaveBeenCalledWith('bard-instruments', [
      Tool.VIOL,
    ]);
  });
});

/** The registry's own name, so the test never asserts a spelling of its own. */
function toolName(tool: Tool): string {
  return getToolInfo(tool).name;
}

describe('automatic spell grants', () => {
  it.each([
    [
      ChoiceCategory.SPELLS,
      'bless',
      'Bless',
      'Life Domain',
      4,
      'Add a d4 to attacks and saves.',
    ],
    [
      ChoiceCategory.SPELLS,
      'cure-wounds',
      'Cure Wounds',
      'Life Domain',
      4,
      'Restore hit points by touch.',
    ],
    [
      ChoiceCategory.SPELLS,
      'melfs-acid-arrow',
      "Melf's Acid Arrow",
      'Test grant',
      4,
      'Strike with an arrow of acid.',
    ],
  ] as const)(
    'locks %s grant %s without consuming choices',
    (category, id, name, source, count, description) => {
      const onSelectionChange = vi.fn();
      const choice = create(ChoiceSchema, {
        id: 'spell-choice',
        description: 'Choose spells',
        chooseCount: count,
        choiceType: category,
        options: {
          case: 'spellOptions',
          value: create(SpellOptionsSchema, {
            availableRefs: ['dnd5e:spells:guidance'],
            grants: [{ spellRef: `dnd5e:spells:${id}`, sourceName: source }],
          }),
        },
      });
      const { rerender } = render(
        <ChoiceRenderer
          choice={choice}
          currentSelections={[]}
          onSelectionChange={onSelectionChange}
        />
      );
      const granted = screen.getByRole('button', {
        name: `${name} ${description} Granted by ${source}`,
      });
      expect(within(granted).getByText(description)).toBeTruthy();
      expect((granted as HTMLButtonElement).disabled).toBe(true);
      fireEvent.click(granted);
      expect(onSelectionChange).not.toHaveBeenCalled();
      expect(screen.getByText(`(0/${count} selected)`)).toBeTruthy();
      fireEvent.click(screen.getByText('Guidance'));
      expect(onSelectionChange).toHaveBeenCalledWith('spell-choice', [
        'dnd5e:spells:guidance',
      ]);
      const ungranted = create(ChoiceSchema, {
        ...choice,
        options: {
          case: 'spellOptions',
          value: create(SpellOptionsSchema, {
            availableRefs: [`dnd5e:spells:${id}`],
          }),
        },
      });
      rerender(
        <ChoiceRenderer
          choice={ungranted}
          currentSelections={[]}
          onSelectionChange={onSelectionChange}
        />
      );
      expect(screen.queryByText(`Granted by ${source}`)).toBeNull();
      expect(
        (
          screen.getByRole('button', {
            name: (accessibleName) =>
              accessibleName.includes(name) &&
              accessibleName.includes(description),
          }) as HTMLButtonElement
        ).disabled
      ).toBe(false);
    }
  );
});

it('hides NYI spells from choices and domain grants', () => {
  const onSelectionChange = vi.fn();
  const choice = create(ChoiceSchema, {
    id: 'spell-choice',
    chooseCount: 3,
    choiceType: ChoiceCategory.SPELLS,
    options: {
      case: 'spellOptions',
      value: create(SpellOptionsSchema, {
        availableRefs: ['dnd5e:spells:light'],
        grants: [
          {
            spellRef: 'dnd5e:spells:disguise-self',
            sourceName: 'Trickery Domain',
          },
        ],
      }),
    },
  });
  render(
    <ChoiceRenderer
      choice={choice}
      currentSelections={[]}
      onSelectionChange={onSelectionChange}
    />
  );
  expect(screen.queryByText(/Light/)).toBeNull();
  expect(screen.queryByText(/Disguise Self/)).toBeNull();
  expect(screen.queryByText(/Not yet implemented/)).toBeNull();
  expect(onSelectionChange).not.toHaveBeenCalled();
});

it('keeps shared cantrips visible but locked until the other choice releases them', () => {
  const choice = create(ChoiceSchema, {
    id: 'bonus-cantrip',
    description: 'Choose a bonus cantrip',
    chooseCount: 1,
    choiceType: ChoiceCategory.CANTRIPS,
    options: {
      case: 'spellOptions',
      value: create(SpellOptionsSchema, {
        availableRefs: ['dnd5e:spells:guidance'],
      }),
    },
  });
  const onSelectionChange = vi.fn();
  const { rerender } = render(
    <ChoiceRenderer
      choice={choice}
      currentSelections={[]}
      selectedElsewhereRefs={['dnd5e:spells:guidance']}
      onSelectionChange={onSelectionChange}
    />
  );
  const locked = screen.getByRole('button', {
    name: 'Guidance Add a d4 to one ability check. Already selected in another cantrip choice',
  });
  expect(
    within(locked).getByText('Add a d4 to one ability check.')
  ).toBeTruthy();
  expect((locked as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(locked);
  expect(onSelectionChange).not.toHaveBeenCalled();
  rerender(
    <ChoiceRenderer
      choice={choice}
      currentSelections={[]}
      onSelectionChange={onSelectionChange}
    />
  );
  fireEvent.click(screen.getByText('Guidance'));
  expect(onSelectionChange).toHaveBeenCalledWith('bonus-cantrip', [
    'dnd5e:spells:guidance',
  ]);
});

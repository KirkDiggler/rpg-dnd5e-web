import { create, type MessageInitShape } from '@bufbuild/protobuf';
import {
  ActSchema,
  AttackOutcome,
  CastOutcome,
  ClockMark,
  DamageType,
  DimmedSchema,
  EndingResult,
  Family,
  InfluenceKind,
  Loudness,
  PartyKind,
  PerceivedSchema,
  RelocateEnd,
  RollSchema,
  Sense,
  ShowKind,
  StateKind,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { describe, expect, it } from 'vitest';
import {
  describeAct,
  dimmedWords,
  formatRollBreakdown,
  formatRollFormula,
  formatRollNamed,
  formatRollShort,
  influenceWords,
  initiativeLines,
} from './describeAct';

const context = {
  viewerMember: 'alice',
  memberNames: { alice: 'Alice', 'gate-1': 'Gate Guard' },
};
const alice = { kind: PartyKind.MEMBER, id: 'alice' };
const gate = { kind: PartyKind.MEMBER, id: 'gate-1' };
const d20 = {
  expression: '1d20+5',
  dice: [15],
  modifiers: [
    { source: 'Strength', value: 3 },
    { source: 'Proficiency', value: 2 },
  ],
  total: 20,
  against: 13,
  beaten: true,
};

type Body = MessageInitShape<typeof ActSchema>['body'];
function act(family: Family, body: Body, verb = '') {
  return create(ActSchema, {
    id: 'id-1',
    act: verb ? `${verb}:id-1` : '',
    verb,
    family,
    body,
  });
}

const standaloneSave = (
  beaten: boolean | undefined,
  total = 2,
  source = { name: 'Frightened' }
) =>
  act(Family.ACT, {
    case: 'save',
    value: {
      saver: alice,
      ability: 'wis',
      source,
      roll: { total, against: 13, beaten },
    },
  });

/**
 * One case per member of Act's body oneof. The guard below reads the oneof
 * from the schema, so a body added to the contract fails this table until it
 * has a case — and `describeAct`'s exhaustive switch fails to compile.
 */
const EVERY_BODY: Record<string, [ReturnType<typeof act>, string | null]> = {
  walk: [
    act(Family.ACT, {
      case: 'walk',
      value: {
        mover: alice,
        path: [{ cell: { x: 1, y: 0 } }, { cell: { x: 2, y: 0 } }],
      },
    }),
    'Alice moves',
  ],
  attack: [
    act(Family.ACT, {
      case: 'attack',
      value: {
        by: alice,
        to: gate,
        outcome: AttackOutcome.HIT,
        damage: 4,
        roll: d20,
        attack: { name: 'Longsword', damageType: DamageType.SLASHING },
      },
    }),
    'Alice strikes Gate Guard',
  ],
  cast: [
    act(Family.ACT, {
      case: 'cast',
      value: {
        by: alice,
        spell: { name: 'Bless' },
        targets: [gate],
        results: [{ target: gate, outcome: CastOutcome.FAILED }],
      },
    }),
    'Alice casts Bless at Gate Guard',
  ],
  activate: [
    act(Family.ACT, {
      case: 'activate',
      value: { by: alice, ability: { name: 'Second Wind' } },
    }),
    'Alice uses Second Wind',
  ],
  // Retired (rpg-project#934): a `speak` body is no longer sent and
  // describes to nothing; every spoken thing is a `speech`.
  speak: [
    act(Family.ACT, {
      case: 'speak',
      value: {},
    }),
    null,
  ],
  // RETIRED (rpg-project#989): no longer sent; the proto arm remains and
  // describes to nothing.
  arrest: [
    act(Family.STATE, {
      case: 'arrest',
      value: {},
    }),
    null,
  ],
  deathSave: [
    act(Family.ACT, {
      case: 'deathSave',
      value: { by: alice, outcome: 'success', successes: 2, failures: 1 },
    }),
    'Alice rolls a death save',
  ],
  save: [standaloneSave(false), 'Alice makes a wis save'],
  loot: [
    act(Family.ACT, { case: 'loot', value: { by: alice, from: gate } }),
    'Alice loots Gate Guard',
  ],
  hold: [
    act(Family.ACT, {
      case: 'hold',
      value: { by: alice, prop: { kind: PartyKind.PROP, id: 'iron-crown' } },
    }),
    'Alice holds the iron crown',
  ],
  drop: [
    act(Family.ACT, {
      case: 'drop',
      value: { by: alice, prop: { kind: PartyKind.PROP, id: 'iron-crown' } },
    }),
    'Alice drops the iron crown',
  ],
  door: [
    act(Family.ACT, {
      case: 'door',
      value: { by: alice, door: 'gate-door', state: 'open' },
    }),
    'Alice: the gate door is open',
  ],
  equip: [
    act(Family.ACT, {
      case: 'equip',
      value: { by: alice, item: 'longsword', change: 'draw' },
    }),
    'Alice draws longsword',
  ],
  stay: [
    act(Family.ACT, { case: 'stay', value: { member: gate, why: 'no_path' } }),
    'Gate Guard stays put',
  ],
  sneak: [
    act(Family.ACT, {
      case: 'sneak',
      value: { by: alice, watcher: gate, roll: d20 },
    }),
    'Alice sneaks past Gate Guard',
  ],
  rest: [
    act(Family.ACT, {
      case: 'rest',
      value: {
        by: alice,
        kind: 'short',
        hitPointsRestored: 5,
        hitPoints: 12,
        hitDiceSpent: 1,
      },
    }),
    'Alice takes a short rest',
  ],
  tableAnswer: [
    act(
      Family.TABLE_ANSWER,
      { case: 'tableAnswer', value: { who: gate, word: 'refuse' } },
      'speak'
    ),
    'Gate Guard: refuse',
  ],
  barred: [
    act(
      Family.ACT,
      {
        case: 'barred',
        value: { mover: alice, barrier: gate, cell: { x: 4, y: 2 } },
      },
      'move'
    ),
    'Gate Guard bars the way',
  ],
  relocate: [
    act(Family.ACT, {
      case: 'relocate',
      value: {
        mover: gate,
        from: { x: 1, y: 1 },
        cause: 'dnd5e:consequences:relocate',
        end: RelocateEnd.LEFT,
      },
    }),
    'Gate Guard slips away.',
  ],
  interact: [
    act(Family.ACT, {
      case: 'interact',
      value: {
        actor: gate,
        prop: { kind: PartyKind.PROP, id: 'grate' },
        words: 'lifts the grate and climbs in.',
      },
    }),
    'Gate Guard: lifts the grate and climbs in.',
  ],
  speech: [
    act(
      Family.ACT,
      {
        case: 'speech',
        value: {
          utterance: 'u1',
          speaker: alice,
          words: 'Evening.',
          loudness: Loudness.SPEAK,
          place: { x: 4, y: 2 },
        },
      },
      'speak'
    ),
    'You say: “Evening.”',
  ],
  state: [
    act(Family.STATE, {
      case: 'state',
      value: { party: gate, change: StateKind.DOWNED },
    }),
    'Gate Guard falls',
  ],
  perception: [
    act(Family.PERCEPTION, {
      case: 'perception',
      value: {
        observer: alice,
        sense: Sense.HEARING,
        heard: { kind: 'footsteps', hops: 2 },
      },
    }),
    'You hear footsteps',
  ],
  clock: [
    act(Family.CLOCK, {
      case: 'clock',
      value: {
        mark: ClockMark.TURN_ENDED,
        turn: { member: alice, next: gate },
      },
    }),
    "Gate Guard's turn",
  ],
  show: [
    act(Family.ACT, {
      case: 'show',
      value: {
        member: alice,
        show: ShowKind.WORDS,
        words: 'The guards march you to the cells.',
      },
    }),
    'The guards march you to the cells.',
  ],
  tableStep: [
    act(Family.ACT, {
      case: 'tableStep',
      value: {
        tableId: 't1',
        kind: TableStepKind.KEPT,
        seatMemberId: 'alice',
        faces: [3],
        total: 0,
      },
    }),
    'Alice keeps 3',
  ],
};

describe('table steps', () => {
  it('a table step reads as its step', () => {
    const a = EVERY_BODY.tableStep[0];
    expect(describeAct(a, context)).toMatchObject({
      eyebrow: 'Table',
      headline: 'Alice keeps 3',
      detail: 'Total so far 0',
    });
  });
});

describe('describeAct', () => {
  it('describe every family', () => {
    const oneof = ActSchema.oneofs.find((o) => o.name === 'body');
    expect(oneof).toBeDefined();
    const members = oneof!.fields.map((f) => f.localName).sort();
    expect(Object.keys(EVERY_BODY).sort()).toEqual(members);
    for (const [name, [a, headline]] of Object.entries(EVERY_BODY)) {
      expect(describeAct(a, context)?.headline ?? null, name).toBe(headline);
    }
  });

  it('reads like the E3 transcript: who, what, to whom, how decided, what changed', () => {
    const [swing] = EVERY_BODY.attack!;
    const line = describeAct(swing, context)!;
    expect(`${line.headline}: ${line.detail}`).toBe(
      'Alice strikes Gate Guard: Longsword: hit, 1d20+5 = 20 vs 13, 4 slashing damage'
    );
    expect(line.roll?.total).toBe(20);
  });

  it("a creature's machine moving reads as one line, named from the party", () => {
    const moved = (reason: string) =>
      act(Family.STATE, {
        case: 'state',
        value: {
          party: gate,
          change: StateKind.MACHINE,
          machine: { from: 'posted', to: 'alert', reason },
        },
      });
    expect(describeAct(moved('heard something'), context)).toMatchObject({
      eyebrow: 'State',
      headline: 'Gate Guard: posted → alert (heard something)',
      detail: '',
    });
    expect(describeAct(moved(''), context)?.headline).toBe(
      'Gate Guard: posted → alert'
    );
  });

  it('a wait reads as the member waiting', () => {
    const waited = act(Family.ACT, {
      case: 'stay',
      value: { member: alice, cause: 'encounter:intent:wait', why: '' },
    });
    expect(describeAct(waited, context)).toMatchObject({
      eyebrow: 'Wait',
      headline: 'Alice waits',
      detail: '',
    });
  });

  it("a creature's stay still reads as staying put", () => {
    const held = act(Family.ACT, {
      case: 'stay',
      value: {
        member: gate,
        cause: 'encounter:table:toward',
        why: 'cannot move: Held',
      },
    });
    expect(describeAct(held, context)).toMatchObject({
      eyebrow: 'Stay',
      headline: 'Gate Guard stays put',
      detail: 'cannot move: Held',
    });
  });

  it('a raise cutting beats reads as a quiet clock line', () => {
    const cut = act(Family.CLOCK, {
      case: 'clock',
      value: { mark: ClockMark.WAKE_CUT, wakeCut: { matched: 20, dropped: 3 } },
    });
    expect(describeAct(cut, context)).toMatchObject({
      headline: 'the raise cut 3 of 20 beats',
      tone: 'neutral',
    });
  });

  it('a reaction names what it was taken as', () => {
    const oa = act(Family.REACTION, {
      case: 'attack',
      value: {
        by: gate,
        to: alice,
        outcome: AttackOutcome.MISS,
        reaction: { name: 'Opportunity Attack' },
        attack: { name: 'Spear' },
        roll: d20,
      },
    });
    const line = describeAct(oa, context)!;
    expect(line.eyebrow).toBe('Reaction · Opportunity Attack');
    expect(line.headline).toBe('Alice evades Gate Guard');
  });

  it('bookkeeping describes to nothing: sight, cells, a tick, the scene opening', () => {
    for (const a of [
      act(Family.PERCEPTION, {
        case: 'perception',
        value: { observer: alice, sense: Sense.SIGHT, sighted: {} },
      }),
      act(Family.PERCEPTION, {
        case: 'perception',
        value: { observer: alice, sense: Sense.CELLS, cells: {} },
      }),
      act(Family.CLOCK, {
        case: 'clock',
        value: { mark: ClockMark.TICK, tick: 2n },
      }),
      act(Family.CLOCK, {
        case: 'clock',
        value: { mark: ClockMark.SCENE_OPENED },
      }),
    ]) {
      expect(describeAct(a, context)).toBeNull();
    }
  });

  it('a refused act still takes its line', () => {
    const refused = create(ActSchema, {
      id: 'id-9',
      verb: 'speak',
      family: Family.TABLE_ANSWER,
      refused: true,
      refusal: 'undecoded',
    });
    expect(describeAct(refused, context)?.detail).toBe('undecoded');
  });

  it('a death save tallies after its authored outcome, and never opens on a bare colon', () => {
    const save = (outcome: string) =>
      describeAct(
        act(Family.ACT, {
          case: 'deathSave',
          value: { by: alice, outcome, successes: 2, failures: 1 },
        }),
        context
      )?.detail;
    expect(save('success')).toBe('success: 2 successes, 1 failure');
    expect(save('')).toBe('2 successes, 1 failure');
  });
});

describe('a standalone save', () => {
  it.each([
    [false, 'failed the save, 2 vs 13', 'neutral'],
    [true, 'saved, 2 vs 13', 'success'],
  ] as const)(
    'reads the wire verdict %s alongside the roll',
    (beaten, detail, tone) => {
      expect(describeAct(standaloneSave(beaten), context)).toMatchObject({
        eyebrow: 'Save · Frightened',
        headline: 'Alice makes a wis save',
        detail,
        roll: { total: 2, against: 13, beaten },
        tone,
      });
    }
  );

  it('does not append a source with no name', () => {
    expect(
      describeAct(standaloneSave(false, 2, { name: '' }), context)?.eyebrow
    ).toBe('Save');
  });

  it.each([
    [false, 4, 'wis save 4 vs DC 13 — failed'],
    [true, 13, 'wis save 13 vs DC 13 — saved'],
  ] as const)(
    'shows the wire verdict %s in the formula',
    (beaten, total, formula) => {
      expect(formatRollFormula(standaloneSave(beaten, total), context)).toBe(
        formula
      );
    }
  );

  it('does not invent a verdict when only the roll and DC arrive', () => {
    const save = standaloneSave(undefined, 4);
    expect(describeAct(save, context)?.detail).toBe('4 vs 13');
    expect(formatRollFormula(save, context)).toBe('wis save 4 vs DC 13');
  });
});

describe('the verdict is the server’s, never derived from total and against', () => {
  // Every roll here totals above what it was against, yet the server says it
  // did not beat it. A describer that recomputed total >= against would say
  // beaten, unseen or passed.
  const lost = { dice: [12], total: 15, against: 14, beaten: false };

  it('a save', () => {
    const cast = describeAct(
      act(Family.ACT, {
        case: 'cast',
        value: {
          by: alice,
          spell: { ref: 'dnd5e:spells:sacred-flame', name: 'Sacred Flame' },
          results: [{ target: gate, outcome: CastOutcome.FAILED, save: lost }],
        },
      }),
      context
    );
    expect(formatRollBreakdown(cast?.roll, cast?.rollKind)).toBe(
      '[12] = 15 vs 14 · failed'
    );
  });

  it('a check', () => {
    const speak = describeAct(
      act(Family.ACT, {
        case: 'speech',
        value: {
          speaker: alice,
          spokenTo: gate,
          words: 'Stand aside.',
          loudness: Loudness.SPEAK,
          skill: 'persuasion',
          roll: lost,
        },
      }),
      context
    );
    expect(formatRollBreakdown(speak?.roll)).toBe(
      '[12] = 15 vs 14 · not beaten'
    );
  });

  it('a sneak', () => {
    const sneak = describeAct(
      act(Family.ACT, {
        case: 'sneak',
        value: { by: alice, watcher: gate, roll: lost },
      }),
      context
    );
    expect(sneak?.detail).toBe('spotted, 15 vs 14');
  });

  it('a search', () => {
    const search = describeAct(
      act(Family.PERCEPTION, {
        case: 'perception',
        value: {
          observer: alice,
          sense: Sense.DISCOVERY,
          discovery: { ability: 'perception', roll: lost },
        },
      }),
      context
    );
    expect(search?.detail).toBe('failed perception check, 15 vs 14');
    expect(search?.tone).toBe('neutral');
  });

  it('a search a status dimmed, and a sneak it dimmed', () => {
    const dimmed = {
      source: 'dnd5e:statuses:thin_smoke',
      disadvantage: true,
      passiveShift: 0,
    };
    const search = describeAct(
      act(Family.PERCEPTION, {
        case: 'perception',
        value: {
          observer: alice,
          sense: Sense.DISCOVERY,
          discovery: { ability: 'perception', roll: lost, dimmed },
        },
      }),
      context
    );
    expect(search?.detail).toBe(
      'failed perception check, 15 vs 14 · dimmed by thin smoke: disadvantage'
    );
    const sneak = describeAct(
      act(Family.ACT, {
        case: 'sneak',
        value: { by: alice, watcher: gate, roll: lost, dimmed },
      }),
      context
    );
    expect(sneak?.detail).toBe(
      'spotted, 15 vs 14 · dimmed by thin smoke: disadvantage'
    );
  });
});

describe('roll breakdown from Roll', () => {
  it('names each modifier by its source and shows the kept faces', () => {
    expect(formatRollBreakdown(undefined)).toBe('');
    const roll = EVERY_BODY.attack![0].body.value as unknown as { roll: never };
    expect(formatRollBreakdown(roll.roll)).toBe(
      '[15] + 3 (Strength) + 2 (Proficiency) = 20 vs 13 · beaten'
    );
    expect(formatRollShort(roll.roll)).toBe('1d20+5 = 20 vs 13');
  });

  it('names each dice term by the source that brought it', () => {
    const roll = create(RollSchema, {
      dice: [15, 3],
      modifiers: [{ source: 'Strength', value: 3 }],
      total: 21,
      against: 13,
      beaten: true,
      terms: [
        { count: 1, dieSize: 20, faces: [15], sourceName: 'Longsword' },
        { count: 1, dieSize: 4, faces: [3], sourceName: 'Bless' },
      ],
    });
    expect(formatRollBreakdown(roll)).toBe(
      '1d20 [15] (Longsword) + 1d4 [3] (Bless) + 3 (Strength) = 21 vs 13 · beaten'
    );
  });

  it('a table die reads N of M', () => {
    const t = act(Family.TABLE_ANSWER, {
      case: 'tableAnswer',
      value: { who: gate, word: 'yield', roll: { dice: [4], total: 4, of: 6 } },
    });
    expect(describeAct(t, context)?.headline).toBe('Gate Guard: yield');
    expect(describeAct(t, context)?.detail).toBe('4 of 6');
  });
});

describe('a source is named once (rpg-dnd5e-web#1308)', () => {
  it('a weapon attack with a d20 term and a flat modifier from the same source', () => {
    const roll = create(RollSchema, {
      dice: [3],
      modifiers: [{ source: 'Longsword', value: 5 }],
      total: 8,
      terms: [{ count: 1, dieSize: 20, faces: [3], sourceName: 'Longsword' }],
    });
    expect(formatRollBreakdown(roll)).toBe('1d20 [3] + 5 (Longsword) = 8');
  });

  it('a subtracted term reads with its sign, its source once', () => {
    const roll = create(RollSchema, {
      dice: [9, 2],
      modifiers: [{ source: 'Longsword', value: 5 }],
      total: 12,
      terms: [
        { count: 1, dieSize: 20, faces: [9], sourceName: 'Longsword' },
        {
          count: 1,
          dieSize: 4,
          faces: [2],
          subtract: true,
          sourceName: 'Bane',
        },
      ],
    });
    expect(formatRollBreakdown(roll)).toBe(
      '1d20 [9] + 5 (Longsword) - 1d4 [2] (Bane) = 12'
    );
  });
});

describe('a roll shows every die it rolled, and which it kept (rpg-project#1566)', () => {
  const strength = [{ source: 'Strength', value: 3 }];

  it('advantage, 11 and 4: the kept face of the pool', () => {
    const roll = create(RollSchema, {
      dice: [11],
      modifiers: strength,
      total: 14,
      against: 15,
      terms: [
        {
          count: 1,
          dieSize: 20,
          faces: [11],
          rolled: [11, 4],
          keptIndices: [0],
        },
      ],
    });
    expect(formatRollBreakdown(roll)).toBe(
      '1d20 [11 of 11, 4] + 3 (Strength) = 14 vs 15'
    );
  });

  it('disadvantage, 17 and 4: the kept face of the pool', () => {
    const roll = create(RollSchema, {
      dice: [4],
      modifiers: strength,
      total: 7,
      against: 15,
      terms: [
        {
          count: 1,
          dieSize: 20,
          faces: [4],
          rolled: [17, 4],
          keptIndices: [1],
        },
      ],
    });
    expect(formatRollBreakdown(roll)).toBe(
      '1d20 [4 of 17, 4] + 3 (Strength) = 7 vs 15'
    );
  });

  it('one d20 (rolled equals faces) reads as today', () => {
    const roll = create(RollSchema, {
      dice: [6],
      modifiers: strength,
      total: 9,
      against: 15,
      terms: [{ count: 1, dieSize: 20, faces: [6], rolled: [6] }],
    });
    expect(formatRollBreakdown(roll)).toBe('1d20 [6] + 3 (Strength) = 9 vs 15');
  });

  it('an attack at disadvantage, 18 and 3', () => {
    const roll = create(RollSchema, {
      dice: [3],
      modifiers: [{ source: 'Unarmed Strike', value: 5 }],
      total: 8,
      against: 10,
      terms: [
        {
          count: 1,
          dieSize: 20,
          faces: [3],
          rolled: [18, 3],
          keptIndices: [1],
          sourceName: 'Unarmed Strike',
        },
      ],
    });
    expect(formatRollBreakdown(roll)).toBe(
      '1d20 [3 of 18, 3] + 5 (Unarmed Strike) = 8 vs 10'
    );
  });

  it('2d4 with both kept reads as today', () => {
    const roll = create(RollSchema, {
      dice: [4, 3],
      modifiers: [{ source: 'Potion of healing', value: 2 }],
      total: 9,
      terms: [
        {
          count: 2,
          dieSize: 4,
          faces: [4, 3],
          rolled: [4, 3],
          sourceName: 'Heal',
        },
      ],
    });
    expect(formatRollBreakdown(roll)).toBe(
      '2d4 [4, 3] (Heal) + 2 (Potion of healing) = 9'
    );
  });

  it('a reroll that keeps every die reads as today', () => {
    const roll = create(RollSchema, {
      dice: [4, 5],
      total: 9,
      terms: [
        {
          count: 2,
          dieSize: 6,
          faces: [4, 5],
          rolled: [1, 5],
          rerolls: [{ dieIndex: 0, before: 1, after: 4 }],
        },
      ],
    });
    expect(formatRollBreakdown(roll)).toBe('2d6 [4, 5] = 9');
  });

  it('a term from an older server (empty rolled) reads as today', () => {
    const roll = create(RollSchema, {
      dice: [11],
      total: 11,
      terms: [{ count: 1, dieSize: 20, faces: [11] }],
    });
    expect(formatRollBreakdown(roll)).toBe('1d20 [11] = 11');
  });

  it('a roll with no terms reads as today', () => {
    const roll = create(RollSchema, { dice: [11], total: 11 });
    expect(formatRollBreakdown(roll)).toBe('[11] = 11');
  });

  it('the named form shows the pool too', () => {
    const roll = create(RollSchema, {
      dice: [11],
      total: 11,
      terms: [
        {
          count: 1,
          dieSize: 20,
          faces: [11],
          rolled: [11, 4],
          keptIndices: [0],
        },
      ],
    });
    expect(formatRollNamed(roll)).toBe('1d20 [11 of 11, 4] = 11');
  });
});

describe('formula line for check, attack, save, table', () => {
  it('a check: the skill, the DC and beaten', () => {
    const sneak = act(Family.ACT, {
      case: 'sneak',
      value: {
        by: alice,
        watcher: gate,
        roll: { dice: [9], total: 12, against: 12, beaten: true },
      },
    });
    expect(formatRollFormula(sneak, context)).toBe(
      'Stealth 12 vs DC 12 — beaten'
    );
  });

  it('an attack: the weapon, the AC and the outcome word', () => {
    const swing = EVERY_BODY.attack![0];
    expect(formatRollFormula(swing, context)).toBe(
      'Longsword 20 vs AC 13 — hit'
    );
  });

  it('a save: the ability, the DC and the cast outcome word', () => {
    const cast = act(Family.ACT, {
      case: 'cast',
      value: {
        by: alice,
        spell: { name: 'Sacred Flame' },
        results: [
          {
            target: gate,
            outcome: CastOutcome.FAILED,
            ability: 'Dexterity',
            save: { dice: [7], total: 9, against: 14, beaten: false },
          },
        ],
      },
    });
    expect(formatRollFormula(cast, context)).toBe(
      'Dexterity save 9 vs DC 14 — failed'
    );
  });

  it('a table roll: the die and its face', () => {
    const pick = act(Family.TABLE_ANSWER, {
      case: 'tableAnswer',
      value: { who: gate, word: 'yield', roll: { total: 75, of: 100 } },
    });
    expect(formatRollFormula(pick, context)).toBe('d100: 75');
  });

  it('an act with no roll has no formula', () => {
    expect(formatRollFormula(EVERY_BODY.walk![0], context)).toBe('');
  });
});

describe('influences named', () => {
  it('advantage and disadvantage follow the formula, each by its name', () => {
    const swing = act(Family.ACT, {
      case: 'attack',
      value: {
        by: alice,
        to: gate,
        attack: { name: 'Longsword' },
        outcome: AttackOutcome.MISS,
        roll: {
          total: 9,
          against: 13,
          beaten: false,
          influences: [
            { kind: InfluenceKind.ADVANTAGE, name: 'Bless' },
            {
              kind: InfluenceKind.DISADVANTAGE,
              sourceRef: 'dnd5e:statuses:prone',
            },
          ],
        },
      },
    });
    expect(formatRollFormula(swing, context)).toBe(
      'Longsword 9 vs AC 13 — miss · advantage: Bless · disadvantage: prone'
    );
  });
});

describe('the describer line carries no roll', () => {
  it('text is the headline and the roll-free outcome', () => {
    const swing = describeAct(EVERY_BODY.attack![0], context);
    expect(swing?.text).toBe(
      'Alice strikes Gate Guard — Longsword: hit, 4 slashing damage'
    );
    expect(swing?.detail).toContain('1d20+5 = 20 vs 13');
  });
});

describe('a table pick says its word once', () => {
  it('the headline carries the word; the line does not repeat it', () => {
    const pick = describeAct(
      act(Family.TABLE_ANSWER, {
        case: 'tableAnswer',
        value: { who: gate, word: 'toward', roll: { total: 20, of: 50 } },
      }),
      context
    );
    expect(pick?.text).toBe('Gate Guard: toward');
  });
});

describe('an influence named as an id reads as words', () => {
  it('a name the rulebook recorded as an id is not shown with underscores', () => {
    const swing = act(Family.ACT, {
      case: 'attack',
      value: {
        by: gate,
        to: alice,
        attack: { name: 'Longsword' },
        outcome: AttackOutcome.MISS,
        roll: {
          total: 10,
          against: 12,
          beaten: false,
          influences: [
            {
              kind: InfluenceKind.DISADVANTAGE,
              name: 'protection_fighting_style',
            },
          ],
        },
      },
    });
    expect(formatRollFormula(swing, context)).toBe(
      'Longsword 10 vs AC 12 — miss · disadvantage: protection fighting style'
    );
  });
});

describe('the formula verdict is the server’s', () => {
  // Each roll totals above what it was against, yet the server says it did
  // not beat it. A formula that recomputed total >= against would say beaten.
  const lost = { dice: [12], total: 15, against: 14, beaten: false };

  it('a check', () => {
    const speak = act(Family.ACT, {
      case: 'speech',
      value: {
        speaker: alice,
        spokenTo: gate,
        words: 'Stand aside.',
        loudness: Loudness.SPEAK,
        skill: 'persuasion',
        roll: lost,
      },
    });
    expect(formatRollFormula(speak, context)).toBe(
      'persuasion 15 vs DC 14 — not beaten'
    );
  });

  it.each([
    [false, 'wis save 15 vs DC 14 — failed'],
    [true, 'wis save 15 vs DC 14 — saved'],
  ] as const)('an activation save with wire verdict %s', (beaten, formula) => {
    const fear = act(Family.ACT, {
      case: 'activate',
      value: {
        by: gate,
        ability: { name: 'Frightful Presence' },
        saves: [{ saver: alice, ability: 'wis', roll: { ...lost, beaten } }],
      },
    });
    expect(formatRollFormula(fear, context)).toBe(formula);
  });

  it('a cast save with a wire verdict but no cast outcome', () => {
    const cast = act(Family.ACT, {
      case: 'cast',
      value: {
        by: gate,
        results: [{ target: alice, ability: 'wis', save: lost }],
      },
    });
    expect(formatRollFormula(cast, context)).toBe(
      'wis save 15 vs DC 14 — failed'
    );
  });

  it('a death save with a wire verdict keeps its tally and uses save wording in the formula', () => {
    const save = act(Family.ACT, {
      case: 'deathSave',
      value: {
        by: alice,
        outcome: 'failure',
        successes: 1,
        failures: 2,
        roll: lost,
      },
    });
    expect(describeAct(save, context)?.detail).toBe(
      'failure: 1 success, 2 failures, 15 vs 14'
    );
    expect(formatRollFormula(save, context)).toBe(
      'Death save 15 vs DC 14 — failed'
    );
  });
});

describe('the run ending in the story (rpg-project#733)', () => {
  const ended = (ending: string, outcome?: EndingResult) =>
    act(Family.CLOCK, {
      case: 'clock',
      value: { mark: ClockMark.ENDED, ending, outcome },
    });

  it('names the ending and the result it declares', () => {
    expect(
      describeAct(ended('captain-slain', EndingResult.SUCCESS), context)
    ).toMatchObject({
      headline: 'The run ends',
      detail: 'captain slain — success',
    });
    expect(
      describeAct(ended('captain-lives', EndingResult.FAILURE), context)?.detail
    ).toBe('captain lives — failure');
  });

  it('names only the ending when it declares no result, as an old run does', () => {
    expect(describeAct(ended('captain-slain'), context)?.detail).toBe(
      'captain slain'
    );
  });
});

describe('a bump (rpg-project#842)', () => {
  it('a step bump names the barrier and where the mover stopped short', () => {
    const line = describeAct(EVERY_BODY.barred![0], context)!;
    expect(line.text).toBe(
      'Gate Guard bars the way — Alice stops short of (4, 2)'
    );
    expect(line.eyebrow).toBe('Barred');
    expect(formatRollFormula(EVERY_BODY.barred![0], context)).toBe('');
  });

  it('a door bump names the door and no cell', () => {
    const door = act(
      Family.ACT,
      {
        case: 'barred',
        value: {
          mover: alice,
          barrier: gate,
          door: 'the-mad-king/gate-wall-door',
        },
      },
      'door'
    );
    expect(describeAct(door, context)?.text).toBe(
      'Gate Guard bars the door — Alice at the gate wall door'
    );
  });
});

describe('a bystander reads the gate conversation (rpg-project#923)', () => {
  // A party member nearby, not the one the guard addressed: no panel, only
  // the feed. The describer reads no viewer into the words.
  const bystander = {
    viewerMember: 'bram',
    memberNames: { alice: 'Alice', bram: 'Bram', 'gate-1': 'Gate Guard' },
  };

  it('the guard’s hail line reads as his Speech, his pick as its word', () => {
    const hail = describeAct(
      act(Family.ACT, {
        case: 'speech',
        value: {
          speaker: gate,
          spokenTo: alice,
          words: 'You there. State your business.',
          loudness: Loudness.SPEAK,
        },
      }),
      bystander
    );
    expect(hail?.text).toBe(
      'Gate Guard says to Alice: “You there. State your business.”'
    );
    const pick = describeAct(
      act(Family.TABLE_ANSWER, {
        case: 'tableAnswer',
        value: { who: gate, word: 'hail' },
      }),
      bystander
    );
    expect(pick?.text).toBe('Gate Guard: hail');
  });

  it('the addressed player’s reply reads as her Speech', () => {
    const reply = describeAct(
      act(Family.ACT, {
        case: 'speech',
        value: {
          speaker: alice,
          spokenTo: gate,
          words: "We're the troupe for the feast.",
          loudness: Loudness.SPEAK,
        },
      }),
      bystander
    );
    expect(reply?.headline).toBe(
      `Alice says to Gate Guard: “We're the troupe for the feast.”`
    );
  });
});

describe('initiativeLines', () => {
  const aliceRoll = create(RollSchema, {
    dice: [14],
    total: 17,
    terms: [{ count: 1, dieSize: 20, faces: [14], sourceName: 'Initiative' }],
    modifiers: [
      { source: 'Dexterity', value: 2 },
      { source: 'Warmed up', value: 1 },
    ],
  });
  const gateRoll = create(RollSchema, {
    dice: [11],
    total: 12,
    terms: [{ count: 1, dieSize: 20, faces: [11], sourceName: 'Initiative' }],
    modifiers: [{ source: 'Dexterity', value: 1 }],
  });
  const formed = (rolls: { member: typeof alice; roll: typeof aliceRoll }[]) =>
    act(Family.CLOCK, {
      case: 'clock',
      value: {
        mark: ClockMark.FIGHT_FORMED,
        fight: { order: [alice, gate], rolls },
      },
    });

  it('writes one line per member in the log’s one roll format', () => {
    const lines = initiativeLines(
      formed([
        { member: alice, roll: aliceRoll },
        { member: gate, roll: gateRoll },
      ]),
      context
    );
    expect(lines).toEqual([
      `Alice: ${formatRollBreakdown(aliceRoll)}`,
      `Gate Guard: ${formatRollBreakdown(gateRoll)}`,
    ]);
    expect(lines[0]).toContain('Dexterity');
    expect(lines[0]).toContain('Warmed up');
    expect(lines[0].endsWith('= 17')).toBe(true);
    expect(lines[1].endsWith('= 12')).toBe(true);
  });

  it('is empty for a fight that carried no rolls', () => {
    expect(initiativeLines(formed([]), context)).toEqual([]);
  });

  it('is empty for any other clock act', () => {
    const turn = act(Family.CLOCK, {
      case: 'clock',
      value: { mark: ClockMark.TURN_ENDED },
    });
    expect(initiativeLines(turn, context)).toEqual([]);
  });

  const joined = (
    over: { round?: number; firstRound?: number; withRoll?: boolean } = {}
  ) =>
    act(Family.CLOCK, {
      case: 'clock',
      value: {
        mark: ClockMark.FIGHT_JOINED,
        fightJoined: {
          member: gate,
          ...(over.withRoll === false
            ? {}
            : { roll: { member: gate, roll: gateRoll } }),
          round: over.round ?? 3,
          firstRound: over.firstRound ?? 4,
        },
      },
    });

  it('writes the joiner’s roll in the log’s one roll format', () => {
    expect(initiativeLines(joined(), context)).toEqual([
      `Gate Guard: ${formatRollBreakdown(gateRoll)}`,
    ]);
  });

  it('is empty for a join placed without a roll', () => {
    expect(initiativeLines(joined({ withRoll: false }), context)).toEqual([]);
  });
});

describe('a fight join', () => {
  const joinAct = (round: number, firstRound: number) =>
    act(Family.CLOCK, {
      case: 'clock',
      value: {
        mark: ClockMark.FIGHT_JOINED,
        fightJoined: { member: gate, round, firstRound },
      },
    });

  it('says a late joiner’s first turn is next round', () => {
    const d = describeAct(joinAct(3, 4), context);
    expect(d?.headline).toBe('Gate Guard joins the fight');
    expect(d?.detail).toBe('first turn in round 4');
  });

  it('says a first-round joiner acts this round', () => {
    const d = describeAct(joinAct(1, 1), context);
    expect(d?.headline).toBe('Gate Guard joins the fight');
    expect(d?.detail).toBe('acts this round');
  });
});

describe('a door act, by a key or by a roll (rpg-project#1448)', () => {
  const doorAct = (value: Record<string, unknown>) =>
    act(Family.ACT, {
      case: 'door',
      value: { by: alice, door: 'gate-door', state: 'open', ...value },
    });

  it('reads an unlock by key as one, with no roll in it', () => {
    const described = describeAct(
      doorAct({ key: 'dnd5e:items:gate-key' }),
      context
    );

    expect(described?.text).toBe('Alice unlocks the gate door with a key');
    expect(described?.text).not.toContain('dnd5e:items:gate-key');
    expect(described?.roll).toBeUndefined();
  });

  it('reads an unlock by a roll as it always did', () => {
    const described = describeAct(
      doorAct({
        roll: {
          expression: '1d20+5',
          dice: [15],
          total: 20,
          against: 12,
          beaten: true,
        },
      }),
      context
    );

    expect(described?.headline).toBe('Alice: the gate door is open');
    expect(described?.roll?.total).toBe(20);
    expect(described?.text).not.toContain('with a key');
  });
});

describe('a door named without its site (rpg-project#1448)', () => {
  const SITED = 'some-site/gate-wall-door';
  const doorAct = (value: Record<string, unknown>) =>
    act(Family.ACT, {
      case: 'door',
      value: { by: alice, door: SITED, state: 'open', ...value },
    });

  it('reads a key unlock without the site', () => {
    expect(
      describeAct(doorAct({ key: 'dnd5e:items:gate-key' }), context)?.text
    ).toBe('Alice unlocks the gate wall door with a key');
  });

  it('reads an open and a close without the site', () => {
    expect(describeAct(doorAct({}), context)?.text).toBe(
      'Alice: the gate wall door is open'
    );
    expect(describeAct(doorAct({ state: 'closed' }), context)?.text).toBe(
      'Alice: the gate wall door is closed'
    );
  });

  it('reads a roll’s formula without the site', () => {
    const formula = formatRollFormula(
      doorAct({
        roll: {
          expression: '1d20+5',
          dice: [15],
          total: 20,
          against: 12,
          beaten: true,
        },
      }),
      context
    );

    expect(formula).toContain('gate wall door');
    expect(formula).not.toContain('some site');
  });

  it('reads a barred door as before', () => {
    const barred = act(Family.ACT, {
      case: 'barred',
      value: {
        barrier: gate,
        mover: alice,
        door: SITED,
      },
    });

    expect(describeAct(barred, context)?.text).toBe(
      'Gate Guard bars the door — Alice at the gate wall door'
    );
  });
});

describe('a thing handed over reads as handed over (rpg-project#1503)', () => {
  const key = { kind: PartyKind.PROP, id: 'brass-key' };
  const hold = (by: typeof alice, from?: typeof gate) =>
    act(Family.ACT, { case: 'hold', value: { by, prop: key, from } });
  const asViewer = (viewerMember: string) => ({
    viewerMember,
    memberNames: { alice: 'Alice', 'gate-1': 'Gate Guard', bram: 'Bram' },
  });

  it('to the one who now holds it: "You get the <thing> from <from>."', () => {
    const line = describeAct(hold(alice, gate), asViewer('alice'))!;
    expect(line.headline).toBe('You get the brass key from Gate Guard.');
    expect(line.text).toBe('You get the brass key from Gate Guard.');
  });

  it('to the one it came from: "<by> gets the <thing> from you."', () => {
    const line = describeAct(hold(gate, alice), asViewer('alice'))!;
    expect(line.headline).toBe('Gate Guard gets the brass key from you.');
  });

  it('to anyone else who saw it: "<by> gets the <thing> from <from>."', () => {
    const line = describeAct(hold(alice, gate), asViewer('bram'))!;
    expect(line.headline).toBe('Alice gets the brass key from Gate Guard.');
  });

  it('a pick-up (no from) reads as it did, for the one who picked it up and for a watcher', () => {
    const pickUp = hold(alice);
    expect(describeAct(pickUp, asViewer('alice'))!.headline).toBe(
      'Alice holds the brass key'
    );
    expect(describeAct(pickUp, asViewer('bram'))!.headline).toBe(
      'Alice holds the brass key'
    );
    // The same viewers read the hand-over differently: the words follow `from`.
    expect(describeAct(hold(alice, gate), asViewer('bram'))!.headline).not.toBe(
      'Alice holds the brass key'
    );
  });
});

describe('a hand-over’s log label (rpg-project#1517)', () => {
  const key = { kind: PartyKind.PROP, id: 'iron-key' };
  const hold = (by: typeof alice, from?: typeof gate) =>
    act(Family.ACT, { case: 'hold', value: { by, prop: key, from } });

  it('a change of hands is labelled "Changed hands", the pick-up beside it stays "Hold"', () => {
    const handed = describeAct(hold(alice, gate), context)!;
    expect(handed.eyebrow).toBe('Changed hands');
    expect(handed.headline).toBe('You get the iron key from Gate Guard.');
    const pickUp = describeAct(hold(alice), context)!;
    expect(pickUp.eyebrow).toBe('Hold');
    expect(pickUp.headline).toBe('Alice holds the iron key');
  });
});

describe('a status that is given reads as a condition (rpg-project#1604)', () => {
  const carol = { kind: PartyKind.MEMBER, id: 'carol' };
  const bob = { kind: PartyKind.MEMBER, id: 'bob' };
  const names = {
    alice: 'Alice',
    bob: 'Bob',
    carol: 'Carol',
    'gate-1': 'Gate Guard',
  };
  const aliceView = { viewerMember: 'alice', memberNames: names };
  const carolView = { viewerMember: 'carol', memberNames: names };

  const given = (target: typeof alice, name: string, detail = '') =>
    act(Family.ACT, {
      case: 'activate',
      value: {
        by: target,
        ability: {},
        results: [
          {
            kind: 'status-given',
            target,
            ref: 'dnd5e:statuses:linked-effects',
            name,
            sourceId: `status:${name}:${target.id}`,
            detail,
          },
        ],
      },
    });

  it('a line gives a status, on the holder’s page', () => {
    const line = describeAct(given(alice, 'Drunk'), aliceView);
    expect(line).toMatchObject({
      eyebrow: 'Condition',
      headline: 'Drunk is on Alice',
      detail: '',
      text: 'Drunk is on Alice',
    });
  });

  it('the same entry on a friend’s page keeps its through mark', () => {
    const entry = given(alice, 'Drunk');
    entry.perceived = create(PerceivedSchema, { via: [alice, bob] });
    expect(describeAct(entry, carolView)).toMatchObject({
      eyebrow: 'Condition · through Alice and Bob',
      headline: 'Drunk is on Alice',
      detail: '',
    });
  });

  it('a used thing gives a status: the user’s second line reads as a condition', () => {
    const use = create(ActSchema, {
      id: 'id-use',
      family: Family.ACT,
      body: {
        case: 'activate',
        value: {
          by: carol,
          ability: { name: 'Bull’s strength · Quick tonic' },
        },
      },
    });
    expect(describeAct(use, carolView)).toMatchObject({
      eyebrow: 'Activate · Bull’s strength · Quick tonic',
      headline: 'Carol uses Bull’s strength · Quick tonic',
    });
    expect(
      describeAct(given(carol, 'Bull’s strength'), carolView)
    ).toMatchObject({
      eyebrow: 'Condition',
      headline: 'Bull’s strength is on Carol',
      detail: '',
    });
  });

  it('a used thing gives a status: the friend’s copy folded under the ability is unchanged', () => {
    const folded = create(ActSchema, {
      id: 'id-fold',
      family: Family.ACT,
      perceived: { via: [carol] },
      body: {
        case: 'activate',
        value: {
          by: carol,
          ability: { name: 'Bull’s strength · Quick tonic' },
          results: [
            {
              kind: 'status-given',
              target: carol,
              name: 'Bull’s strength',
              sourceId: 'status:bulls-strength:carol',
            },
          ],
        },
      },
    });
    expect(describeAct(folded, aliceView)).toMatchObject({
      eyebrow: 'Activate · Bull’s strength · Quick tonic · through Carol',
      headline: 'Carol uses Bull’s strength · Quick tonic',
      detail: 'Bull’s strength on Carol',
    });
  });

  it('a second giving that starts over says so, in the result’s own words', () => {
    expect(
      describeAct(given(carol, 'Bull’s strength', 'starts over'), carolView)
    ).toMatchObject({
      eyebrow: 'Condition',
      headline: 'Bull’s strength is on Carol',
      detail: 'starts over',
      text: 'Bull’s strength is on Carol — starts over',
    });
  });

  it('several given statuses read as several condition lines', () => {
    const two = create(ActSchema, {
      id: 'id-two',
      family: Family.ACT,
      body: {
        case: 'activate',
        value: {
          by: alice,
          ability: {},
          results: [
            { kind: 'status-given', target: alice, name: 'Drunk' },
            {
              kind: 'status-given',
              target: alice,
              name: 'Dizzy',
              detail: 'starts over',
            },
          ],
        },
      },
    });
    expect(describeAct(two, aliceView)).toMatchObject({
      eyebrow: 'Condition',
      headline: 'Drunk is on Alice; Dizzy is on Alice',
      detail: 'starts over',
    });
  });

  it('an ending reads as it did (for comparison)', () => {
    const ends = create(ActSchema, {
      id: 'id-end',
      family: Family.STATE,
      body: {
        case: 'state',
        value: {
          party: alice,
          change: StateKind.CONDITION_REMOVED,
          condition: { name: 'Bull’s strength', reason: 'rested' },
        },
      },
    });
    expect(describeAct(ends, aliceView)).toMatchObject({
      eyebrow: 'Condition',
      headline: 'Bull’s strength ends on Alice',
      detail: 'rested',
    });
  });

  it('an activation WITH an ability reads as today even when its result is a condition', () => {
    const withAbility = create(ActSchema, {
      id: 'id-with',
      family: Family.ACT,
      body: {
        case: 'activate',
        value: {
          by: alice,
          ability: { name: 'Second Wind' },
          results: [{ kind: 'status-given', target: alice, name: 'Inspired' }],
        },
      },
    });
    expect(describeAct(withAbility, aliceView)).toMatchObject({
      eyebrow: 'Activate · Second Wind',
      headline: 'Alice uses Second Wind',
      detail: 'Inspired on Alice',
    });
  });

  it('an activation with no ability and another kind of result reads as today', () => {
    const healed = create(ActSchema, {
      id: 'id-heal',
      family: Family.ACT,
      body: {
        case: 'activate',
        value: {
          by: alice,
          ability: {},
          results: [
            { kind: 'healed', target: alice, name: 'Cure', amount: 4 },
            { kind: 'status-given', target: alice, name: 'Drunk' },
          ],
        },
      },
    });
    expect(describeAct(healed, aliceView)).toMatchObject({
      eyebrow: 'Activate · Ability',
      headline: 'Alice uses an ability',
      detail: 'Cure on Alice (4); Drunk on Alice',
    });
  });

  it('an activation with no ability and no results reads as today', () => {
    const bare = create(ActSchema, {
      id: 'id-bare',
      family: Family.ACT,
      body: { case: 'activate', value: { by: alice, ability: {} } },
    });
    expect(describeAct(bare, aliceView)).toMatchObject({
      eyebrow: 'Activate · Ability',
      headline: 'Alice uses an ability',
      detail: '',
    });
  });
});

describe('what gave a status, on the roll it touched (rpg-project#1859)', () => {
  const bane = { originKind: 'ref', originId: 'dnd5e:spells:bane' };
  it('names the origin after a status-brought die and modifier', () => {
    const roll = create(RollSchema, {
      total: 14,
      terms: [
        {
          count: 1,
          dieSize: 20,
          faces: [12],
          rolled: [12],
          sourceName: 'Mace',
        },
        {
          count: 1,
          dieSize: 4,
          faces: [2],
          rolled: [2],
          subtract: true,
          sourceName: 'Baned',
          ...bane,
        },
      ],
      modifiers: [
        {
          source: 'Two-Weapon Fighting',
          value: 4,
          originKind: 'ref',
          originId: 'dnd5e:classes:fighter',
        },
      ],
    });
    expect(formatRollNamed(roll)).toBe(
      '1d20 [12] (Mace) - 1d4 [2] (Baned from bane) + 4 (Two-Weapon Fighting from fighter) = 14'
    );
  });

  it('names the origin after an influence, and nothing when it has none', () => {
    const roll = create(RollSchema, {
      influences: [
        {
          kind: InfluenceKind.DISADVANTAGE,
          name: 'Warding Flare',
          originKind: 'ref',
          originId: 'dnd5e:features:warding_flare',
        },
        { kind: InfluenceKind.ADVANTAGE, sourceRef: 'dnd5e:statuses:helped' },
      ],
    });
    expect(influenceWords(roll)).toBe(
      'advantage: helped · disadvantage: Warding Flare from warding flare'
    );
  });
});

describe('what dimmed a noticing (rpg-project#1859)', () => {
  const thinSmoke = {
    source: 'dnd5e:statuses:thin_smoke',
    disadvantage: true,
    passiveShift: -5,
  };

  it('reads the fields as given', () => {
    expect(dimmedWords(create(DimmedSchema, thinSmoke))).toBe(
      'dimmed by thin smoke: disadvantage, passive -5'
    );
    expect(
      dimmedWords(
        create(DimmedSchema, {
          source: 'dnd5e:statuses:thin_smoke',
          passiveShift: 2,
        })
      )
    ).toBe('dimmed by thin smoke: passive +2');
    expect(dimmedWords(undefined)).toBe('');
  });
});

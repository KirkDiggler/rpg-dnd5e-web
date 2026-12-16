// @vitest-environment node
import { create } from '@bufbuild/protobuf';
import {
  GetAtlasResponseSchema,
  type GetAtlasResponse,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import {
  AtlasPlacedPropSchema,
  MemberKind,
  Standing,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import { describe, expect, it } from 'vitest';
import {
  exitAt,
  holdTargets,
  lootTargets,
  propLabel,
} from './holdingAffordances';
import { positionToCube } from './positionBridge';
import type { SightedMember } from './sightingEntities';

const at = (x: number, y: number) => positionToCube({ x, y } as never);

function sighted(
  subject: string,
  cell: [number, number],
  standing: Standing,
  remembered = false
): SightedMember {
  return {
    subject,
    name: subject,
    kind: MemberKind.MONSTER,
    monsterRefId: subject,
    position: at(cell[0], cell[1]),
    remembered,
    standing,
    stance: '',
    equipment: undefined,
  };
}

describe('lootTargets — every downed body in reach, and only reach is computed', () => {
  const viewer = at(0, 0);

  it('offers every downed body beside the viewer', () => {
    const targets = lootTargets(
      [
        sighted('captain', [1, 0], Standing.DOWNED),
        sighted('skeleton-1', [0, 1], Standing.DOWNED),
      ],
      viewer
    );
    expect(targets.map((t) => t.subject)).toEqual(['captain', 'skeleton-1']);
  });

  it('SAYS NOTHING about which body is worth looting (design P3)', () => {
    // Two identical offers for two bodies that hold very different things.
    // There is no field here that could differ, and that is the point: an
    // affordance that singled one out would leak the whole secret.
    const [a, b] = lootTargets(
      [
        sighted('captain', [1, 0], Standing.DOWNED),
        sighted('skeleton-1', [0, 1], Standing.DOWNED),
      ],
      viewer
    );
    expect(Object.keys(a)).toEqual(Object.keys(b));
    expect(Object.keys(a).sort()).toEqual(['name', 'subject']);
  });

  it('leaves out a body that is standing', () => {
    expect(
      lootTargets([sighted('captain', [1, 0], Standing.UP)], viewer)
    ).toEqual([]);
    expect(
      lootTargets([sighted('captain', [1, 0], Standing.UNSPECIFIED)], viewer)
    ).toEqual([]);
  });

  it('leaves out a body more than one cell away', () => {
    expect(
      lootTargets([sighted('captain', [2, 0], Standing.DOWNED)], viewer)
    ).toEqual([]);
  });

  it('includes a body the viewer only remembers', () => {
    // Excluding it would make the offer a statement about line of sight,
    // which is a rule. A stale memory is refused at the seam.
    expect(
      lootTargets([sighted('captain', [1, 0], Standing.DOWNED, true)], viewer)
        .length
    ).toBe(1);
  });

  it('offers nothing before the viewer’s own position is known', () => {
    expect(
      lootTargets([sighted('captain', [1, 0], Standing.DOWNED)], null)
    ).toEqual([]);
  });
});

describe('placed Loot offers', () => {
  const viewer = at(0, 0);
  const sword = {
    ...create(AtlasPlacedPropSchema, {
      id: 'floor-sword',
      lootable: true,
      cells: [{ x: 1, y: 0 }],
    }),
    name: 'Decorated Longsword',
  };
  const swordOffer = { subject: 'floor-sword', name: 'Decorated Longsword' };

  it('offers an adjacent lootable placement with its supplied name and id', () => {
    expect(lootTargets([], viewer, { placed: [sword] })).toEqual([swordOffer]);
  });

  it.each([
    [
      'not lootable',
      create(AtlasPlacedPropSchema, {
        ...sword,
        id: 'scenery',
        lootable: false,
      }),
    ],
    ['missing an id', create(AtlasPlacedPropSchema, { ...sword, id: '' })],
    [
      'too far away on every cell',
      create(AtlasPlacedPropSchema, {
        id: 'remote-sword',
        lootable: true,
        placement: { origin: { x: 5, y: 0 }, width: 1, depth: 1 },
        cells: [
          { x: 2, y: 0 },
          { x: 3, y: 0 },
        ],
      }),
    ],
  ])('does not offer a placement that is %s', (_, rejected) => {
    expect(lootTargets([], viewer, { placed: [rejected, sword] })).toEqual([
      swordOffer,
    ]);
  });

  it('offers Loot and Hold independently and uses any traced cell, not the placement', () => {
    const placed = create(AtlasPlacedPropSchema, {
      id: 'vault_key-ring',
      holdable: true,
      lootable: true,
      placement: { origin: { x: 15, y: 0 }, width: 10, depth: 1 },
      cells: [
        { x: 3, y: 0 },
        { x: 2, y: 0 },
        { x: 1, y: 0 },
      ],
    });
    const atlas = create(GetAtlasResponseSchema, { placed: [placed] });
    expect(lootTargets([], viewer, atlas)).toEqual([
      { subject: 'vault_key-ring', name: 'vault key ring' },
    ]);
    expect(holdTargets(atlas, viewer)).toEqual([
      { id: 'vault_key-ring', ref: '' },
    ]);
  });
});

function atlas(props: GetAtlasResponse['props']): GetAtlasResponse {
  return create(GetAtlasResponseSchema, { props });
}

describe('holdTargets — where the wire says holdable, never guessed', () => {
  const viewer = at(0, 0);

  it('offers a holdable prop beside the viewer', () => {
    const targets = holdTargets(
      atlas([
        {
          id: 'heirloom',
          ref: 'dnd5e:props:reliquary',
          at: { x: 1, y: 0 },
          holdable: true,
        },
      ] as never),
      viewer
    );
    expect(targets).toEqual([{ id: 'heirloom', ref: 'dnd5e:props:reliquary' }]);
  });

  it('NEVER guesses the verb from an id', () => {
    // `AtlasProp.holdable`'s own law: ids exist for anything a scenario
    // binds to, so an altar bound as a scenario's landmark would sprout a
    // Hold button if this inferred one from the name. Two facts, asked
    // separately.
    expect(
      holdTargets(
        atlas([
          {
            id: 'north-altar',
            ref: 'dnd5e:props:altar',
            at: { x: 1, y: 0 },
            holdable: false,
          },
        ] as never),
        viewer
      )
    ).toEqual([]);
  });

  it('false is the default and it is the truth — a prop nobody declared is scenery', () => {
    expect(
      holdTargets(
        atlas([{ ref: 'dnd5e:props:pillar', at: { x: 1, y: 0 } }] as never),
        viewer
      )
    ).toEqual([]);
  });

  it('skips a holdable prop with no id — there is no name to send', () => {
    // The compiler refuses a holdable prop without an id, so this is a
    // producer defect; an empty target would be a request that cannot
    // succeed.
    expect(
      holdTargets(
        atlas([
          { ref: 'dnd5e:props:reliquary', at: { x: 1, y: 0 }, holdable: true },
        ] as never),
        viewer
      )
    ).toEqual([]);
  });

  it('offers a prop the member is STANDING ON (Kirk’s second walk)', () => {
    // He was standing on the obelisk at (11,6) — a `blocks_movement:
    // false` prop can be stood on, and the thing under your feet is the
    // most obviously reachable thing there is. Distance 0, not 1.
    expect(
      holdTargets(
        atlas([
          {
            id: 'obelisk',
            ref: 'dnd5e:props:obelisk',
            at: { x: 0, y: 0 },
            holdable: true,
          },
        ] as never),
        viewer
      )
    ).toEqual([{ id: 'obelisk', ref: 'dnd5e:props:obelisk' }]);
  });

  it('leaves out a prop more than one cell away, and one with no cell', () => {
    expect(
      holdTargets(
        atlas([
          { id: 'far', ref: 'r', at: { x: 3, y: 0 }, holdable: true },
          { id: 'nowhere', ref: 'r', holdable: true },
        ] as never),
        viewer
      )
    ).toEqual([]);
  });

  it('offers nothing without an atlas or a position', () => {
    expect(holdTargets(null, viewer)).toEqual([]);
    expect(holdTargets(atlas([] as never), null)).toEqual([]);
  });
});

describe('holdTargets — placed footprints offered by any engine-traced cell', () => {
  const viewer = at(0, 0);

  const withPlaced = (placed: GetAtlasResponse['placed']) =>
    create(GetAtlasResponseSchema, { placed } as never);

  it('offers a holdable placed footprint when ANY cell is adjacent', () => {
    const targets = holdTargets(
      withPlaced([
        {
          id: 'reliquary',
          holdable: true,
          // Two cells: one out of reach, one beside the viewer. The offer
          // keys off ANY, because a footprint's reach is its whole area.
          cells: [
            { x: 3, y: 0 },
            { x: 1, y: 0 },
          ],
        },
      ] as never),
      viewer
    );
    expect(targets).toEqual([{ id: 'reliquary', ref: '' }]);
  });

  it('offers when the viewer stands ON one of its cells (distance zero)', () => {
    const targets = holdTargets(
      withPlaced([
        { id: 'reliquary', holdable: true, cells: [{ x: 0, y: 0 }] },
      ] as never),
      viewer
    );
    expect(targets).toEqual([{ id: 'reliquary', ref: '' }]);
  });

  it('NEVER guesses the verb from an id — a placement nobody declared is scenery', () => {
    // `AtlasPlacedProp.holdable`'s own law: every placement carries an id, so
    // inferring the verb would put a take button on every wall a door stands
    // in. FALSE is the default and the truth.
    expect(
      holdTargets(
        withPlaced([
          { id: 'wall-door', holdable: false, cells: [{ x: 1, y: 0 }] },
        ] as never),
        viewer
      )
    ).toEqual([]);
  });

  it('skips a holdable placed footprint with no id — there is no name to send', () => {
    // `id` is required on `AtlasPlacedProp`, so this is a producer defect; an
    // empty target would be a `HoldRequest.target: ''` that cannot succeed.
    expect(
      holdTargets(
        withPlaced([{ holdable: true, cells: [{ x: 1, y: 0 }] }] as never),
        viewer
      )
    ).toEqual([]);
  });

  it('leaves out a placement whose every cell is more than one away', () => {
    expect(
      holdTargets(
        withPlaced([
          { id: 'far', holdable: true, cells: [{ x: 3, y: 0 }] },
        ] as never),
        viewer
      )
    ).toEqual([]);
  });

  it('a placement with no cells is not offered (a stale producer says nothing)', () => {
    expect(
      holdTargets(
        withPlaced([{ id: 'nowhere', holdable: true }] as never),
        viewer
      )
    ).toEqual([]);
  });

  it('labels a placed footprint by its id, since no ref rides the wire', () => {
    // `AtlasPlacedProp` has no `ref` (rpg-api-protos#356 adds it); the button
    // falls back to the id via `propLabel`.
    const [target] = holdTargets(
      withPlaced([
        { id: 'vault-key', holdable: true, cells: [{ x: 1, y: 0 }] },
      ] as never),
      viewer
    );
    expect(propLabel(target)).toBe('vault key');
  });

  it('offers a cell prop and a placed footprint side by side', () => {
    const both = create(GetAtlasResponseSchema, {
      props: [
        {
          id: 'heirloom',
          ref: 'dnd5e:props:reliquary',
          at: { x: 0, y: 1 },
          holdable: true,
        },
      ],
      placed: [
        { id: 'reliquary-footprint', holdable: true, cells: [{ x: 1, y: 0 }] },
      ],
    } as never);
    expect(holdTargets(both, viewer)).toEqual([
      { id: 'heirloom', ref: 'dnd5e:props:reliquary' },
      { id: 'reliquary-footprint', ref: '' },
    ]);
  });
});

describe('exitAt — which way out the member is standing on', () => {
  const withExits = (exits: unknown[]) =>
    create(GetAtlasResponseSchema, { exits } as never);

  it('names the exit under the member’s feet', () => {
    const withEntrance = withExits([{ id: 'entrance', at: { x: 1, y: 3 } }]);
    expect(exitAt(withEntrance, at(1, 3))?.id).toBe('entrance');
  });

  it('is undefined one cell away — an exit is used from ITS cell', () => {
    const withEntrance = withExits([{ id: 'entrance', at: { x: 1, y: 3 } }]);
    expect(exitAt(withEntrance, at(1, 4))).toBeUndefined();
  });

  it('is undefined for a dungeon whose author declared no way out', () => {
    // Every dungeon authored before slice 2. The client draws no marker and
    // behaves exactly as it did before; nothing is defaulted in.
    expect(exitAt(withExits([]), at(1, 3))).toBeUndefined();
    expect(exitAt(null, at(1, 3))).toBeUndefined();
  });

  it('survives an atlas whose fields are ABSENT, not merely empty', () => {
    // A server or a client-side schema older than these fields hands back
    // a message with them missing entirely, and a bare `.find`/`for…of`
    // throws on `undefined` — `atlasToScene3D` documents the same hazard
    // for facing/offset. Both answer "nothing here", which is what an
    // atlas that says nothing actually means.
    const older = { props: undefined, exits: undefined } as never;
    expect(() => exitAt(older, at(1, 3))).not.toThrow();
    expect(exitAt(older, at(1, 3))).toBeUndefined();
    expect(holdTargets(older, at(0, 0))).toEqual([]);
  });
});

describe('propLabel', () => {
  it('reads the ref’s id as words', () => {
    expect(propLabel({ id: 'heirloom', ref: 'dnd5e:props:reliquary' })).toBe(
      'reliquary'
    );
    expect(propLabel({ id: 'x', ref: 'dnd5e:props:statue-reaper' })).toBe(
      'statue reaper'
    );
  });

  it('reads every part of a multi-part id, so families stay apart', () => {
    expect(
      propLabel({ id: 'toy', ref: 'dnd5e:props:plushie:skeleton-dog' })
    ).toBe('plushie skeleton dog');
    expect(propLabel({ id: 'a', ref: 'dnd5e:props:chest:small' })).not.toBe(
      propLabel({ id: 'b', ref: 'dnd5e:props:crate:small' })
    );
  });

  it('falls back to the id when the ref says nothing', () => {
    expect(propLabel({ id: 'vault-key', ref: '' })).toBe('vault key');
  });
});

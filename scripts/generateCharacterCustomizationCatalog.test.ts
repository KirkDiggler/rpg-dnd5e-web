// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
const moduleUrl = new URL(
  './generateCharacterCustomizationCatalog.ts',
  import.meta.url
);
const providerRoot = process.env.RPG_GAME_ASSETS_PATH;
const preparedProviderRoot = new URL(
  './fixtures/provider-five-class/',
  import.meta.url
).pathname;
const realPreparedProviderRoot = process.env.RPG_BARD_PREPARED_PROVIDER_PATH;
const describeProvider =
  providerRoot && existsSync(moduleUrl) ? describe : describe.skip;
const describeRealPreparedProvider =
  realPreparedProviderRoot &&
  existsSync(
    join(
      realPreparedProviderRoot,
      'harness/models/synty/characters/customization/manifest.json'
    )
  )
    ? describe
    : describe.skip;
const temporary: string[] = [];

interface MutableProfileManifest {
  slots: { 'facial-hair': { defaultSelection: unknown } };
}

interface MutableAggregateManifest {
  profiles: Record<string, unknown>;
}

afterEach(() => {
  for (const path of temporary.splice(0)) rmSync(path, { recursive: true });
});

function authorityAt(root: string) {
  const readJson = (relative: string): unknown =>
    JSON.parse(readFileSync(join(root, relative), 'utf8'));
  const aggregate = readJson(
    'harness/models/synty/characters/customization/manifest.json'
  ) as {
    profileOrder: string[];
    profiles: Record<string, { manifest: string }>;
  };
  const manifests = Object.fromEntries(
    aggregate.profileOrder.map((raceRef) => [
      raceRef,
      readJson(aggregate.profiles[raceRef].manifest),
    ])
  );
  const outfits = readJson(
    'harness/models/synty/characters/outfit-customization/v1/manifest.json'
  );
  return { aggregate, manifests, outfits };
}

function exactProviderAuthority() {
  return authorityAt(providerRoot!);
}

describe('aggregate character customization catalog module', () => {
  it('exists before profile-driven generation can run', () => {
    expect(existsSync(moduleUrl)).toBe(true);
  });
});

describeProvider('aggregate character customization catalog generator', () => {
  async function generator() {
    return import('./generateCharacterCustomizationCatalog');
  }

  it('normalizes exact profiles and class outfit masks in provider order', async () => {
    const { projectCharacterCustomizationAuthority } = await generator();
    const { aggregate, manifests, outfits } = exactProviderAuthority();

    const catalog = projectCharacterCustomizationAuthority(
      aggregate,
      manifests,
      outfits
    );

    expect(catalog.profileOrder).toEqual([
      'human',
      'elf',
      'dwarf',
      'half-elf',
      'tiefling',
      'halfling',
      'gnome',
      'half-orc',
    ]);
    expect(Object.keys(catalog.profiles)).toEqual(catalog.profileOrder);
    expect(catalog.profiles.human.defaults).toMatchObject({
      scalp: { kind: 'style', styleRef: 'modular-fantasy-hero:hair:16' },
      facialHair: { kind: 'none' },
    });
    expect(catalog.profiles.dwarf.defaults).toMatchObject({
      scalp: { kind: 'style', styleRef: 'modular-fantasy-hero:hair:04' },
      facialHair: {
        kind: 'style',
        styleRef: 'modular-fantasy-hero:facial-hair:02',
      },
    });
    expect(catalog.profiles.tiefling.defaults.scalp).toEqual({
      kind: 'style',
      styleRef: 'modular-fantasy-hero:hair:03',
    });
    expect(catalog.profiles['half-orc'].defaults.scalp).toEqual({
      kind: 'style',
      styleRef: 'modular-fantasy-hero:hair:08',
    });
    const classOrder = (outfits as { classOrder: string[] }).classOrder;
    expect(classOrder).toEqual(
      expect.arrayContaining(['barbarian', 'fighter', 'monk', 'rogue'])
    );
    for (const profile of Object.values(catalog.profiles)) {
      expect(Object.keys(profile.bodies).sort()).toEqual(
        [...classOrder].sort()
      );
      expect(profile.slots.scalp.options).toHaveLength(38);
      expect(profile.slots.facialHair.options).toHaveLength(18);
    }
    expect(catalog.outfits.fighter).toEqual({
      classRef: 'fighter',
      outfit: '16',
      maskUrl:
        '/models/synty/characters/outfit-customization/v1/masks/fighter-16.png',
      maskSha256:
        '64573ee074597ffd53f34a7d4e1f81537793298ac6fe08cfa14169b2b86b589c',
      defaultPrimaryColorSrgb: 0x49667e,
      defaultSecondaryColorSrgb: 0xd1a44c,
      meshNames: [
        'Chr_Torso_Male_16',
        'Chr_Hips_Male_16',
        'Chr_ArmUpperLeft_Male_16',
        'Chr_ArmUpperRight_Male_16',
        'Chr_ArmLowerLeft_Male_16',
        'Chr_ArmLowerRight_Male_16',
        'Chr_HandLeft_Male_16',
        'Chr_HandRight_Male_16',
        'Chr_LegLeft_Male_16',
        'Chr_LegRight_Male_16',
      ],
    });
    expect(Object.keys(catalog.outfits).sort()).toEqual([...classOrder].sort());
  });

  it('rejects an ambiguous none default and an incomplete aggregate before rendering source', async () => {
    const { projectCharacterCustomizationAuthority } = await generator();
    const { aggregate, manifests, outfits } = exactProviderAuthority();
    const invalidManifests = structuredClone(manifests);
    const human = invalidManifests.human as MutableProfileManifest;
    human.slots['facial-hair'].defaultSelection = {
      kind: 'style',
      styleRef: '',
    };
    expect(() =>
      projectCharacterCustomizationAuthority(
        aggregate,
        invalidManifests,
        outfits
      )
    ).toThrow(/defaultSelection|styleRef/);

    const incomplete = structuredClone(aggregate) as MutableAggregateManifest;
    delete incomplete.profiles.gnome;
    expect(() =>
      projectCharacterCustomizationAuthority(incomplete, manifests, outfits)
    ).toThrow(/profiles|gnome/);
  });

  it('generates one deterministic module pinned to exact merged provider bytes', async () => {
    const { generateCharacterCustomizationCatalog } = await generator();
    const root = mkdtempSync(join(tmpdir(), 'all-race-catalog-'));
    temporary.push(root);
    const first = join(root, 'first.ts');
    const second = join(root, 'second.ts');

    const firstReceipt = generateCharacterCustomizationCatalog({
      providerRoot: providerRoot!,
      outputPath: first,
    });
    const secondReceipt = generateCharacterCustomizationCatalog({
      providerRoot: providerRoot!,
      outputPath: second,
    });

    const authority = exactProviderAuthority();
    const catalog = (await generator()).projectCharacterCustomizationAuthority(
      authority.aggregate,
      authority.manifests,
      authority.outfits
    );
    const classOrder = (authority.outfits as { classOrder: string[] })
      .classOrder;
    const referenceCount = Object.values(catalog.profiles).reduce(
      (count, profile) =>
        count +
        Object.keys(profile.bodies).length * 2 +
        profile.slots.scalp.options.length * 2 +
        profile.slots.facialHair.options.length * 2,
      Object.keys(catalog.outfits).length
    );
    const fileDigest = (relative: string) =>
      createHash('sha256')
        .update(readFileSync(join(providerRoot!, relative)))
        .digest('hex');
    expect(firstReceipt).toEqual({
      providerCommit: execFileSync(
        'git',
        ['rev-parse', '--verify', 'HEAD^{commit}'],
        { cwd: providerRoot!, encoding: 'utf8' }
      ).trim(),
      aggregateManifestSha256: fileDigest(
        'harness/models/synty/characters/customization/manifest.json'
      ),
      outfitManifestSha256: fileDigest(
        'harness/models/synty/characters/outfit-customization/v1/manifest.json'
      ),
      profileCount: catalog.profileOrder.length,
      bodyCount: catalog.profileOrder.length * classOrder.length,
      accessoryCount: catalog.profileOrder.reduce(
        (count, raceRef) =>
          count +
          catalog.profiles[raceRef].slots.scalp.options.length +
          catalog.profiles[raceRef].slots.facialHair.options.length,
        0
      ),
      thumbnailCount: catalog.profileOrder.reduce(
        (count, raceRef) =>
          count +
          catalog.profiles[raceRef].slots.scalp.options.length +
          catalog.profiles[raceRef].slots.facialHair.options.length,
        0
      ),
      sourceAssetCount:
        referenceCount + 11 + catalog.profileOrder.length * classOrder.length,
    });
    expect(secondReceipt).toEqual(firstReceipt);
    expect(readFileSync(second)).toEqual(readFileSync(first));
    const source = readFileSync(first, 'utf8');
    expect(source).toContain('CHARACTER_CUSTOMIZATION_CATALOG');
    expect(source).toContain(firstReceipt.providerCommit);
    expect(source).toContain(firstReceipt.aggregateManifestSha256);
    expect(source).not.toMatch(/\/home\/|harness\/models\/|\.fbx|\.blend/i);
  });
});

describe('sanitized five-class provider projection', () => {
  async function generator() {
    return import('./generateCharacterCustomizationCatalog');
  }

  function record(value: unknown): Record<string, unknown> {
    return value as Record<string, unknown>;
  }

  it('projects all eight Bard declarations in normal CI', async () => {
    const { projectCharacterCustomizationAuthority } = await generator();
    const authority = authorityAt(preparedProviderRoot);
    const catalog = projectCharacterCustomizationAuthority(
      authority.aggregate,
      authority.manifests,
      authority.outfits
    );

    expect(Object.keys(catalog.outfits)).toEqual([
      'barbarian',
      'fighter',
      'monk',
      'rogue',
      'bard',
    ]);
    expect(catalog.outfits.bard.outfit).toBe('bard');
    expect(catalog.outfits.bard.meshNames).toHaveLength(10);
    expect(catalog.outfits.bard.meshNames.join(' ')).not.toMatch(
      /Hair|FacialHair|Head|Ear/i
    );
    for (const raceRef of catalog.profileOrder) {
      const bard = catalog.profiles[raceRef].bodies.bard;
      expect(bard.combination).toBe(`${raceRef}:bard`);
      expect(bard.fallbackUrl).toBe(
        `/models/synty/characters/customization/${raceRef}-v1/fallbacks/${raceRef}-bard-complete.glb`
      );
      expect(catalog.profiles[raceRef].slots.scalp.options).toHaveLength(38);
      expect(catalog.profiles[raceRef].slots.facialHair.options).toHaveLength(
        18
      );
    }
  });

  it('accepts a second added class through declarations alone', async () => {
    const { projectCharacterCustomizationAuthority } = await generator();
    const authority = structuredClone(authorityAt(preparedProviderRoot));
    const aggregate = record(authority.aggregate);
    const inventory = record(aggregate.inventory);
    inventory.bodyCount = 48;
    inventory.compatibilityCheckCount = 2688;
    inventory.profileRuntimeFileCount = 972;
    const aggregateProfiles = record(aggregate.profiles);

    for (const raceRef of aggregate.profileOrder as string[]) {
      const manifest = record(authority.manifests[raceRef]);
      const bodies = record(manifest.bodies);
      const wizard = structuredClone(record(bodies[`${raceRef}:bard`]));
      wizard.class = 'wizard';
      wizard.combination = `${raceRef}:wizard`;
      wizard.outfit = 'wizard';
      wizard.path = `bodies/${raceRef}-wizard-body.glb`;
      const fallback = record(wizard.fallback);
      fallback.path = `fallbacks/${raceRef}-wizard-complete.glb`;
      bodies[`${raceRef}:wizard`] = wizard;

      const aggregateProfile = record(aggregateProfiles[raceRef]);
      aggregateProfile.runtimeFileCount =
        Number(aggregateProfile.runtimeFileCount) + 2;
    }

    const outfitManifest = record(authority.outfits);
    (outfitManifest.classOrder as string[]).push('wizard');
    const outfitInventory = record(outfitManifest.inventory);
    outfitInventory.maskCount = 6;
    outfitInventory.runtimeFileCount = 7;
    const outfits = record(outfitManifest.outfits);
    const wizardOutfit = structuredClone(record(outfits.bard));
    wizardOutfit.classRef = 'wizard';
    wizardOutfit.outfit = 'wizard';
    wizardOutfit.mask =
      'characters/outfit-customization/v1/masks/wizard-wizard.png';
    outfits.wizard = wizardOutfit;

    const catalog = projectCharacterCustomizationAuthority(
      aggregate,
      authority.manifests,
      outfitManifest
    );
    expect(Object.keys(catalog.outfits)).toContain('wizard');
    for (const profile of Object.values(catalog.profiles)) {
      expect(profile.bodies.wizard).toMatchObject({
        classRef: 'wizard',
        outfit: 'wizard',
      });
    }
  });

  it.each([
    [
      'profile-local fallback scope',
      (authority: ReturnType<typeof authorityAt>) => {
        const elf = record(authority.manifests.elf);
        const bard = record(record(elf.bodies)['elf:bard']);
        record(bard.fallback).path = 'fallbacks/elf-rogue-complete.glb';
      },
      /fallback\.path/,
    ],
    [
      'body digest',
      (authority: ReturnType<typeof authorityAt>) => {
        const elf = record(authority.manifests.elf);
        record(record(elf.bodies)['elf:bard']).sha256 = 'A'.repeat(64);
      },
      /sha256/,
    ],
    [
      'outfit clothing role',
      (authority: ReturnType<typeof authorityAt>) => {
        const outfits = record(record(authority.outfits).outfits);
        (record(outfits.bard).meshNames as string[]).push('Chr_Head_Male_00');
      },
      /clothing only/,
    ],
    [
      'cross-profile outfit agreement',
      (authority: ReturnType<typeof authorityAt>) => {
        const elf = record(authority.manifests.elf);
        record(record(elf.bodies)['elf:bard']).outfit = '01';
      },
      /outfit differs/,
    ],
  ] as const)(
    'rejects malformed %s declarations',
    async (_label, mutate, error) => {
      const { projectCharacterCustomizationAuthority } = await generator();
      const authority = structuredClone(authorityAt(preparedProviderRoot));
      mutate(authority);
      expect(() =>
        projectCharacterCustomizationAuthority(
          authority.aggregate,
          authority.manifests,
          authority.outfits
        )
      ).toThrow(error);
    }
  );
});

describeRealPreparedProvider('optional real prepared-provider probe', () => {
  it('projects the private candidate with the same generic authority reader', async () => {
    const { projectCharacterCustomizationAuthority } =
      await import('./generateCharacterCustomizationCatalog');
    const authority = authorityAt(realPreparedProviderRoot!);
    const catalog = projectCharacterCustomizationAuthority(
      authority.aggregate,
      authority.manifests,
      authority.outfits
    );
    expect(Object.keys(catalog.outfits)).toContain('bard');
  });
});

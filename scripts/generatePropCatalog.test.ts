// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { format } from 'prettier';
import { afterEach, describe, expect, it } from 'vitest';
import { buildGeneratedPropCatalog as buildCatalog } from './generate-prop-catalog.mjs';
const TEST_PROVIDER = 'a'.repeat(40);
function buildGeneratedPropCatalog(
  options: Omit<Parameters<typeof buildCatalog>[0], 'providerCommit'> & {
    providerCommit?: string;
  }
) {
  return buildCatalog({
    ...options,
    providerCommit: options.providerCommit ?? TEST_PROVIDER,
  });
}

const roots: string[] = [];
const thumbnail = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=',
  'base64'
);
const thumbnailHash = createHash('sha256').update(thumbnail).digest('hex');
const selectedProps = {
  book: ['SM_Prop_Book_01', 'decor', 1, false, false],
  'book-stand': ['SM_Prop_Book_Stand_01', 'decor', 1, false, true],
  'candle-skull': ['SM_Prop_Candle_Skull_01', 'decor', 1, false, false],
  cauldron: ['SM_Prop_Cauldron_01', 'cover', 1, true, false],
  chandelier: ['SM_Prop_Candle_Chandelier_01', 'decor', 1, false, false],
  'statue-angel': ['SM_Prop_Statue_Angel_01', 'obstacle', 2, true, true],
} as const;

async function generatedModule(outputPath: string) {
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `const m = await import(${JSON.stringify(pathToFileURL(outputPath).href)}); console.log(JSON.stringify(m));`,
      ],
      { encoding: 'utf8' }
    )
  );
}

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'prop-catalog-'));
  roots.push(root);
  const providerRoot = join(root, 'assets');
  const outputPath = join(root, 'generatedPropCatalog.ts');
  const props = join(providerRoot, 'harness/models/synty/props');
  const catalogs = join(providerRoot, 'harness/catalogs');
  const runtimeRoot = join(root, 'web/public/models/synty');
  await mkdir(props, { recursive: true });
  await mkdir(catalogs, { recursive: true });
  await mkdir(join(runtimeRoot, 'props'), { recursive: true });
  await writeFile(join(props, 'plushie--skeleton-dog.glb'), 'promoted-glb');
  await writeFile(
    join(runtimeRoot, 'props/plushie--skeleton-dog.glb'),
    'promoted-glb'
  );
  await writeFile(join(props, 'SM_Prop_Barrel_01.glb'), 'promoted-glb');
  await writeFile(
    join(runtimeRoot, 'props/SM_Prop_Barrel_01.glb'),
    'promoted-glb'
  );
  await writeFile(
    join(catalogs, 'synty-props-web.json'),
    `${JSON.stringify(
      {
        schemaVersion: 1,
        generatedBy: 'build_prop_web_catalog@1.0.0',
        refs: {
          'dnd5e:props:barrel': {
            familyRef: 'dnd5e:props:barrel',
            displayName: 'Barrel',
            file: 'props/SM_Prop_Barrel_01.glb',
            sizeBytes: 12,
            sha256:
              'dbc666adb19aa053ab772b04dba60248d8a75462b2a50595e345c2d837a4aad0',
            role: 'cover',
            footprintHexes: 1,
            blocksMovement: true,
            blocksLoS: false,
          },
          'dnd5e:props:plushie:skeleton-dog': {
            familyRef: 'dnd5e:props:plushie',
            displayName: 'Skele Dog Plushie',
            file: 'props/plushie--skeleton-dog.glb',
            sizeBytes: 12,
            sha256:
              'dbc666adb19aa053ab772b04dba60248d8a75462b2a50595e345c2d837a4aad0',
            role: 'decor',
            footprintHexes: 1,
            blocksMovement: false,
            blocksLoS: false,
          },
        },
        familyDefaults: {
          'dnd5e:props:plushie': 'dnd5e:props:plushie:skeleton-dog',
        },
        paletteRefs: ['dnd5e:props:barrel', 'dnd5e:props:plushie:skeleton-dog'],
      },
      null,
      2
    )}\n`
  );
  const catalogPath = join(catalogs, 'synty-props-web.json');
  const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
  for (const [
    key,
    [name, role, footprintHexes, blocksMovement, blocksLoS],
  ] of Object.entries(selectedProps)) {
    const ref = `dnd5e:props:${key}`;
    const file = `props/${name}.glb`;
    catalog.refs[ref] = {
      ...catalog.refs['dnd5e:props:barrel'],
      familyRef: ref,
      displayName: key,
      file,
      role,
      footprintHexes,
      blocksMovement,
      blocksLoS,
    };
    catalog.paletteRefs.push(ref);
    await writeFile(
      join(providerRoot, 'harness/models/synty', file),
      'promoted-glb'
    );
    await writeFile(join(runtimeRoot, file), 'promoted-glb');
    for (const root of [
      join(providerRoot, 'harness/models/synty'),
      runtimeRoot,
    ]) {
      await mkdir(join(root, 'thumbnails/props'), { recursive: true });
      await writeFile(join(root, `thumbnails/props/${key}.png`), thumbnail);
    }
  }
  // A published but deliberately unselected custom-die recipe is not generic dressing.
  catalog.refs['dnd5e:props:d6'] = {
    ...catalog.refs['dnd5e:props:barrel'],
    familyRef: 'dnd5e:props:d6',
  };
  catalog.paletteRefs.push('dnd5e:props:d6');
  await writeFile(catalogPath, JSON.stringify(catalog));
  return { providerRoot, outputPath, runtimeRoot };
}

afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true }))
  );
});

describe('generate prop catalog', () => {
  it('projects selected generic recipes and first-run texture roster without enrolling dice or replacing curated entries', async () => {
    const paths = await fixture();
    const report = await buildGeneratedPropCatalog(paths);
    const generated = await generatedModule(paths.outputPath);
    expect(generated.GENERATED_PROP_PROVIDER).toEqual({
      commit: TEST_PROVIDER,
      catalogSha256: createHash('sha256')
        .update(
          await readFile(
            join(paths.providerRoot, 'harness/catalogs/synty-props-web.json')
          )
        )
        .digest('hex'),
    });
    expect(Object.keys(generated.GENERATED_PROVIDER_PROP_REFS ?? {})).toEqual(
      Object.keys(selectedProps)
        .map((key) => `dnd5e:props:${key}`)
        .sort()
    );
    for (const [
      key,
      [name, role, footprintHexes, blocksMovement, blocksLoS],
    ] of Object.entries(selectedProps)) {
      const ref = `dnd5e:props:${key}`;
      expect(generated.GENERATED_PROVIDER_PROP_REFS[ref]).toMatchObject({
        file: `props/${name}.glb`,
        role,
        footprintHexes,
        blocksMovement,
        blocksLoS,
        sha256: generated.GENERATED_PROP_MODEL_IDENTITIES[ref].glbSha256,
      });
      expect(report.textureRoster[ref]).toBe(`props/${name}.glb`);
      expect(generated.GENERATED_PROVIDER_PROP_REFS[ref].thumbnail).toEqual({
        url: `/models/synty/thumbnails/props/${key}.png?v=${thumbnailHash}`,
        sha256: thumbnailHash,
        sizeBytes: thumbnail.length,
        width: 1,
        height: 1,
      });
    }
    expect(
      generated.GENERATED_PROVIDER_PROP_REFS['dnd5e:props:d6']
    ).toBeUndefined();
    expect(
      generated.GENERATED_PROVIDER_PROP_REFS['dnd5e:props:barrel']
    ).toBeUndefined();
    expect(
      generated.GENERATED_PROP_MODEL_IDENTITIES['dnd5e:props:d6']
    ).toBeDefined();
    expect(report.textureRoster['dnd5e:props:d6']).toBeUndefined();
  });

  it('refuses an incomplete provider commit', async () => {
    await expect(
      buildGeneratedPropCatalog({
        ...(await fixture()),
        providerCommit: 'short',
      })
    ).rejects.toThrow(/provider commit/);
  });

  it('refuses a changed synchronized thumbnail or malformed provider PNG', async () => {
    const paths = await fixture();
    const relative = 'thumbnails/props/book.png';
    await writeFile(join(paths.runtimeRoot, relative), 'changed');
    await expect(buildGeneratedPropCatalog(paths)).rejects.toThrow(
      /thumbnail.*mismatch/
    );
    await writeFile(join(paths.runtimeRoot, relative), thumbnail);
    await writeFile(
      join(paths.providerRoot, 'harness/models/synty', relative),
      'not a PNG'
    );
    await expect(buildGeneratedPropCatalog(paths)).rejects.toThrow(
      /thumbnail.*PNG/
    );
  });

  it.each(['refs', 'paletteRefs'])(
    'refuses a selected prop missing from provider %s',
    async (field) => {
      const paths = await fixture();
      const file = join(
        paths.providerRoot,
        'harness/catalogs/synty-props-web.json'
      );
      const catalog = JSON.parse(await readFile(file, 'utf8'));
      if (field === 'refs') delete catalog.refs['dnd5e:props:cauldron'];
      else
        catalog.paletteRefs = catalog.paletteRefs.filter(
          (ref: string) => ref !== 'dnd5e:props:cauldron'
        );
      await writeFile(file, JSON.stringify(catalog));
      await expect(buildGeneratedPropCatalog(paths)).rejects.toThrow(
        /selected.*cauldron|cauldron.*selected/
      );
    }
  );

  it('generates deterministic formatted recipes and preserves exact family defaults', async () => {
    const { providerRoot, outputPath, runtimeRoot } = await fixture();
    await buildGeneratedPropCatalog({ providerRoot, outputPath, runtimeRoot });
    const first = await readFile(outputPath, 'utf8');
    await buildGeneratedPropCatalog({ providerRoot, outputPath, runtimeRoot });
    const second = await readFile(outputPath, 'utf8');

    expect(second).toBe(first);
    expect(first).toBe(
      await format(first, {
        parser: 'typescript',
        semi: true,
        trailingComma: 'es5',
        singleQuote: true,
        printWidth: 80,
        tabWidth: 2,
        useTabs: false,
        arrowParens: 'always',
        endOfLine: 'lf',
      })
    );
    expect(first).toContain('dnd5e:props:plushie:skeleton-dog');
    expect(first).toContain('dnd5e:props:plushie');
    expect(first).toContain('Skele Dog Plushie');
    expect(first).not.toMatch(/"dnd5e:props:barrel"\s*:/);
  });

  it('projects verified generic model identities without changing exact-ref palette ownership', async () => {
    const { providerRoot, outputPath, runtimeRoot } = await fixture();
    await buildGeneratedPropCatalog({ providerRoot, outputPath, runtimeRoot });
    const result = JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `const m = await import(${JSON.stringify(pathToFileURL(outputPath).href)}); console.log(JSON.stringify(m));`,
        ],
        { encoding: 'utf8' }
      )
    );
    expect(
      result.GENERATED_PROP_MODEL_IDENTITIES?.['dnd5e:props:barrel']
    ).toEqual({
      file: 'props/SM_Prop_Barrel_01.glb',
      glbSha256:
        'dbc666adb19aa053ab772b04dba60248d8a75462b2a50595e345c2d837a4aad0',
      sizeBytes: 12,
    });
    expect(Object.keys(result.GENERATED_EXACT_PROP_REFS)).toEqual([
      'dnd5e:props:plushie:skeleton-dog',
    ]);
    await writeFile(
      join(runtimeRoot, 'props/SM_Prop_Barrel_01.glb'),
      'changed'
    );
    await expect(
      buildGeneratedPropCatalog({ providerRoot, outputPath, runtimeRoot })
    ).rejects.toThrow(/synchronized.*mismatch/i);
  });

  it('binds the actually loaded legacy variant rather than replacing it with the provider default', async () => {
    const { providerRoot, outputPath, runtimeRoot } = await fixture();
    const path = join(providerRoot, 'harness/catalogs/synty-props-web.json');
    const catalog = JSON.parse(await readFile(path, 'utf8'));
    catalog.refs['dnd5e:props:candles'] = {
      ...catalog.refs['dnd5e:props:barrel'],
      familyRef: 'dnd5e:props:candles',
      file: 'props/SM_Prop_Candle_01.glb',
    };
    await writeFile(path, JSON.stringify(catalog));
    for (const file of [
      'props/SM_Prop_Candle_01.glb',
      'props/SM_Prop_Candles_01.glb',
    ]) {
      await writeFile(
        join(providerRoot, 'harness/models/synty', file),
        'promoted-glb'
      );
      await writeFile(join(runtimeRoot, file), 'promoted-glb');
    }
    await writeFile(
      join(providerRoot, 'harness/models/synty/props/manifest.json'),
      JSON.stringify({
        keys: {
          'dnd5e:props:candles': {
            pieces: [
              { file: 'props/SM_Prop_Candle_01.glb' },
              { file: 'props/SM_Prop_Candles_01.glb' },
            ],
          },
        },
      })
    );
    await writeFile(
      join(providerRoot, 'harness/catalogs/synty-complete-inventory.json'),
      JSON.stringify({
        files: [
          {
            path: 'props/SM_Prop_Candles_01.glb',
            size: 12,
            sha256: catalog.refs['dnd5e:props:barrel'].sha256,
          },
        ],
      })
    );
    await buildGeneratedPropCatalog({ providerRoot, outputPath, runtimeRoot });
    const result = JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `const m = await import(${JSON.stringify(pathToFileURL(outputPath).href)}); console.log(JSON.stringify(m));`,
        ],
        { encoding: 'utf8' }
      )
    );
    expect(
      result.GENERATED_PROP_MODEL_IDENTITIES['dnd5e:props:candles'].file
    ).toBe('props/SM_Prop_Candles_01.glb');
    await writeFile(join(runtimeRoot, 'props/SM_Prop_Candles_01.glb'), 'drift');
    await expect(
      buildGeneratedPropCatalog({ providerRoot, outputPath, runtimeRoot })
    ).rejects.toThrow(/synchronized.*mismatch/);
  });

  it('rejects a provider GLB that does not match provider size and hash', async () => {
    const { providerRoot, outputPath, runtimeRoot } = await fixture();
    await writeFile(
      join(
        providerRoot,
        'harness/models/synty/props/plushie--skeleton-dog.glb'
      ),
      'changed'
    );

    await expect(
      buildGeneratedPropCatalog({ providerRoot, outputPath, runtimeRoot })
    ).rejects.toThrow(/size.*mismatch|hash.*mismatch/i);
  });

  it('rejects a synchronized Web GLB that differs from the provider', async () => {
    const { providerRoot, outputPath, runtimeRoot } = await fixture();
    await writeFile(
      join(runtimeRoot, 'props/plushie--skeleton-dog.glb'),
      'different-web-bytes'
    );

    await expect(
      buildGeneratedPropCatalog({ providerRoot, outputPath, runtimeRoot })
    ).rejects.toThrow(
      /synchronized.*size.*mismatch|synchronized.*hash.*mismatch/i
    );
  });
});

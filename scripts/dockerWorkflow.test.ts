// @vitest-environment node
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  access,
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { writePropOwnerFixture } from './propOwnerFixtures';
import { withoutGitLocalEnvironment } from './testGitEnvironment';

const execFileAsync = promisify(execFile);
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const workflowPath = join(repoRoot, '.github', 'workflows', 'docker.yml');
const syncScript = join(repoRoot, 'scripts', 'sync-game-assets.sh');
const temporaryRoots: string[] = [];
const gitEnvironment = withoutGitLocalEnvironment(process.env);

type WorkflowStep = {
  readonly env?: Readonly<Record<string, unknown>>;
  readonly run?: unknown;
};

type DockerWorkflow = {
  readonly jobs?: {
    readonly build?: {
      readonly steps?: readonly WorkflowStep[];
    };
  };
};

async function temporaryRoot() {
  const root = await mkdtemp(join(tmpdir(), 'docker-runtime-assets-'));
  temporaryRoots.push(root);
  return root;
}

async function put(path: string, bytes: string | Buffer) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
}

async function exists(path: string) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function assetStepScript() {
  const workflow = parse(
    await readFile(workflowPath, 'utf8')
  ) as DockerWorkflow;
  const step = workflow.jobs?.build?.steps?.find(
    (candidate) => candidate.env && 'ASSETS_READ_TOKEN' in candidate.env
  );
  if (!step || typeof step.run !== 'string') {
    throw new Error('docker workflow has no executable private asset step');
  }
  return step.run;
}

async function makeFixture() {
  const root = await temporaryRoot();
  const providerRoot = join(root, 'provider');
  const webRoot = join(root, 'web');
  const fakeBin = join(root, 'bin');
  const syntyRoot = join(providerRoot, 'harness', 'models', 'synty');
  const customDiceRoot = join(providerRoot, 'harness', 'models', 'custom-dice');

  await put(join(syntyRoot, 'world-assets', 'crypt-wall.glb'), 'world-runtime');
  await put(join(syntyRoot, 'characters', 'keep.glb'), 'character-runtime');
  await put(join(syntyRoot, 'npcs', 'keep.glb'), 'npc-runtime');
  await writePropOwnerFixture(providerRoot);
  await put(join(syntyRoot, 'props', 'keep.glb'), 'prop-runtime');
  await put(join(syntyRoot, 'thumbnails/props/keep.png'), 'prop-thumbnail');
  await put(join(syntyRoot, 'source.blend'), 'private-source');
  await put(
    join(customDiceRoot, 'original-set', 'Original_D20_Source.glb'),
    'production-d20-runtime'
  );
  await put(
    join(customDiceRoot, 'dice-tray-presets.json'),
    JSON.stringify({
      schemaVersion: 1,
      presets: [
        {
          presetId: 'dice.original.carved.d20',
          model: { path: 'original-set/Original_D20_Source.glb' },
        },
      ],
    })
  );
  await put(join(customDiceRoot, 'evidence', 'review.txt'), 'private-review');

  await execFileAsync('git', ['init', '--quiet'], {
    cwd: providerRoot,
    env: gitEnvironment,
  });
  await execFileAsync('git', ['config', 'user.name', 'Asset Fixture'], {
    cwd: providerRoot,
    env: gitEnvironment,
  });
  await execFileAsync(
    'git',
    ['config', 'user.email', 'fixture@example.invalid'],
    { cwd: providerRoot, env: gitEnvironment }
  );
  await execFileAsync('git', ['add', '.'], {
    cwd: providerRoot,
    env: gitEnvironment,
  });
  await execFileAsync('git', ['commit', '--quiet', '-m', 'fixture'], {
    cwd: providerRoot,
    env: gitEnvironment,
  });

  const pin = (
    await execFileAsync('git', ['rev-parse', 'HEAD'], {
      cwd: providerRoot,
      env: gitEnvironment,
    })
  ).stdout.trim();
  await mkdir(join(webRoot, 'scripts'), { recursive: true });
  await writeFile(
    join(webRoot, 'scripts', 'sync-game-assets.sh'),
    await readFile(syncScript)
  );
  for (const name of [
    'asset-provider-pins.mjs',
    'generate-prop-catalog.mjs',
    'generate-item-thumbnail-catalog.mjs',
    'generate-world-material-catalog.mjs',
    'generate-world-asset-catalog.mjs',
    'world-material-catalog.mjs',
    'runtime-image-resources.mjs',
    'generate-ground-catalog.mjs',
  ])
    await writeFile(
      join(webRoot, 'scripts', name),
      await readFile(join(repoRoot, 'scripts', name))
    );
  await put(join(webRoot, 'package.json'), JSON.stringify({ type: 'module' }));
  await put(
    join(webRoot, 'src/rendering/worldAtlasCatalogSchema.mjs'),
    await readFile(join(repoRoot, 'src/rendering/worldAtlasCatalogSchema.mjs'))
  );
  await put(
    join(webRoot, 'src/rendering/groundCatalog.ts'),
    await readFile(join(repoRoot, 'src/rendering/groundCatalog.ts'))
  );
  await writeFile(
    join(webRoot, '.prettierrc'),
    await readFile(join(repoRoot, '.prettierrc'))
  );
  await symlink(
    join(repoRoot, 'node_modules'),
    join(webRoot, 'node_modules'),
    'dir'
  );
  for (const file of [
    'propManifest.ts',
    'propPaletteSelections.ts',
    'generatedPropCatalog.ts',
  ]) {
    const relative = join('src/components/hex-grid', file);
    await put(
      join(webRoot, relative),
      await readFile(join(repoRoot, relative))
    );
  }
  await execFileAsync(
    process.execPath,
    [
      join(webRoot, 'scripts/generate-prop-catalog.mjs'),
      '--provider-root',
      providerRoot,
      '--runtime-root',
      syntyRoot,
      '--output',
      join(webRoot, 'src/components/hex-grid/generatedPropCatalog.ts'),
    ],
    { env: gitEnvironment }
  );
  for (const [file, key] of [
    ['characterCustomizationCatalog.ts', 'providerCommit'],
    ['npcAppearanceCatalog.ts', 'commit'],
    ['worldAssetCatalog.ts', 'commit'],
  ])
    await put(
      join(webRoot, 'src/generated', file),
      `export const PROVIDER = {\n  ${key}: '${pin}',\n};\n`
    );
  await execFileAsync(
    process.execPath,
    [
      join(webRoot, 'scripts/generate-world-material-catalog.mjs'),
      '--provider-root',
      providerRoot,
      '--output',
      join(webRoot, 'src/generated/worldMaterialCatalog.ts'),
    ],
    { env: gitEnvironment }
  );
  // Items have their own later pin, distinct from every owner above. The
  // production fetch list must include it even after provider HEAD moves on.
  const hash = (bytes: Buffer | string) =>
    createHash('sha256').update(bytes).digest('hex');
  const itemRef = 'dnd5e:item:spear';
  const itemFile = `thumbnails/items/${hash(itemRef)}.png`;
  const itemBytes = Buffer.alloc(24);
  Buffer.from('89504e470d0a1a0a', 'hex').copy(itemBytes);
  itemBytes.writeUInt32BE(512, 16);
  itemBytes.writeUInt32BE(512, 20);
  const itemModel = 'fixture-weapon';
  const itemManifest = JSON.stringify({
    items: {
      [itemRef]: { path: 'weapons/spear.glb', sha256: hash(itemModel) },
    },
  });
  const itemCatalog = {
    schemaVersion: 2,
    generatedBy: 'item-thumbnails@2.0.0',
    sourceManifestSha256: hash(itemManifest),
    renderer: {
      id: 'item-thumbnail-v2',
      sourceSha256: 'a'.repeat(64),
      threeVersion: '0.181.2',
    },
    items: {
      [itemRef]: {
        modelFile: 'weapons/spear.glb',
        modelSha256: hash(itemModel),
        thumbnail: {
          file: itemFile,
          sha256: hash(itemBytes),
          sizeBytes: itemBytes.length,
          width: 512,
          height: 512,
        },
      },
    },
  };
  await put(join(syntyRoot, 'weapons/spear.glb'), itemModel);
  await put(join(syntyRoot, 'weapons/manifest.json'), itemManifest);
  await put(join(syntyRoot, itemFile), itemBytes);
  await put(
    join(providerRoot, 'harness/catalogs/synty-item-thumbnails.json'),
    JSON.stringify(itemCatalog)
  );
  await execFileAsync('git', ['add', '.'], {
    cwd: providerRoot,
    env: gitEnvironment,
  });
  await execFileAsync('git', ['commit', '--quiet', '-m', 'item publication'], {
    cwd: providerRoot,
    env: gitEnvironment,
  });
  await execFileAsync(
    process.execPath,
    [
      join(webRoot, 'scripts/generate-item-thumbnail-catalog.mjs'),
      '--provider-root',
      providerRoot,
      '--output',
      join(webRoot, 'src/generated/itemThumbnailCatalog.ts'),
    ],
    { env: gitEnvironment }
  );

  // Ground owns a third distinct pin: packaging must fetch it independently.
  const groundBytes = PNG.sync.write({
    width: 1,
    height: 1,
    data: Buffer.from([80, 120, 30, 255]),
  });
  const groundFile = `ground/images/${hash(groundBytes)}.png`;
  const groundCatalog = {
    schemaVersion: 1,
    styles: [
      {
        ref: 'dnd5e:ground:test:grass',
        displayName: 'Grass',
        diffuse: groundFile,
        sha256: hash(groundBytes),
        width: 1,
        height: 1,
        worldUnitsPerRepeat: 6,
      },
    ],
  };
  await put(join(syntyRoot, groundFile), groundBytes);
  await put(
    join(syntyRoot, 'ground/manifest.json'),
    JSON.stringify(groundCatalog)
  );
  await execFileAsync('git', ['add', '.'], {
    cwd: providerRoot,
    env: gitEnvironment,
  });
  await execFileAsync(
    'git',
    ['commit', '--quiet', '-m', 'ground publication'],
    { cwd: providerRoot, env: gitEnvironment }
  );
  await execFileAsync(
    join(webRoot, 'node_modules/.bin/tsx'),
    [
      join(webRoot, 'scripts/generate-ground-catalog.mjs'),
      '--provider-root',
      providerRoot,
      '--output',
      join(webRoot, 'src/generated/groundCatalogProvider.ts'),
    ],
    { env: gitEnvironment }
  );
  const laterGround = PNG.sync.write({
    width: 1,
    height: 1,
    data: Buffer.from([200, 120, 30, 255]),
  });
  const laterGroundFile = `ground/images/${hash(laterGround)}.png`;
  await rm(join(syntyRoot, groundFile));
  await put(join(syntyRoot, laterGroundFile), laterGround);
  groundCatalog.styles[0].diffuse = laterGroundFile;
  groundCatalog.styles[0].sha256 = hash(laterGround);
  await put(
    join(syntyRoot, 'ground/manifest.json'),
    JSON.stringify(groundCatalog)
  );

  // The shallow clone starts at a later HEAD. Only the workflow's explicit
  // fetch makes the old pins available, and the material pin owns ABSENCE.
  await put(
    join(syntyRoot, 'world-assets', 'crypt-wall.glb'),
    'later-head-world'
  );
  await put(join(syntyRoot, 'world-materials', 'future.png'), 'not-in-the-pin');
  const laterItem = Buffer.concat([
    itemBytes,
    Buffer.from('later publication'),
  ]);
  await put(join(syntyRoot, itemFile), laterItem);
  itemCatalog.items[itemRef].thumbnail.sha256 = hash(laterItem);
  itemCatalog.items[itemRef].thumbnail.sizeBytes = laterItem.length;
  await put(
    join(providerRoot, 'harness/catalogs/synty-item-thumbnails.json'),
    JSON.stringify(itemCatalog)
  );
  await execFileAsync('git', ['add', '.'], {
    cwd: providerRoot,
    env: gitEnvironment,
  });
  await execFileAsync(
    'git',
    ['commit', '--quiet', '-m', 'later provider HEAD'],
    { cwd: providerRoot, env: gitEnvironment }
  );

  const realGit = (
    await execFileAsync('sh', ['-c', 'command -v git'])
  ).stdout.trim();
  const fakeGit = join(fakeBin, 'git');
  await put(
    fakeGit,
    `#!/bin/sh
if [ "$1" = "clone" ]; then
  for destination do :; done
  exec "$REAL_GIT" clone --quiet --no-hardlinks --depth 1 "file://$FIXTURE_PROVIDER" "$destination"
fi
exec "$REAL_GIT" "$@"
`
  );
  await chmod(fakeGit, 0o755);

  return {
    providerRoot,
    webRoot,
    itemFile,
    itemBytes,
    groundFile,
    groundBytes,
    laterGroundFile,
    env: {
      ...gitEnvironment,
      ASSETS_READ_TOKEN: 'fixture-token',
      FIXTURE_PROVIDER: providerRoot,
      GITHUB_WORKSPACE: webRoot,
      PATH: `${fakeBin}:${process.env.PATH}`,
      REAL_GIT: realGit,
    },
  };
}

async function runAssetStep(
  script: string,
  fixture: Awaited<ReturnType<typeof makeFixture>>,
  token: string
) {
  return execFileAsync('sh', ['-c', script], {
    cwd: fixture.webRoot,
    env: { ...fixture.env, ASSETS_READ_TOKEN: token },
  });
}

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((root) =>
      rm(root, {
        force: true,
        recursive: true,
      })
    )
  );
});

describe('production Docker private runtime packaging', () => {
  it('checks generated pins independently of the calling directory and its ignore rules', async () => {
    const fixture = await makeFixture();
    // The end-to-end workflow is exercised below. This check must start cold:
    // pre-running that workflow repeats every sync/validation without testing
    // the calling-directory contract and hides a dependency on warmed assets.
    const metadata = await readFile(
      join(fixture.webRoot, 'src/generated/groundCatalogProvider.ts')
    );
    const outside = dirname(fixture.webRoot);
    expect(await exists(join(fixture.webRoot, 'public/models'))).toBe(false);
    await put(join(outside, '.prettierignore'), 'web/**\n');
    await execFileAsync(
      'sh',
      [
        join(fixture.webRoot, 'scripts/sync-game-assets.sh'),
        '--pinned-runtime',
      ],
      {
        cwd: outside,
        env: {
          ...gitEnvironment,
          RPG_GAME_ASSETS_PATH: fixture.providerRoot,
          RPG_WEB_ROOT: fixture.webRoot,
          ASSETS_SYNC_SKIP_UPDATE: '1',
        },
      }
    );
    expect(
      await readFile(
        join(fixture.webRoot, 'src/generated/groundCatalogProvider.ts')
      )
    ).toEqual(metadata);
    expect(
      await readFile(
        join(fixture.webRoot, 'public/models/synty', fixture.groundFile)
      )
    ).toEqual(fixture.groundBytes);
  });
  it('fails instead of building without the required provider secret', async () => {
    const script = await assetStepScript();
    const fixture = await makeFixture();

    await expect(runAssetStep(script, fixture, '')).rejects.toMatchObject({
      code: expect.any(Number),
    });
    expect(
      await exists(
        join(fixture.webRoot, 'public', 'models', 'synty', 'world-assets')
      )
    ).toBe(false);
  });

  it('executes the workflow step to package both approved roots and the production d20 only from runtime material', async () => {
    const script = await assetStepScript();
    const fixture = await makeFixture();

    await runAssetStep(script, fixture, 'fixture-token');
    expect(
      await readFile(
        join(fixture.webRoot, 'public/models/synty', fixture.groundFile)
      )
    ).toEqual(fixture.groundBytes);
    expect(
      await exists(
        join(fixture.webRoot, 'public/models/synty', fixture.laterGroundFile)
      )
    ).toBe(false);
    expect(
      await readFile(
        join(fixture.webRoot, 'public/models/synty', fixture.itemFile)
      )
    ).toEqual(fixture.itemBytes);

    await expect(
      readFile(
        join(
          fixture.webRoot,
          'public',
          'models',
          'synty',
          'world-assets',
          'crypt-wall.glb'
        ),
        'utf8'
      )
    ).resolves.toBe('world-runtime');
    expect(
      await exists(
        join(fixture.webRoot, 'public/models/synty/world-materials/future.png')
      )
    ).toBe(false);
    expect(
      await readFile(
        join(fixture.webRoot, 'src/generated/worldMaterialCatalog.ts'),
        'utf8'
      )
    ).toContain('catalogSha256: null');
    await expect(
      readFile(
        join(
          fixture.webRoot,
          'public',
          'models',
          'custom-dice',
          'dice-tray-presets.json'
        ),
        'utf8'
      ).then(JSON.parse)
    ).resolves.toMatchObject({
      presets: [
        {
          presetId: 'dice.original.carved.d20',
          model: { path: 'original-set/Original_D20_Source.glb' },
        },
      ],
    });
    await expect(
      readFile(
        join(
          fixture.webRoot,
          'public',
          'models',
          'custom-dice',
          'original-set',
          'Original_D20_Source.glb'
        ),
        'utf8'
      )
    ).resolves.toBe('production-d20-runtime');
    expect(
      await exists(
        join(fixture.webRoot, 'public', 'models', 'synty', 'source.blend')
      )
    ).toBe(false);
    expect(
      await exists(
        join(
          fixture.webRoot,
          'public',
          'models',
          'custom-dice',
          'evidence',
          'review.txt'
        )
      )
    ).toBe(false);
  });
});

// @vitest-environment node
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWorldMaterialCatalogModule } from './generate-world-material-catalog.mjs';
import { stageWorldMaterialPreview } from './stage-world-material-preview.mjs';
import { readWorldMaterialCatalog } from './world-material-catalog.mjs';
import { worldAtlasFixture } from './worldAtlasCatalog.testFixtures';

const roots: string[] = [];
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'world-atlas-reader-'));
  roots.push(root);
  return worldAtlasFixture(root);
}
type Fixture = ReturnType<typeof fixture>;
function readV3(f: Fixture) {
  const result = readWorldMaterialCatalog(f);
  if (result.schemaVersion !== 3) throw Error('Expected schema3 projection');
  return result;
}
afterEach(() =>
  roots
    .splice(0)
    .forEach((root) => rmSync(root, { recursive: true, force: true }))
);

describe('shared authored-UV material catalog', () => {
  it('retains literal GLTF material names instead of treating them as identifiers', () => {
    const f = fixture();
    f.binding.surfaces[0].material = 'Source Look - Wood (A)';
    f.save();
    expect(readV3(f).bindings[0].surfaces[0].material).toBe(
      'Source Look - Wood (A)'
    );
    for (const invalid of ['', '   ', 'Wood\u0000Trim', 'Wood\nTrim']) {
      f.binding.surfaces[0].material = invalid;
      f.save();
      expect(() => readV3(f)).toThrow();
    }
  });

  it('retains masonry and exposes the atlas collection and exact bound scope from one catalog', () => {
    const f = fixture();
    const result = readV3(f);
    expect(result.schemaVersion).toBe(3);
    expect(result.materials.map((m) => m.ref)).toEqual([f.masonry.ref]);
    expect(result.materials[0].normalScale).toEqual([1, 1]);
    expect(result.atlasMaterials).toEqual([
      {
        ref: f.atlas.ref,
        displayName: '01_A',
        family: 'main-atlas',
        mapping: 'authored-uv',
        normal: null,
        emissive: null,
        baseColor: {
          url: `/models/synty/${f.atlas.baseColor.file}?v=${f.atlas.baseColor.sha256}`,
          sha256: f.atlas.baseColor.sha256,
          sizeBytes: f.atlas.baseColor.sizeBytes,
          width: 2,
          height: 2,
        },
      },
    ]);
    expect(result.collections).toEqual([f.collection]);
    expect(result.bindings).toEqual([f.binding]);
    expect(JSON.stringify(result)).not.toContain(f.root);
  });

  it('reads schema4 channel bindings without discarding the existing atlas/material views', async () => {
    const f = fixture();
    const channels = [
      {
        assetRef: f.binding.assetRef,
        representation: 'model',
        glbSha256: f.binding.glbSha256,
        targets: [
          {
            id: 'body',
            label: 'Body',
            selectors: [{ node: 'Body', material: 'Paint' }],
            normal: { kind: 'absent' },
            emissive: { kind: 'fixed' },
          },
        ],
      },
    ];
    Object.assign(f.document, { schemaVersion: 4, channelBindings: channels });
    f.save();
    const result = readWorldMaterialCatalog(f);
    expect(result.schemaVersion).toBe(4);
    if (result.schemaVersion !== 4) throw Error('Expected schema4');
    expect(result.channelBindings).toEqual(channels);
    const generated = renderWorldMaterialCatalogModule({
      commit: 'a'.repeat(40),
      catalog: result,
    });
    const js = ts.transpileModule(generated, {
      compilerOptions: { module: ts.ModuleKind.ESNext },
    }).outputText;
    const module = await import(
      'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
    );
    expect(module.GENERATED_WORLD_CHANNEL_BINDINGS).toEqual(channels);
    expect(result.bindings).toEqual([f.binding]);
    expect(result.materials.map((row) => row.ref)).toEqual([f.masonry.ref]);
    expect(result.atlasMaterials.map((row) => row.ref)).toEqual([f.atlas.ref]);
    Object.assign(f.document, { schemaVersion: 3 });
    f.save();
    expect(() => readWorldMaterialCatalog(f)).toThrow(/fields/);
  });

  it('does not discard a valid atlas choice merely because no collection recommends it', () => {
    const f = fixture();
    const uncurated = { ...f.atlas, ref: 'dnd5e:material:test:other_atlas' };
    f.document.materials.push(uncurated);
    f.save();
    expect(readV3(f).atlasMaterials.map((m) => m.ref)).toContain(uncurated.ref);
    expect(readV3(f).collections).toEqual([f.collection]);
  });

  it('verifies atlas image bytes through the same resource boundary as masonry', () => {
    const f = fixture();
    const image = join(f.modelRoot, f.atlas.baseColor.file);
    const bytes = Buffer.from(readFileSync(image));
    bytes[bytes.length - 5] ^= 0xff;
    writeFileSync(image, bytes);
    expect(() => readWorldMaterialCatalog(f)).toThrow(/hash|digest|PNG/i);
  });

  it('generates all typed views under the same source digest without losing atlas records', async () => {
    const f = fixture(),
      catalog = readV3(f);
    const source = renderWorldMaterialCatalogModule({
      commit: 'a'.repeat(40),
      catalog,
    });
    const js = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext },
    }).outputText;
    const module = await import(
      'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
    );
    expect(module.GENERATED_WORLD_MATERIALS).toEqual(catalog.materials);
    expect(module.GENERATED_WORLD_ATLAS_MATERIALS).toEqual(
      catalog.atlasMaterials
    );
    expect(module.GENERATED_WORLD_MATERIAL_COLLECTIONS).toEqual(
      catalog.collections
    );
    expect(module.GENERATED_WORLD_ATLAS_BINDINGS).toEqual(catalog.bindings);
    expect(module.GENERATED_WORLD_MATERIAL_PROVIDER.catalogSha256).toBe(
      catalog.catalogSha256
    );
  });

  it.each([3, 4])(
    'stages schema%s metadata and refuses stale geometry without replacing the prior preview',
    (version) => {
      const f = fixture();
      const outputRoot = join(f.root, 'world-material-preview'),
        worldCatalogPath = join(f.root, 'world.json');
      const bytes = Buffer.from('hash-bound model fixture');
      const sha = createHash('sha256').update(bytes).digest('hex');
      const file = 'world-assets/env/test/house_wall_05.glb';
      mkdirSync(dirname(join(f.modelRoot, file)), { recursive: true });
      writeFileSync(join(f.modelRoot, file), bytes);
      f.binding.glbSha256 = sha;
      f.binding.surfaces[0].material = 'Source Look - Wood (A)';
      const channels = [
        {
          assetRef: f.binding.assetRef,
          representation: 'model',
          glbSha256: sha,
          targets: [
            {
              id: 'body',
              label: 'Body',
              selectors: [{ node: 'Body', material: 'Paint' }],
              normal: { kind: 'fixed' },
              emissive: { kind: 'absent' },
            },
          ],
        },
      ];
      if (version === 4)
        Object.assign(f.document, {
          schemaVersion: 4,
          channelBindings: channels,
        });
      f.save();
      const asset = {
        ref: f.binding.assetRef,
        glbSha256: sha,
        file,
        sizeBytes: bytes.length,
      };
      writeFileSync(
        worldCatalogPath,
        JSON.stringify({ schemaVersion: 1, assets: [asset] })
      );
      const assets = {
        [asset.ref]: { ...asset, url: `/models/synty/${file}` },
      };
      const input = {
        ...f,
        worldCatalogPath,
        runtimeRoot: f.modelRoot,
        outputRoot,
        assets,
      };
      stageWorldMaterialPreview(input);
      const saved = readFileSync(join(outputRoot, 'catalog.json'), 'utf8');
      const catalog = JSON.parse(saved);
      if (version === 4) expect(catalog.channelBindings).toEqual(channels);
      else expect(catalog.channelBindings).toBeUndefined();
      expect(catalog.atlas.bindings).toEqual([f.binding]);
      expect(catalog.atlas.collections).toEqual([f.collection]);
      if (version === 4) {
        const npcRef = 'dnd5e:npcs:test:body';
        const standing = Buffer.from('standing model fixture'),
          downed = Buffer.from('downed model fixture');
        const standingSha256 = createHash('sha256')
          .update(standing)
          .digest('hex');
        const downedSha256 = createHash('sha256').update(downed).digest('hex');
        mkdirSync(join(f.modelRoot, 'npcs'), { recursive: true });
        writeFileSync(join(f.modelRoot, 'npcs/standing.glb'), standing);
        writeFileSync(join(f.modelRoot, 'npcs/downed.glb'), downed);
        const npcAssets = {
          [npcRef]: {
            standingUrl: '/models/synty/npcs/standing.glb',
            standingSha256,
            downedUrl: '/models/synty/npcs/downed.glb',
            downedSha256,
          },
        };
        Object.assign(f.document, {
          channelBindings: [
            ...channels,
            {
              ...structuredClone(channels[0]),
              assetRef: npcRef,
              representation: 'standing',
              glbSha256: standingSha256,
            },
            {
              ...structuredClone(channels[0]),
              assetRef: npcRef,
              representation: 'downed',
              glbSha256: downedSha256,
            },
          ],
        });
        f.save();
        stageWorldMaterialPreview({ ...input, npcAssets });
        const preserved = readFileSync(
          join(outputRoot, 'catalog.json'),
          'utf8'
        );
        expect(JSON.parse(preserved).channelBindings).toHaveLength(3);
        writeFileSync(join(f.modelRoot, 'npcs/downed.glb'), 'changed');
        expect(() =>
          stageWorldMaterialPreview({ ...input, npcAssets })
        ).toThrow(/channel|geometry/i);
        expect(readFileSync(join(outputRoot, 'catalog.json'), 'utf8')).toBe(
          preserved
        );
        Object.assign(f.document, { channelBindings: channels });
        f.save();
        stageWorldMaterialPreview(input);
      }
      expect(catalog.atlas.materials[0].baseColor.url).toBe(
        `/world-material-preview/images/${f.atlas.baseColor.sha256}.png?v=${f.atlas.baseColor.sha256}`
      );
      expect(
        existsSync(
          join(outputRoot, 'images', `${f.atlas.baseColor.sha256}.png`)
        )
      ).toBe(true);
      f.binding.glbSha256 = 'd'.repeat(64);
      f.save();
      expect(() => stageWorldMaterialPreview(input)).toThrow(
        /geometry|binding/i
      );
      expect(readFileSync(join(outputRoot, 'catalog.json'), 'utf8')).toBe(
        saved
      );
    }
  );

  it.each([
    'dnd5e:props:barrel',
    'dnd5e:props:plushie:skeleton-dog',
    'dnd5e:props:candles',
  ])(
    'stages existing prop geometry %s without pretending it is a normalized world asset',
    (ref) => {
      const f = fixture();
      const bytes = Buffer.from('legacy calibrated model');
      const sha = createHash('sha256').update(bytes).digest('hex');
      const file = 'props/legacy.glb';
      mkdirSync(join(f.modelRoot, 'props'));
      writeFileSync(join(f.modelRoot, file), bytes);
      f.binding.assetRef = ref;
      f.binding.glbSha256 = sha;
      f.save();
      const worldCatalogPath = join(f.root, 'world.json');
      const propCatalogPath = join(f.root, 'props.json');
      writeFileSync(
        worldCatalogPath,
        JSON.stringify({ schemaVersion: 1, assets: [] })
      );
      writeFileSync(
        propCatalogPath,
        JSON.stringify({
          schemaVersion: 1,
          refs: {
            [ref]: {
              file: ref.endsWith(':candles') ? 'props/default.glb' : file,
              sha256: sha,
              sizeBytes: bytes.length,
            },
          },
        })
      );
      writeFileSync(
        join(f.modelRoot, 'props/manifest.json'),
        JSON.stringify({ keys: { [ref]: { pieces: [{ file }] } } })
      );
      const input = {
        ...f,
        worldCatalogPath,
        propCatalogPath,
        runtimeRoot: f.modelRoot,
        outputRoot: join(f.root, 'world-material-preview'),
        assets: {},
        propAssets: {
          [ref]: { file, glbSha256: sha, sizeBytes: bytes.length },
        },
      };
      stageWorldMaterialPreview(input);
      const saved = readFileSync(
        join(input.outputRoot, 'catalog.json'),
        'utf8'
      );
      expect(JSON.parse(saved).atlas.bindings).toEqual([f.binding]);
      if (ref.endsWith(':candles')) {
        writeFileSync(
          join(f.modelRoot, 'props/manifest.json'),
          JSON.stringify({ keys: {} })
        );
        expect(() => stageWorldMaterialPreview(input)).toThrow(
          /declared prop member/
        );
        writeFileSync(
          join(f.modelRoot, 'props/manifest.json'),
          JSON.stringify({ keys: { [ref]: { pieces: [{ file }] } } })
        );
      }
      expect(() =>
        stageWorldMaterialPreview({ ...input, propAssets: {} })
      ).toThrow(/geometry/i);
      writeFileSync(join(f.modelRoot, file), 'drift');
      expect(() => stageWorldMaterialPreview(input)).toThrow(/GLB differs/i);
      expect(readFileSync(join(input.outputRoot, 'catalog.json'), 'utf8')).toBe(
        saved
      );
    }
  );

  const malformed: [string, (f: Fixture) => void][] = [
    [
      'incomplete v3 envelope',
      (f) => {
        Reflect.deleteProperty(f.document, 'bindings');
      },
    ],
    [
      'v3 data labeled v1',
      (f) => {
        f.document.schemaVersion = 1;
      },
    ],
    [
      'unknown version',
      (f) => {
        f.document.schemaVersion = 4;
      },
    ],
    [
      'unknown atlas field',
      (f) => {
        Object.assign(f.atlas, { localSource: '/tmp/pixels' });
      },
    ],
    [
      'wrong mapping',
      (f) => {
        f.atlas.mapping = 'wall-distance';
      },
    ],
    [
      'manufactured normal',
      (f) => {
        Object.assign(f.atlas, { normal: f.masonry.normal });
      },
    ],
    [
      'implicit absent emissive',
      (f) => {
        Reflect.deleteProperty(f.atlas, 'emissive');
      },
    ],
    [
      'duplicate material',
      (f) => {
        f.document.materials.push({ ...f.atlas });
      },
    ],
    [
      'empty collections',
      (f) => {
        f.document.collections = [];
      },
    ],
    [
      'empty bindings',
      (f) => {
        f.document.bindings = [];
      },
    ],
    [
      'empty recommendation',
      (f) => {
        f.binding.surfaces[0].suggestedCollections = [];
      },
    ],
    [
      'duplicate collection',
      (f) => {
        f.document.collections.push({ ...f.collection });
      },
    ],
    [
      'dangling material',
      (f) => {
        f.collection.materials = ['dnd5e:material:test:absent'];
      },
    ],
    [
      'masonry in atlas collection',
      (f) => {
        f.collection.materials = [f.masonry.ref];
      },
    ],
    [
      'duplicate collection member',
      (f) => {
        f.collection.materials.push(f.atlas.ref);
      },
    ],
    [
      'duplicate asset binding',
      (f) => {
        f.document.bindings.push(structuredClone(f.binding));
      },
    ],
    [
      'invalid asset identity',
      (f) => {
        f.binding.assetRef = 'https://example.test/model';
      },
    ],
    [
      'malformed model hash',
      (f) => {
        f.binding.glbSha256 = 'old';
      },
    ],
    [
      'empty target list',
      (f) => {
        f.binding.surfaces = [];
      },
    ],
    [
      'duplicate surface id',
      (f) => {
        f.binding.surfaces.push({ ...f.binding.surfaces[0], node: 'Other' });
      },
    ],
    [
      'overlapping material targets',
      (f) => {
        f.binding.surfaces.push({ ...f.binding.surfaces[0], id: 'other' });
      },
    ],
    [
      'empty node',
      (f) => {
        f.binding.surfaces[0].node = '';
      },
    ],
    [
      'ambiguous padded material',
      (f) => {
        f.binding.surfaces[0].material = ' Atlas ';
      },
    ],
    [
      'invalid UV channel',
      (f) => {
        f.binding.surfaces[0].texCoord = 4;
      },
    ],
    [
      'noninteger UV channel',
      (f) => {
        f.binding.surfaces[0].texCoord = 0.5;
      },
    ],
    [
      'bad default-image hash',
      (f) => {
        f.binding.surfaces[0].defaultBaseColorSha256 = 'bad';
      },
    ],
    [
      'unknown sampler field',
      (f) => {
        Object.assign(f.binding.surfaces[0].sampler, { guessed: true });
      },
    ],
    [
      'bad wrapping',
      (f) => {
        f.binding.surfaces[0].sampler.wrapS = 0;
      },
    ],
    [
      'bad magnification filter',
      (f) => {
        f.binding.surfaces[0].sampler.magFilter = 9984;
      },
    ],
    [
      'dangling recommendation',
      (f) => {
        f.binding.surfaces[0].suggestedCollections = [
          'dnd5e:material-collection:test:missing',
        ];
      },
    ],
    [
      'duplicate recommendation',
      (f) => {
        f.binding.surfaces[0].suggestedCollections.push(f.collection.ref);
      },
    ],
  ];
  it.each(malformed)(
    'refuses %s without dropping the offending row',
    (_, mutate) => {
      const f = fixture();
      mutate(f);
      f.save();
      expect(() => readWorldMaterialCatalog(f)).toThrow(
        /World material catalog:/
      );
    }
  );
});

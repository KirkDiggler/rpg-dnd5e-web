// @vitest-environment node
import ts from 'typescript';
import { expect, it } from 'vitest';
import { renderWorldMaterialCatalogModule } from './generate-world-material-catalog.mjs';

it('generates a complete ordinary pinned module when a texture library exceeds the subprocess default buffer', async () => {
  const count = 1800;
  const materials = Array.from({ length: count }, (_, i) => ({
    ref: `dnd5e:material:test:color_${i}`,
    displayName: `Source pack texture candidate ${i} with a named palette variant`,
    family: 'source-color',
    mapping: 'authored-uv',
    normal: null,
    emissive: null,
    baseColor: {
      url: `/models/synty/world-materials/images/${'b'.repeat(64)}.png?v=${'b'.repeat(64)}`,
      sha256: 'b'.repeat(64),
      sizeBytes: 4,
      width: 1,
      height: 1,
    },
  }));
  const source = renderWorldMaterialCatalogModule({
    commit: 'a'.repeat(40),
    catalog: {
      catalogSha256: 'c'.repeat(64),
      materials: [],
      atlasMaterials: materials,
      bindings: [],
      collections: [],
      channelBindings: [],
    },
  });
  expect(Buffer.byteLength(source)).toBeGreaterThan(1024 * 1024);
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext },
  }).outputText;
  const generated = await import(
    'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
  );
  expect(generated.GENERATED_WORLD_ATLAS_MATERIALS).toEqual(materials);
  expect(generated.GENERATED_WORLD_MATERIAL_PROVIDER.commit).toBe(
    'a'.repeat(40)
  );
  expect(source).not.toContain('world-material-preview');
});

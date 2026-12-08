// @vitest-environment node
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { assetProviderPins } from './asset-provider-pins.mjs';
const roots: string[] = [];
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'provider-pins-'));
  roots.push(root);
  const generated = join(root, 'src/generated');
  mkdirSync(generated, { recursive: true });
  for (const [file, key, pin] of [
    ['characterCustomizationCatalog.ts', 'providerCommit', 'a'],
    ['npcAppearanceCatalog.ts', 'commit', 'b'],
    ['worldAssetCatalog.ts', 'commit', 'c'],
    ['worldMaterialCatalog.ts', 'commit', 'c'],
    ['itemThumbnailCatalog.ts', 'commit', 'd'],
    ['groundCatalogProvider.ts', 'commit', 'e'],
  ])
    writeFileSync(
      join(generated, file),
      `export const PROVIDER = {\n  ${key}: '${pin.repeat(40)}',\n};\n`
    );
  const props = join(root, 'src/components/hex-grid');
  mkdirSync(props, { recursive: true });
  writeFileSync(
    join(props, 'generatedPropCatalog.ts'),
    `export const GENERATED_PROP_PROVIDER = {\n  commit: '${'f'.repeat(40)}',\n};\n`
  );
  return { root, generated, props };
}
afterEach(() =>
  roots
    .splice(0)
    .forEach((root) => rmSync(root, { recursive: true, force: true }))
);
describe('packaging provider pins', () => {
  it('includes item and ground owners and deduplicates explicit pins without choosing provider HEAD', () => {
    const f = fixture();
    expect(assetProviderPins(f.root)).toEqual([
      'a'.repeat(40),
      'b'.repeat(40),
      'c'.repeat(40),
      'd'.repeat(40),
      'e'.repeat(40),
      'f'.repeat(40),
    ]);
  });
  it.each(['missing', 'short', 'duplicate'])(
    'fails closed on %s metadata',
    (kind) => {
      const f = fixture(),
        file = join(f.generated, 'groundCatalogProvider.ts');
      if (kind === 'missing') rmSync(file);
      if (kind === 'short') writeFileSync(file, "commit: 'abc'\n");
      if (kind === 'duplicate')
        writeFileSync(
          file,
          `commit: '${'c'.repeat(40)}'\ncommit: '${'d'.repeat(40)}'\n`
        );
      expect(() => assetProviderPins(f.root)).toThrow();
    }
  );
  it.each(['missing', 'short', 'duplicate'])(
    'refuses %s prop pin rather than choosing HEAD',
    (kind) => {
      const f = fixture(),
        file = join(f.props, 'generatedPropCatalog.ts');
      if (kind === 'missing') rmSync(file);
      if (kind === 'short') writeFileSync(file, "commit: 'abc'\n");
      if (kind === 'duplicate')
        writeFileSync(
          file,
          `commit: '${'a'.repeat(40)}'\ncommit: '${'b'.repeat(40)}'\n`
        );
      expect(() => assetProviderPins(f.root)).toThrow();
    }
  );
  it('uses exact pin fetching and the pinned union in the production packaging workflow', () => {
    const workflow = readFileSync(
      new URL('../.github/workflows/docker.yml', import.meta.url),
      'utf8'
    );
    expect(workflow).toContain('PINS=$(node scripts/asset-provider-pins.mjs)');
    expect(workflow).toContain(
      'git -C "$TMP_DIR" fetch --depth 1 origin "$PIN"'
    );
    expect(workflow).toContain(
      'sh scripts/sync-game-assets.sh --pinned-runtime'
    );
    expect(workflow).not.toContain(
      'sh scripts/sync-game-assets.sh --runtime-assets'
    );
    const dockerIgnore = readFileSync(
      new URL('../.dockerignore', import.meta.url),
      'utf8'
    );
    expect(dockerIgnore.split('\n')).toContain('.local/');
    expect(dockerIgnore.split('\n')).toContain('.worktrees/');
  });
});

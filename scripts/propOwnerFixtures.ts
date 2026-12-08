import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export const propFixturePng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=',
  'base64'
);
export async function writePropOwnerFixture(
  provider: string,
  revision = 'one'
): Promise<void> {
  const refs: Record<string, object> = {};
  for (const key of [
    'book',
    'book-stand',
    'candle-skull',
    'cauldron',
    'chandelier',
    'statue-angel',
  ]) {
    const ref = `dnd5e:props:${key}`,
      file = `props/${key}-${revision}.glb`,
      bytes = Buffer.from(`${key}-${revision}`);
    for (const [relative, payload] of [
      [file, bytes],
      [`thumbnails/props/${key}.png`, propFixturePng],
    ] as const) {
      const path = join(provider, 'harness/models/synty', relative);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, payload);
    }
    refs[ref] = {
      familyRef: ref,
      displayName: key,
      file,
      sizeBytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      role: 'decor',
      footprintHexes: 1,
      blocksMovement: false,
      blocksLoS: false,
    };
  }
  const path = join(provider, 'harness/catalogs/synty-props-web.json');
  await mkdir(dirname(path), { recursive: true });
  await writeFile(
    path,
    JSON.stringify({
      schemaVersion: 1,
      generatedBy: 'build_prop_web_catalog@1.0.0',
      refs,
      familyDefaults: {},
      paletteRefs: Object.keys(refs),
    })
  );
}

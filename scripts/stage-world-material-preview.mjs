import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseSurfaces } from './generate-world-asset-catalog.mjs';
import { readWorldMaterialCatalog } from './world-material-catalog.mjs';
const OWNER = 'studio-world-material-preview-v1';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
function file(root, relative) {
  if (lstatSync(root).isSymbolicLink())
    throw new Error('Preview root symlink refused.');
  let current = root;
  for (const part of relative.split('/')) {
    if (!part || part === '.' || part === '..' || part.includes('\\'))
      throw new Error('Invalid preview resource path.');
    current = join(current, part);
    if (lstatSync(current).isSymbolicLink())
      throw new Error('Preview resource symlink refused.');
  }
  if (!lstatSync(current).isFile())
    throw new Error('Preview resource must be a regular file.');
  return current;
}
/** Explicit local candidate transaction. Does not edit generated pins, provider
 * runtime trees or public assets. Output is served only by Vite's dev middleware. */
export function stageWorldMaterialPreview({
  catalogPath,
  modelRoot,
  worldCatalogPath,
  runtimeRoot,
  outputRoot,
  assets,
  npcAssets = {},
  propAssets = {},
  propCatalogPath = undefined,
}) {
  if (basename(outputRoot) !== 'world-material-preview')
    throw new Error(
      'Use the dedicated world-material-preview output directory.'
    );
  if (
    existsSync(outputRoot) &&
    (lstatSync(outputRoot).isSymbolicLink() ||
      !existsSync(join(outputRoot, '.owner')) ||
      readFileSync(join(outputRoot, '.owner'), 'utf8') !== OWNER)
  )
    throw new Error('Refusing to replace an unowned preview directory.');
  const parsed = readWorldMaterialCatalog({ catalogPath, modelRoot });
  const source = JSON.parse(readFileSync(worldCatalogPath, 'utf8'));
  if (source.schemaVersion !== 1 || !Array.isArray(source.assets))
    throw new Error('Invalid candidate world catalog.');
  const propRows = [];
  const identities = { ...assets };
  if (propCatalogPath !== undefined) {
    const props = JSON.parse(readFileSync(propCatalogPath, 'utf8'));
    if (
      props.schemaVersion !== 1 ||
      !props.refs ||
      typeof props.refs !== 'object' ||
      Array.isArray(props.refs)
    )
      throw Error('Invalid candidate prop catalog.');
    for (const [ref, row] of Object.entries(props.refs)) {
      const selected = propAssets[ref];
      if (selected && selected.file !== row.file) {
        const manifest = JSON.parse(
          readFileSync(file(runtimeRoot, 'props/manifest.json'), 'utf8')
        );
        if (
          !manifest.keys?.[ref]?.pieces?.some(
            (piece) => piece.file === selected.file
          )
        )
          throw Error(
            `Selected geometry is not a declared prop member: ${ref}.`
          );
        propRows.push({
          ref,
          file: selected.file,
          glbSha256: selected.glbSha256,
        });
      } else propRows.push({ ref, file: row.file, glbSha256: row.sha256 });
    }
  }
  for (const [ref, row] of Object.entries(propAssets)) {
    if (Object.hasOwn(identities, ref))
      throw Error(`Ambiguous world/prop geometry: ${ref}.`);
    identities[ref] = { ...row, url: `/models/synty/${row.file}` };
  }
  const atlasSources = [...source.assets, ...propRows];
  const verifyGeometry = (row, includeProps = false) => {
    const expected = (includeProps ? identities : assets)[row.ref];
    if (
      !expected ||
      row.glbSha256 !== expected.glbSha256 ||
      row.file !== expected.url.slice('/models/synty/'.length)
    )
      throw new Error(
        `Candidate geometry differs from pinned asset ${row.ref}.`
      );
    const bytes = readFileSync(file(runtimeRoot, row.file));
    if (
      hash(bytes) !== expected.glbSha256 ||
      bytes.length !== expected.sizeBytes
    )
      throw new Error(`Runtime GLB differs for ${row.ref}.`);
    return expected;
  };
  const surfaces = source.assets
    .filter((row) => Object.hasOwn(row, 'surfaces'))
    .map((row) => {
      verifyGeometry(row);
      return {
        assetRef: row.ref,
        glbSha256: row.glbSha256,
        bindings: parseSurfaces(row.surfaces, row.ref),
      };
    });
  if (parsed.schemaVersion >= 3) {
    for (const binding of parsed.bindings) {
      const matches = atlasSources.filter(
        (row) => row.ref === binding.assetRef
      );
      if (matches.length !== 1 || matches[0].glbSha256 !== binding.glbSha256)
        throw new Error(
          `Atlas binding geometry differs for ${binding.assetRef}.`
        );
      verifyGeometry(matches[0], true);
    }
  }
  if (parsed.schemaVersion === 4) {
    const representations = new Map();
    for (const binding of parsed.channelBindings) {
      const seen = representations.get(binding.assetRef) ?? new Set();
      seen.add(binding.representation);
      representations.set(binding.assetRef, seen);
      if (binding.representation === 'model') {
        const matches = source.assets.filter(
          (row) => row.ref === binding.assetRef
        );
        if (matches.length !== 1 || matches[0].glbSha256 !== binding.glbSha256)
          throw Error(`Channel geometry differs for ${binding.assetRef}.`);
        verifyGeometry(matches[0]);
      } else {
        const expected = npcAssets[binding.assetRef];
        const url =
          binding.representation === 'standing'
            ? expected?.standingUrl
            : expected?.downedUrl;
        const digest =
          binding.representation === 'standing'
            ? expected?.standingSha256
            : expected?.downedSha256;
        if (
          typeof url !== 'string' ||
          !url.startsWith('/models/synty/') ||
          digest !== binding.glbSha256 ||
          hash(
            readFileSync(file(runtimeRoot, url.slice('/models/synty/'.length)))
          ) !== digest
        )
          throw Error(
            `Channel NPC geometry differs for ${binding.assetRef}/${binding.representation}.`
          );
      }
    }
    for (const [ref, seen] of representations) {
      const expected = assets[ref]
        ? ['model']
        : npcAssets[ref]?.downedUrl
          ? ['standing', 'downed']
          : ['standing'];
      if (
        seen.size !== expected.length ||
        expected.some((role) => !seen.has(role))
      )
        throw Error(`Channel representation roster differs for ${ref}.`);
    }
  }
  if (
    (!surfaces.length && parsed.schemaVersion === undefined) ||
    new Set(surfaces.map((s) => s.assetRef)).size !== surfaces.length
  )
    throw new Error('Expected unique enrolled preview assets.');
  const images = new Map();
  const previewMaterial = (row) => {
    const result = { ...row };
    for (const role of [
      'baseColor',
      'normal',
      'metallicRoughness',
      'occlusion',
    ]) {
      if (!row[role]) continue;
      const image = row[role],
        name = `${image.sha256}.png`;
      const bytes = readFileSync(
        file(modelRoot, `world-materials/images/${name}`)
      );
      if (hash(bytes) !== image.sha256 || bytes.length !== image.sizeBytes)
        throw new Error(`Candidate image changed during staging: ${name}.`);
      images.set(name, bytes);
      result[role] = {
        ...image,
        url: `/world-material-preview/images/${name}?v=${image.sha256}`,
      };
    }
    return result;
  };
  const materials = parsed.materials.map(previewMaterial);
  const catalog = {
    kind: 'candidate',
    catalogSha256: parsed.catalogSha256,
    materials,
    surfaces,
    ...(parsed.schemaVersion === 4
      ? { channelBindings: parsed.channelBindings }
      : {}),
    ...(parsed.schemaVersion >= 3
      ? {
          atlas: {
            materials: parsed.atlasMaterials.map(previewMaterial),
            collections: parsed.collections,
            bindings: parsed.bindings,
          },
        }
      : {}),
  };
  mkdirSync(dirname(outputRoot), { recursive: true });
  const stage = mkdtempSync(
    join(dirname(outputRoot), 'material-preview-stage-')
  );
  const backup = `${stage}-previous`;
  try {
    mkdirSync(join(stage, 'images'));
    for (const [name, bytes] of images)
      writeFileSync(join(stage, 'images', name), bytes);
    writeFileSync(
      join(stage, 'catalog.json'),
      JSON.stringify(catalog, null, 2) + '\n'
    );
    writeFileSync(join(stage, '.owner'), OWNER);
    if (existsSync(outputRoot)) renameSync(outputRoot, backup);
    try {
      renameSync(stage, outputRoot);
    } catch (error) {
      if (existsSync(backup)) renameSync(backup, outputRoot);
      throw error;
    }
    rmSync(backup, { recursive: true, force: true });
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  return {
    catalogSha256: parsed.catalogSha256,
    materials: materials.length,
    images: images.size,
    surfaces: surfaces.length,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const argument = (name) => {
    const i = process.argv.indexOf(name);
    if (i < 0 || !process.argv[i + 1]) throw new Error(`Missing ${name}`);
    return resolve(process.argv[i + 1]);
  };
  const { GENERATED_WORLD_ASSETS: assets } =
    await import('../src/generated/worldAssetCatalog.ts');
  const { GENERATED_NPC_APPEARANCES: npcAssets } =
    await import('../src/generated/npcAppearanceCatalog.ts');
  const { GENERATED_PROP_MODEL_IDENTITIES: propAssets } =
    await import('../src/components/hex-grid/generatedPropCatalog.ts');
  console.log(
    stageWorldMaterialPreview({
      catalogPath: argument('--catalog'),
      modelRoot: argument('--models'),
      worldCatalogPath: argument('--world-catalog'),
      runtimeRoot: argument('--runtime-root'),
      outputRoot: resolve('.local/world-material-preview'),
      assets,
      npcAssets,
      ...(process.argv.includes('--prop-catalog')
        ? { propAssets, propCatalogPath: argument('--prop-catalog') }
        : {}),
    })
  );
}

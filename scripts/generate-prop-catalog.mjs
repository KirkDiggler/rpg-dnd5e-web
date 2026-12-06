#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, openSync } from 'node:fs';
import {
  lstat,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { format } from 'prettier';
import { LEGACY_PROP_KEYS } from '../src/components/hex-grid/propManifest.ts';
import { PROVIDER_PROP_PALETTE_REFS } from '../src/components/hex-grid/propPaletteSelections.ts';
import { cleanProviderCommit } from './generate-world-asset-catalog.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(SCRIPT_DIR, '..');
const CATALOG_RELATIVE = 'harness/catalogs/synty-props-web.json';
const OUTPUT_PATH = join(
  WEB_ROOT,
  'src/components/hex-grid/generatedPropCatalog.ts'
);
const TOP_KEYS = [
  'familyDefaults',
  'generatedBy',
  'paletteRefs',
  'refs',
  'schemaVersion',
];
const REF_KEYS = [
  'blocksLoS',
  'blocksMovement',
  'displayName',
  'familyRef',
  'file',
  'footprintHexes',
  'role',
  'sha256',
  'sizeBytes',
];

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function exactKeys(value, expected, label) {
  requireCondition(
    value && typeof value === 'object' && !Array.isArray(value),
    `${label} must be an object`
  );
  const keys = Object.keys(value).sort();
  requireCondition(
    JSON.stringify(keys) === JSON.stringify([...expected].sort()),
    `${label} fields differ: ${keys.join(', ')}`
  );
}

function isExactPropRef(ref) {
  const parts = ref.split(':');
  return (
    parts.length >= 4 &&
    parts[0] === 'dnd5e' &&
    parts[1] === 'props' &&
    parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))
  );
}

async function sha256(path) {
  return createHash('sha256')
    .update(await readFile(path))
    .digest('hex');
}

// Same ref-slug bake convention as legacy palette thumbnails, but licensed
// images stay in the private provider/runtime roots rather than public source.
async function selectedThumbnail(ref, providerRoot, runtimeRoot) {
  const file = `thumbnails/props/${ref.split(':').slice(2).join('-')}.png`;
  const payloads = [];
  for (const root of [
    join(providerRoot, 'harness/models/synty'),
    runtimeRoot,
  ]) {
    let path = root;
    for (const part of file.split('/')) {
      path = join(path, part);
      requireCondition(
        !(await lstat(path)).isSymbolicLink(),
        `${ref}: thumbnail symlink refused`
      );
    }
    requireCondition(
      (await lstat(path)).isFile(),
      `${ref}: thumbnail must be a file`
    );
    payloads.push(await readFile(path));
  }
  const [bytes, synchronized] = payloads;
  requireCondition(
    bytes.length >= 24 &&
      bytes.length <= 1024 * 1024 &&
      bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
      bytes.toString('ascii', 12, 16) === 'IHDR',
    `${ref}: thumbnail must be a bounded PNG`
  );
  const width = bytes.readUInt32BE(16),
    height = bytes.readUInt32BE(20);
  requireCondition(
    width > 0 && height > 0 && width <= 512 && height <= 512,
    `${ref}: thumbnail PNG dimensions invalid`
  );
  requireCondition(
    bytes.equals(synchronized),
    `${ref}: synchronized thumbnail mismatch`
  );
  const digest = createHash('sha256').update(bytes).digest('hex');
  return {
    url: `/models/synty/${file}?v=${digest}`,
    sha256: digest,
    sizeBytes: bytes.length,
    width,
    height,
  };
}

async function generatedBytes(
  exactRefs,
  providerRefs,
  familyDefaults,
  paletteRefs,
  modelIdentities,
  provider
) {
  const source = `/** GENERATED FILE — DO NOT EDIT.\n * Source: rpg-game-assets/${CATALOG_RELATIVE}\n */\n\nexport const GENERATED_PROP_PROVIDER = ${JSON.stringify(provider, null, 2)} as const;\n\nexport const GENERATED_EXACT_PROP_REFS = ${JSON.stringify(exactRefs, null, 2)} as const;\n\nexport const GENERATED_PROVIDER_PROP_REFS = ${JSON.stringify(providerRefs, null, 2)} as const;\n\nexport const GENERATED_PROP_FAMILY_DEFAULTS = ${JSON.stringify(familyDefaults, null, 2)} as const;\n\nexport const GENERATED_EXACT_PROP_PALETTE_REFS = ${JSON.stringify(paletteRefs, null, 2)} as const;\n\n/** Geometry identities only; legacy calibration and companions remain owned by PropModel. */\nexport const GENERATED_PROP_MODEL_IDENTITIES = ${JSON.stringify(modelIdentities, null, 2)} as const;\n`;
  return format(source, {
    parser: 'typescript',
    semi: true,
    trailingComma: 'es5',
    singleQuote: true,
    printWidth: 80,
    tabWidth: 2,
    useTabs: false,
    arrowParens: 'always',
    endOfLine: 'lf',
  });
}

export async function buildGeneratedPropCatalog({
  providerRoot,
  providerCommit,
  runtimeRoot = join(WEB_ROOT, 'public/models/synty'),
  outputPath = OUTPUT_PATH,
  check = false,
}) {
  requireCondition(
    typeof providerCommit === 'string' && /^[a-f0-9]{40}$/.test(providerCommit),
    'exact provider commit required'
  );
  const catalogPath = join(providerRoot, CATALOG_RELATIVE);
  const catalogBytes = await readFile(catalogPath);
  const catalog = JSON.parse(catalogBytes.toString('utf8'));
  const provider = {
    commit: providerCommit,
    catalogSha256: createHash('sha256').update(catalogBytes).digest('hex'),
  };
  exactKeys(catalog, TOP_KEYS, 'provider catalog');
  requireCondition(
    catalog.schemaVersion === 1,
    'provider catalog schemaVersion must be 1'
  );
  requireCondition(
    catalog.generatedBy === 'build_prop_web_catalog@1.0.0',
    'provider catalog generator differs'
  );
  exactKeys(catalog.refs, Object.keys(catalog.refs), 'provider catalog refs');
  exactKeys(
    catalog.familyDefaults,
    Object.keys(catalog.familyDefaults),
    'provider catalog familyDefaults'
  );
  requireCondition(
    Array.isArray(catalog.paletteRefs),
    'provider catalog paletteRefs must be an array'
  );

  const exactRefs = {};
  const providerRefs = {};
  const selectedRefs = new Set(PROVIDER_PROP_PALETTE_REFS);
  requireCondition(
    selectedRefs.size === PROVIDER_PROP_PALETTE_REFS.length,
    'duplicate selected provider prop'
  );
  for (const ref of selectedRefs) {
    requireCondition(
      /^dnd5e:props:[a-z0-9-]+$/.test(ref),
      `${ref}: selected provider ref must be generic`
    );
    requireCondition(
      !Object.hasOwn(LEGACY_PROP_KEYS, ref),
      `${ref}: selected provider ref conflicts with curated recipe`
    );
    requireCondition(
      Object.hasOwn(catalog.refs, ref) && catalog.paletteRefs.includes(ref),
      `${ref}: selected provider prop is absent from refs/palette`
    );
  }
  const modelIdentities = {};
  for (const ref of Object.keys(catalog.refs).sort()) {
    requireCondition(
      /^dnd5e:props:[a-z0-9-]+(?::[a-z0-9_-]+)?$/.test(ref),
      `${ref}: invalid prop reference`
    );
    const row = catalog.refs[ref];
    exactKeys(row, REF_KEYS, `provider ref ${ref}`);
    requireCondition(
      row.familyRef === ref.split(':').slice(0, 3).join(':'),
      `${ref}: familyRef differs`
    );
    requireCondition(
      /^props\/[A-Za-z0-9_.-]+\.glb$/.test(row.file),
      `${ref}: unsafe runtime path`
    );
    requireCondition(
      Number.isInteger(row.sizeBytes) && row.sizeBytes > 0,
      `${ref}: invalid sizeBytes`
    );
    requireCondition(
      /^[a-f0-9]{64}$/.test(row.sha256),
      `${ref}: invalid sha256`
    );
    requireCondition(
      ['obstacle', 'cover', 'decor'].includes(row.role),
      `${ref}: invalid role`
    );
    requireCondition(
      Number.isInteger(row.footprintHexes) && row.footprintHexes > 0,
      `${ref}: invalid footprintHexes`
    );
    requireCondition(
      typeof row.blocksMovement === 'boolean' &&
        typeof row.blocksLoS === 'boolean',
      `${ref}: behavior must be boolean`
    );
    const runtimePath = join(providerRoot, 'harness/models/synty', row.file);
    const facts = await stat(runtimePath);
    requireCondition(
      facts.isFile() && facts.size === row.sizeBytes,
      `${ref}: runtime size mismatch`
    );
    requireCondition(
      (await sha256(runtimePath)) === row.sha256,
      `${ref}: runtime hash mismatch`
    );
    const synchronizedPath = join(runtimeRoot, row.file);
    const synchronizedFacts = await stat(synchronizedPath);
    requireCondition(
      synchronizedFacts.isFile() && synchronizedFacts.size === row.sizeBytes,
      `${ref}: synchronized runtime size mismatch`
    );
    requireCondition(
      (await sha256(synchronizedPath)) === row.sha256,
      `${ref}: synchronized runtime hash mismatch`
    );
    modelIdentities[ref] = {
      file: row.file,
      glbSha256: row.sha256,
      sizeBytes: row.sizeBytes,
    };
    // Generic refs select an existing curated variant in the client. Preserve
    // that selection (including its companions), not the provider's first row.
    const selected = !isExactPropRef(ref)
      ? LEGACY_PROP_KEYS[ref]?.[0]?.file
      : undefined;
    if (selected && selected !== row.file) {
      const manifest = JSON.parse(
        await readFile(
          join(providerRoot, 'harness/models/synty/props/manifest.json'),
          'utf8'
        )
      );
      requireCondition(
        manifest.keys?.[ref]?.pieces?.some((piece) => piece.file === selected),
        `${ref}: selected model is not a declared prop member`
      );
      const inventory = JSON.parse(
        await readFile(
          join(providerRoot, 'harness/catalogs/synty-complete-inventory.json'),
          'utf8'
        )
      );
      const matches = inventory.files.filter((file) => file.path === selected);
      requireCondition(
        matches.length === 1,
        `${ref}: selected model inventory identity is unavailable`
      );
      const identity = matches[0];
      requireCondition(
        /^[a-f0-9]{64}$/.test(identity.sha256) &&
          Number.isSafeInteger(identity.size) &&
          identity.size > 0,
        `${ref}: invalid selected model identity`
      );
      for (const [root, label] of [
        [join(providerRoot, 'harness/models/synty'), 'provider'],
        [runtimeRoot, 'synchronized'],
      ]) {
        const payload = await readFile(join(root, selected));
        requireCondition(
          payload.length === identity.size &&
            createHash('sha256').update(payload).digest('hex') ===
              identity.sha256,
          `${ref}: ${label} selected model mismatch`
        );
      }
      modelIdentities[ref] = {
        file: selected,
        glbSha256: identity.sha256,
        sizeBytes: identity.size,
      };
    }
    if (!isExactPropRef(ref) && !selectedRefs.has(ref)) continue;
    const recipes = isExactPropRef(ref) ? exactRefs : providerRefs;
    recipes[ref] = {
      name: row.displayName,
      displayName: row.displayName,
      file: row.file,
      role: row.role,
      footprintHexes: row.footprintHexes,
      blocksMovement: row.blocksMovement,
      blocksLoS: row.blocksLoS,
      sizeBytes: row.sizeBytes,
      sha256: row.sha256,
      ...(selectedRefs.has(ref)
        ? { thumbnail: await selectedThumbnail(ref, providerRoot, runtimeRoot) }
        : {}),
    };
  }

  const familyDefaults = {};
  for (const familyRef of Object.keys(catalog.familyDefaults).sort()) {
    const exactRef = catalog.familyDefaults[familyRef];
    requireCondition(
      exactRefs[exactRef],
      `${familyRef}: default exact ref is absent`
    );
    requireCondition(
      exactRefs[exactRef] && catalog.refs[exactRef].familyRef === familyRef,
      `${familyRef}: default family differs`
    );
    familyDefaults[familyRef] = exactRef;
  }

  const paletteRefs = catalog.paletteRefs.filter((ref) => isExactPropRef(ref));
  requireCondition(
    new Set(paletteRefs).size === paletteRefs.length,
    'exact palette refs must be unique'
  );
  for (const ref of paletteRefs)
    requireCondition(exactRefs[ref], `palette exact ref is absent: ${ref}`);

  const bytes = await generatedBytes(
    exactRefs,
    providerRefs,
    familyDefaults,
    paletteRefs,
    modelIdentities,
    provider
  );
  if (check) {
    const current = await readFile(outputPath, 'utf8').catch(() => '');
    requireCondition(
      current === bytes,
      `stale generated prop catalog: ${outputPath}`
    );
  } else {
    await writeFile(outputPath, bytes);
  }
  return {
    exactRefCount: Object.keys(exactRefs).length,
    providerRefCount: Object.keys(providerRefs).length,
    familyDefaultCount: Object.keys(familyDefaults).length,
    textureRoster: Object.fromEntries(
      Object.keys(modelIdentities)
        .filter(
          (ref) =>
            (!isExactPropRef(ref) && Object.hasOwn(LEGACY_PROP_KEYS, ref)) ||
            selectedRefs.has(ref) ||
            paletteRefs.includes(ref)
        )
        .map((ref) => [ref, modelIdentities[ref].file])
    ),
  };
}

/** Check from immutable Git objects without changing the provider checkout. */
export async function checkPinnedPropCatalog({
  providerRoot,
  commit,
  runtimeRoot,
  outputPath,
}) {
  cleanProviderCommit(providerRoot);
  requireCondition(
    typeof commit === 'string' && /^[a-f0-9]{40}$/.test(commit),
    'exact prop pin required'
  );
  const git = (args, options = {}) =>
    execFileSync('git', ['-C', providerRoot, ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
      ...options,
    });
  requireCondition(
    git(['rev-parse', '--verify', `${commit}^{commit}`])
      .toString()
      .trim() === commit,
    'prop pin is not a commit'
  );
  const scratch = await mkdtemp(join(tmpdir(), 'prop-catalog-pin-'));
  try {
    const paths = [
      CATALOG_RELATIVE,
      'harness/models/synty/props',
      'harness/models/synty/thumbnails/props',
    ];
    const inventory = 'harness/catalogs/synty-complete-inventory.json';
    try {
      git(['cat-file', '-e', `${commit}:${inventory}`]);
      paths.push(inventory);
    } catch {
      /* Required by generation only for a non-default curated selection. */
    }
    const archive = join(scratch, 'source.tar');
    const fd = openSync(archive, 'wx');
    try {
      git(['archive', commit, ...paths], { stdio: ['ignore', fd, 'pipe'] });
    } finally {
      closeSync(fd);
    }
    execFileSync('tar', ['-xf', archive, '-C', scratch], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return await buildGeneratedPropCatalog({
      providerRoot: scratch,
      providerCommit: commit,
      runtimeRoot,
      outputPath,
      check: true,
    });
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

async function main() {
  const argument = (name, fallback) => {
    const index = process.argv.indexOf(name);
    if (index < 0) return fallback;
    requireCondition(
      process.argv[index + 1] && !process.argv[index + 1].startsWith('--'),
      `missing ${name}`
    );
    return process.argv[index + 1];
  };
  const pin = argument('--check-pin', undefined);
  const check = process.argv.slice(2).includes('--check') || !!pin;
  const providerRoot = resolve(
    argument(
      '--provider-root',
      process.env.RPG_GAME_ASSETS_PATH ||
        process.env.RPG_GAME_ASSETS_DIR ||
        join(WEB_ROOT, '..', 'rpg-game-assets')
    )
  );
  const runtimeRoot = resolve(
    argument('--runtime-root', join(WEB_ROOT, 'public/models/synty'))
  );
  const outputPath = resolve(argument('--output', OUTPUT_PATH));
  const result = pin
    ? await checkPinnedPropCatalog({
        providerRoot,
        commit: pin,
        runtimeRoot,
        outputPath,
      })
    : await buildGeneratedPropCatalog({
        providerRoot,
        providerCommit: cleanProviderCommit(providerRoot),
        runtimeRoot,
        outputPath,
        check,
      });
  const rosterIndex = process.argv.indexOf('--texture-roster');
  if (rosterIndex >= 0) {
    requireCondition(
      !check && process.argv[rosterIndex + 1],
      '--texture-roster needs an output path and cannot be combined with --check'
    );
    await writeFile(
      resolve(process.argv[rosterIndex + 1]),
      JSON.stringify(result.textureRoster, null, 2) + '\n',
      { flag: 'wx' }
    );
  }
  console.log(
    `${check ? 'verified' : 'generated'} exact prop catalog (${result.exactRefCount} exact refs, ${result.familyDefaultCount} family defaults)`
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main().catch((error) => {
    console.error(`generate prop catalog: FAILED: ${error.message}`);
    process.exitCode = 1;
  });
}

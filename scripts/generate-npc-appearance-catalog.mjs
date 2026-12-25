#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseNpcActivityProfile } from './npc-activity-profile.mjs';

const MANIFEST_RELATIVE = 'harness/models/synty/npcs/manifest.json';
const PROVIDER_MODEL_ROOT = 'harness/models/synty';
const RUNTIME_URL_ROOT = '/models/synty/';
const SELECTION_KEYS = ['releases', 'schemaVersion'];
const RELEASE_KEYS = ['appearances', 'releaseId'];
const WEAPON_SET_SELECTION_KEYS = [
  'assetRef',
  'catalogSha256',
  'manifestId',
  'standingSha256',
];
const APPEARANCE_SELECTION_KEYS = [
  'assetRef',
  'displayName',
  'downedSha256',
  'jointCount',
  'manifestId',
  'standingSha256',
];
const PRETTIER_CLI = fileURLToPath(
  new URL('../node_modules/prettier/bin/prettier.cjs', import.meta.url)
);
const GENERATED_FORMAT_PATH = fileURLToPath(
  new URL('../src/generated/npcAppearanceCatalog.ts', import.meta.url)
);

function fail(message) {
  throw new Error(`NPC appearance catalog: ${message}`);
}

function exactObject(value, keys, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    fail(`${label} must be an object`);
  }
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (
    actual.length !== expected.length ||
    actual.some((key, index) => key !== expected[index])
  ) {
    fail(`${label} fields must be exactly: ${expected.join(', ')}`);
  }
  return value;
}

function nonempty(value, label, max = 300) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > max ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    fail(`${label} must be a non-empty portable string`);
  }
  return value;
}

function sha256(value, label) {
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) {
    fail(`${label} must be a lowercase SHA-256 digest`);
  }
  return value;
}

function hashBytes(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function safeNpcRuntimePath(value, label, extension = '.glb') {
  const result = nonempty(value, label);
  const parts = result.split('/');
  if (
    isAbsolute(result) ||
    result.includes('\\') ||
    result.includes('://') ||
    !result.endsWith(extension) ||
    parts.some((part) => part === '' || part === '.' || part === '..') ||
    result !== parts.join('/')
  ) {
    fail(
      `${label} must be a normalized traversal-free relative ${extension} path`
    );
  }
  if (!result.startsWith('npcs/')) {
    fail(`${label} must stay in the NPC runtime root`);
  }
  return result;
}

function containedRegularFile(root, relativePath, label) {
  const canonicalRoot = realpathSync(root);
  let current = canonicalRoot;
  for (const part of relativePath.split('/')) {
    current = resolve(current, part);
    const info = lstatSync(current);
    if (info.isSymbolicLink()) fail(`${label} must not contain a symlink`);
  }
  const canonical = realpathSync(current);
  const fromRoot = relative(canonicalRoot, canonical);
  if (
    fromRoot === '..' ||
    fromRoot.startsWith(`..${sep}`) ||
    isAbsolute(fromRoot)
  ) {
    fail(`${label} escapes its approved root`);
  }
  if (!statSync(canonical).isFile()) fail(`${label} must be a regular file`);
  return canonical;
}

function cleanProviderCommit(providerRoot) {
  let commit;
  try {
    commit = execFileSync(
      'git',
      ['-C', providerRoot, 'rev-parse', '--verify', 'HEAD^{commit}'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    ).trim();
  } catch {
    fail('provider HEAD must resolve to an exact Git commit');
  }
  if (!/^[0-9a-f]{40}$/.test(commit)) {
    fail('provider HEAD must be an exact 40-character commit id');
  }
  const dirty = execFileSync(
    'git',
    ['-C', providerRoot, 'status', '--porcelain=v1', '--untracked-files=all'],
    { encoding: 'utf8' }
  );
  if (dirty !== '') fail('provider checkout must be exactly clean');
  return commit;
}

function readJsonFile(path, label) {
  if (lstatSync(path).isSymbolicLink()) fail(`${label} must not be a symlink`);
  if (!statSync(path).isFile()) fail(`${label} must be a regular file`);
  const bytes = readFileSync(path);
  try {
    return { bytes, value: JSON.parse(bytes.toString('utf8')) };
  } catch {
    fail(`${label} must be valid UTF-8 JSON`);
  }
}

function verifyModelBytes({
  modelRoot,
  runtimeRoot,
  relativePath,
  expectedHash,
  label,
}) {
  const artifact = relativePath.endsWith('.json') ? 'JSON' : 'GLB';
  const providerFile = containedRegularFile(modelRoot, relativePath, label);
  if (hashBytes(readFileSync(providerFile)) !== expectedHash) {
    fail(`${label} SHA-256 does not agree with the provider ${artifact}`);
  }
  if (!runtimeRoot) return;
  const runtimeFile = containedRegularFile(
    runtimeRoot,
    relativePath,
    `${label} synchronized ${artifact}`
  );
  if (hashBytes(readFileSync(runtimeFile)) !== expectedHash) {
    fail(
      `${label} synchronized ${artifact} SHA-256 does not agree with the catalog`
    );
  }
}

function parseSelection(selectionPath) {
  const { bytes, value } = readJsonFile(selectionPath, 'release selection');
  const selection = exactObject(
    value,
    [
      ...SELECTION_KEYS,
      ...[
        'weaponSets',
        'activityProfiles',
        'villageRecipeSha256',
        'villageRosterSha256',
        'realmsSha256',
        'fantasySha256',
        'coverageSha256',
        'retargetSha256',
        'goblinFitSha256',
        'warcampFitSha256',
        'largeHeadFitSha256',
      ].filter((key) => value && Object.hasOwn(value, key)),
    ],
    'release selection'
  );
  if (selection.schemaVersion !== 1) {
    fail('release selection schemaVersion must be 1');
  }
  if (!Array.isArray(selection.releases) || selection.releases.length === 0) {
    fail('release selection releases must be a non-empty array');
  }

  const releaseIds = new Set();
  const manifestIds = new Set();
  const assetRefs = new Set();
  const releases = selection.releases.map((rawRelease, releaseIndex) => {
    const releaseLabel = `releases[${releaseIndex}]`;
    const release = exactObject(rawRelease, RELEASE_KEYS, releaseLabel);
    const releaseId = nonempty(
      release.releaseId,
      `${releaseLabel}.releaseId`,
      120
    );
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(releaseId)) {
      fail(`${releaseLabel}.releaseId must be a portable slug`);
    }
    if (releaseIds.has(releaseId)) fail(`duplicate releaseId: ${releaseId}`);
    releaseIds.add(releaseId);
    if (
      !Array.isArray(release.appearances) ||
      release.appearances.length === 0
    ) {
      fail(`${releaseLabel}.appearances must be a non-empty array`);
    }
    const appearances = release.appearances.map((rawAppearance, index) => {
      const label = `${releaseLabel}.appearances[${index}]`;
      const selected = exactObject(
        rawAppearance,
        APPEARANCE_SELECTION_KEYS,
        label
      );
      const manifestId = nonempty(selected.manifestId, `${label}.manifestId`);
      if (!/^[A-Za-z0-9]+$/.test(manifestId)) {
        fail(`${label}.manifestId must be a portable manifest key`);
      }
      if (manifestIds.has(manifestId)) {
        fail(`duplicate selected manifestId: ${manifestId}`);
      }
      manifestIds.add(manifestId);
      const assetRef = nonempty(selected.assetRef, `${label}.assetRef`);
      if (!/^dnd5e:npcs:[a-z0-9][a-z0-9:-]*$/.test(assetRef)) {
        fail(`${label}.assetRef must be an exact NPC appearance reference`);
      }
      if (assetRefs.has(assetRef))
        fail(`duplicate selected assetRef: ${assetRef}`);
      assetRefs.add(assetRef);
      if (
        !Number.isSafeInteger(selected.jointCount) ||
        selected.jointCount <= 0
      ) {
        fail(`${label}.jointCount must be a positive safe integer`);
      }
      return {
        releaseId,
        manifestId,
        assetRef,
        displayName: nonempty(
          selected.displayName,
          `${label}.displayName`,
          120
        ),
        jointCount: selected.jointCount,
        standingSha256: sha256(
          selected.standingSha256,
          `${label}.standingSha256`
        ),
        downedSha256: sha256(selected.downedSha256, `${label}.downedSha256`),
      };
    });
    appearances.sort((left, right) =>
      left.assetRef.localeCompare(right.assetRef)
    );
    return { releaseId, appearances };
  });
  releases.sort((left, right) => left.releaseId.localeCompare(right.releaseId));
  const selectedWeapons = Object.hasOwn(selection, 'weaponSets')
    ? selection.weaponSets
    : [];
  if (!Array.isArray(selectedWeapons)) fail('weaponSets must be an array');
  const weaponBodies = new Set();
  const weaponSets = selectedWeapons.map((raw, index) => {
    const label = `weaponSets[${index}]`;
    const selected = exactObject(raw, WEAPON_SET_SELECTION_KEYS, label);
    const assetRef = nonempty(selected.assetRef, `${label}.assetRef`);
    if (!/^dnd5e:npcs:[a-z0-9][a-z0-9:-]*$/.test(assetRef)) {
      fail(`${label}.assetRef must be an exact NPC appearance reference`);
    }
    if (weaponBodies.has(assetRef)) fail(`duplicate weapon body: ${assetRef}`);
    weaponBodies.add(assetRef);
    return {
      manifestId: nonempty(selected.manifestId, `${label}.manifestId`),
      assetRef,
      standingSha256: sha256(
        selected.standingSha256,
        `${label}.standingSha256`
      ),
      catalogSha256: sha256(selected.catalogSha256, `${label}.catalogSha256`),
    };
  });
  const rawProfiles = selection.activityProfiles ?? [];
  if (!Array.isArray(rawProfiles)) fail('activityProfiles must be an array');
  const activityProfiles = rawProfiles.map((raw) => {
    exactObject(raw, ['file', 'sha256'], 'activity profile selection');
    return {
      file: safeNpcRuntimePath(raw.file, 'activity profile path', '.json'),
      sha256: sha256(raw.sha256, 'activity profile hash'),
    };
  });
  return {
    selectionSha256: hashBytes(bytes),
    villageRecipeSha256: selection.villageRecipeSha256,
    villageRosterSha256: selection.villageRosterSha256,
    realmsSha256: selection.realmsSha256,
    fantasySha256: selection.fantasySha256,
    coverageSha256: selection.coverageSha256,
    retargetSha256: selection.retargetSha256,
    goblinFitSha256: selection.goblinFitSha256,
    warcampFitSha256: selection.warcampFitSha256,
    largeHeadFitSha256: selection.largeHeadFitSha256,
    releases,
    weaponSets,
    activityProfiles,
  };
}

function parseLook(value, label) {
  const look = exactObject(value, ['familyRef', 'style', 'skinPalette'], label);
  const familyRef = nonempty(look.familyRef, `${label}.familyRef`);
  const style = nonempty(look.style, `${label}.style`, 64);
  const skinPalette = nonempty(look.skinPalette, `${label}.skinPalette`, 64);
  if (![style, skinPalette].every((key) => /^[A-Za-z0-9_-]+$/.test(key)))
    fail(`${label} choice keys must be portable tokens`);
  return { familyRef, style, skinPalette };
}

function parseManifest(providerRoot, runtimeRoot, selection) {
  const manifestPath = containedRegularFile(
    providerRoot,
    MANIFEST_RELATIVE,
    'NPC manifest'
  );
  const manifestBytes = readFileSync(manifestPath);
  let manifest;
  try {
    manifest = JSON.parse(manifestBytes.toString('utf8'));
  } catch {
    fail('NPC manifest must be valid UTF-8 JSON');
  }
  if (
    !manifest?.npcs ||
    typeof manifest.npcs !== 'object' ||
    Array.isArray(manifest.npcs)
  ) {
    fail('NPC manifest must contain an npcs object');
  }
  const modelRoot = resolve(providerRoot, PROVIDER_MODEL_ROOT);
  const urls = new Set();
  const appearances = selection.releases.flatMap((release) =>
    release.appearances.map((selected) => {
      const label = `manifest NPC ${selected.manifestId}`;
      const raw = manifest.npcs[selected.manifestId];
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        fail(`${label} is missing`);
      }
      if (raw.assetRef !== selected.assetRef) {
        fail(`${label}.assetRef does not match selected assetRef`);
      }
      if (raw.rulesRef !== null) fail(`${label}.rulesRef must be null`);
      if (raw.jointCount !== selected.jointCount) {
        fail(`${label}.jointCount does not match selected jointCount`);
      }
      const standingSha256 = sha256(raw.sha256, `${label}.sha256`);
      const downedSha256 = sha256(raw.downedSha256, `${label}.downedSha256`);
      if (standingSha256 !== selected.standingSha256) {
        fail(`${label} standing SHA-256 does not match the selected release`);
      }
      if (downedSha256 !== selected.downedSha256) {
        fail(`${label} downed SHA-256 does not match the selected release`);
      }
      const standingFile = safeNpcRuntimePath(raw.file, `${label}.file`);
      const downedFile = safeNpcRuntimePath(raw.downed, `${label}.downed`);
      if (standingFile === downedFile) fail(`${label} models must be distinct`);
      const standingUrl = RUNTIME_URL_ROOT + standingFile;
      const downedUrl = RUNTIME_URL_ROOT + downedFile;
      for (const url of [standingUrl, downedUrl]) {
        if (urls.has(url)) fail(`duplicate NPC appearance runtime URL: ${url}`);
        urls.add(url);
      }
      verifyModelBytes({
        modelRoot,
        runtimeRoot,
        relativePath: standingFile,
        expectedHash: standingSha256,
        label: `${label} standing`,
      });
      verifyModelBytes({
        modelRoot,
        runtimeRoot,
        relativePath: downedFile,
        expectedHash: downedSha256,
        label: `${label} downed`,
      });
      if (
        !Array.isArray(raw.animationClips) ||
        raw.animationClips.length === 0
      ) {
        fail(`${label}.animationClips must be a non-empty array`);
      }
      const animationClips = raw.animationClips.map((clip, index) =>
        nonempty(clip, `${label}.animationClips[${index}]`, 120)
      );
      if (new Set(animationClips).size !== animationClips.length) {
        fail(`${label}.animationClips must be unique`);
      }
      return {
        releaseId: release.releaseId,
        manifestId: selected.manifestId,
        assetRef: selected.assetRef,
        displayName: selected.displayName,
        rulesRef: null,
        sourceName: nonempty(raw.source, `${label}.source`, 160),
        sourcePack: nonempty(raw.sourcePack, `${label}.sourcePack`, 160),
        standingUrl,
        downedUrl,
        standingSha256,
        downedSha256,
        animationClips,
        jointCount: raw.jointCount,
        pose: nonempty(raw.pose, `${label}.pose`, 1000),
        rootWrapper: nonempty(raw.rootWrapper, `${label}.rootWrapper`, 1000),
        forwardAxis: nonempty(raw.forwardAxis, `${label}.forwardAxis`, 120),
        ...(Object.hasOwn(raw, 'look')
          ? { look: parseLook(raw.look, `${label}.look`) }
          : {}),
      };
    })
  );
  appearances.sort((left, right) =>
    left.assetRef.localeCompare(right.assetRef)
  );
  const byRef = new Map(
    appearances.map((appearance) => [appearance.assetRef, appearance])
  );
  const lookTuples = new Set();
  for (const appearance of appearances) {
    if (!appearance.look) continue;
    const family = byRef.get(appearance.look.familyRef);
    if (!family || family.look?.familyRef !== family.assetRef)
      fail(`missing selected default look for ${appearance.assetRef}`);
    const tuple = JSON.stringify([
      appearance.look.familyRef,
      appearance.look.style,
      appearance.look.skinPalette,
    ]);
    if (lookTuples.has(tuple))
      fail(`duplicate style/skin choice for ${appearance.look.familyRef}`);
    lookTuples.add(tuple);
  }
  const fittedBodyFiles = new Set();
  const weaponSets = selection.weaponSets.map((selected) => {
    const label = `fitted weapon body ${selected.manifestId}`;
    const raw = manifest.npcs[selected.manifestId];
    if (
      !raw ||
      raw.assetRef !== selected.assetRef ||
      raw.sha256 !== selected.standingSha256
    ) {
      fail(`${label} does not match the selected exact appearance/body`);
    }
    const bodyFile = safeNpcRuntimePath(raw.file, `${label}.file`);
    if (fittedBodyFiles.has(bodyFile))
      fail(`duplicate fitted body URL: ${bodyFile}`);
    fittedBodyFiles.add(bodyFile);
    verifyModelBytes({
      modelRoot,
      runtimeRoot,
      relativePath: bodyFile,
      expectedHash: selected.standingSha256,
      label,
    });
    const catalogFile = safeNpcRuntimePath(
      raw.weapons?.file,
      `${label}.weapons.file`,
      '.json'
    );
    if (raw.weapons?.sha256 !== selected.catalogSha256) {
      fail(`${label} weapon catalog does not match selected SHA-256`);
    }
    verifyModelBytes({
      modelRoot,
      runtimeRoot,
      relativePath: catalogFile,
      expectedHash: selected.catalogSha256,
      label: `${label} catalog`,
    });
    const { value: catalog } = readJsonFile(
      containedRegularFile(modelRoot, catalogFile, `${label} catalog`),
      `${label} catalog`
    );
    exactObject(
      catalog,
      ['schemaVersion', 'appearance', 'body', 'weapons'],
      `${label} catalog`
    );
    exactObject(catalog.body, ['file', 'sha256'], `${label} catalog body`);
    if (
      catalog.schemaVersion !== 1 ||
      catalog.appearance !== selected.assetRef ||
      catalog.body.file !== bodyFile ||
      catalog.body.sha256 !== selected.standingSha256
    ) {
      fail(`${label} catalog is not bound to the selected exact body`);
    }
    if (!Array.isArray(catalog.weapons) || catalog.weapons.length === 0) {
      fail(`${label} weapons must be a non-empty array`);
    }
    const refs = new Set();
    const weapons = catalog.weapons.map((weapon, index) => {
      const entry = `${label} weapons[${index}]`;
      exactObject(weapon, ['ref', 'asset', 'sha256', 'socket'], entry);
      const ref = nonempty(weapon.ref, `${entry}.ref`);
      if (!/^dnd5e:weapons:[a-z0-9]+(?:-[a-z0-9]+)*$/.test(ref)) {
        fail(`${entry}.ref must be an exact weapon reference`);
      }
      if (refs.has(ref)) fail(`${entry} duplicate weapon reference: ${ref}`);
      refs.add(ref);
      const file = safeNpcRuntimePath(weapon.asset, `${entry}.asset`);
      const hash = sha256(weapon.sha256, `${entry}.sha256`);
      verifyModelBytes({
        modelRoot,
        runtimeRoot,
        relativePath: file,
        expectedHash: hash,
        label: entry,
      });
      exactObject(
        weapon.socket,
        [
          'bone',
          'boneUnitMeters',
          'positionMeters',
          'rotationQuaternion',
          'scale',
        ],
        `${entry}.socket`
      );
      const socket = weapon.socket;
      nonempty(socket.bone, `${entry}.socket.bone`, 120);
      for (const key of ['boneUnitMeters', 'scale']) {
        if (!Number.isFinite(socket[key]) || socket[key] <= 0)
          fail(`${entry}.socket.${key} must be positive and finite`);
      }
      for (const [key, length] of [
        ['positionMeters', 3],
        ['rotationQuaternion', 4],
      ]) {
        if (
          !Array.isArray(socket[key]) ||
          socket[key].length !== length ||
          socket[key].some((v) => !Number.isFinite(v))
        ) {
          fail(`${entry}.socket.${key} must be a finite ${length}-tuple`);
        }
      }
      if (Math.abs(Math.hypot(...socket.rotationQuaternion) - 1) > 0.0001) {
        fail(`${entry}.socket.rotationQuaternion must be normalized`);
      }
      return {
        weaponRef: ref,
        itemRef: ref.replace('dnd5e:weapons:', 'dnd5e:item:'),
        weaponUrl: RUNTIME_URL_ROOT + file,
        weaponSha256: hash,
        socket,
      };
    });
    return {
      appearanceRef: selected.assetRef,
      bodyUrl: RUNTIME_URL_ROOT + bodyFile,
      bodySha256: selected.standingSha256,
      catalogSha256: selected.catalogSha256,
      weapons,
    };
  });
  weaponSets.sort((left, right) =>
    left.appearanceRef.localeCompare(right.appearanceRef)
  );
  const profileIds = new Set();
  const activityBodies = new Set();
  const activityProfiles = selection.activityProfiles.map((selected) => {
    verifyModelBytes({
      modelRoot,
      runtimeRoot,
      relativePath: selected.file,
      expectedHash: selected.sha256,
      label: 'activity profile',
    });
    const { value } = readJsonFile(
      containedRegularFile(modelRoot, selected.file, 'activity profile'),
      'activity profile'
    );
    const profile = parseNpcActivityProfile({ value, appearances });
    verifyModelBytes({
      modelRoot,
      runtimeRoot,
      relativePath: value.library.file,
      expectedHash: value.library.sha256,
      label: 'activity library',
    });
    if (profileIds.has(profile.id)) fail('duplicate activity profile');
    profileIds.add(profile.id);
    for (const body of profile.appearances) {
      if (activityBodies.has(body.assetRef)) fail('duplicate activity body');
      activityBodies.add(body.assetRef);
    }
    return profile;
  });
  return {
    manifestSha256: hashBytes(manifestBytes),
    appearances,
    weaponSets,
    activityProfiles,
  };
}

function villageRecipe(
  providerRoot,
  runtimeRoot,
  expected,
  appearances,
  rosterHash,
  realmsHash,
  fantasyHash,
  coverageHash,
  profiles,
  retargetHash,
  goblinFitHash,
  warcampFitHash,
  largeHeadFitHash
) {
  if (largeHeadFitHash !== undefined && warcampFitHash === undefined)
    fail('Large head fits require the head fit roster');
  if (warcampFitHash !== undefined && goblinFitHash === undefined)
    fail('War Camp fits require the goblin roster');
  if (goblinFitHash !== undefined && retargetHash === undefined)
    fail('Goblin fit requires retargets');
  if (retargetHash !== undefined && coverageHash === undefined)
    fail('Retargets require the coverage release');
  if (coverageHash !== undefined && fantasyHash === undefined)
    fail('Coverage requires the complete fantasy roster');
  if (fantasyHash !== undefined && realmsHash === undefined)
    fail('Fantasy requires modular roster support');
  if (realmsHash !== undefined && rosterHash === undefined)
    fail('Realms require the shared modular roster');
  if (expected === undefined && rosterHash !== undefined)
    fail('Village roster requires its parts recipe');
  if (expected === undefined) return;
  const modelRoot = resolve(providerRoot, PROVIDER_MODEL_ROOT);
  const folder = 'npcs/looks/village-v1/';
  function checked(file, hash, directory = folder) {
    const relativePath = directory + file;
    verifyModelBytes({
      modelRoot,
      runtimeRoot,
      relativePath,
      expectedHash: sha256(hash, file),
      label: `Village ${file}`,
    });
    return containedRegularFile(modelRoot, relativePath, file);
  }
  const recipe = readJsonFile(
    checked('recipe.json', expected),
    'Village recipe'
  ).value;
  const parts = readJsonFile(
    checked('parts.json', recipe.partsSha256),
    'Village parts'
  ).value;
  if (
    recipe.family !== 'dnd5e:npcs:village:male-01' ||
    !appearances.some((a) => a.assetRef === recipe.family) ||
    recipe.prefix !== recipe.family + '-v1-'
  )
    fail('Invalid Village v1 family');
  const files = [
    'standing.glb',
    'downed.glb',
    'outfit-01.png',
    'outfit-02.png',
    'outfit-03.png',
    'outfit-04.png',
  ];
  exactObject(parts.sha256, files, 'Village resources');
  for (const file of files) checked(file, parts.sha256[file]);
  if (
    JSON.stringify(Object.values(parts.outfits)) !==
    JSON.stringify(files.slice(2))
  )
    fail('Invalid Village outfit maps');
  const names = [parts.body, ...parts.hair, ...parts.beard];
  if (
    new Set(names).size !== 10 ||
    names.some((key) => !Number.isFinite(parts.groundShift[key]))
  )
    fail('Invalid Village slots');
  const base = { ...recipe, ...parts, root: RUNTIME_URL_ROOT + folder };
  if (rosterHash === undefined) return base;
  const directory = 'npcs/looks/village-roster-v1/';
  const roster = readJsonFile(
    checked('roster.json', rosterHash, directory),
    'Village roster'
  ).value;
  if (
    roster.partsSha256 !== recipe.partsSha256 ||
    !Array.isArray(roster.bodies) ||
    roster.bodies.length !== 7
  )
    fail('Wrong Village roster or rig');
  const used = new Set(appearances.map((a) => a.assetRef));
  const nodes = new Set(names);
  for (const body of roster.bodies) {
    const match = /^SM_Chr_(Female|Male)_(0[1-4])$/.exec(body.body);
    if (
      !match ||
      body.family !==
        `dnd5e:npcs:village:${match[1].toLowerCase()}-${match[2]}` ||
      used.has(body.family) ||
      nodes.has(body.body) ||
      !parts.hair.includes(body.defaultHair)
    )
      fail('Invalid or duplicate Village roster body');
    nonempty(body.displayName, 'Village name', 64);
    nodes.add(body.body);
    used.add(body.family);
  }
  if ([...nodes].some((node) => !Number.isFinite(roster.groundShift[node])))
    fail('Missing Village ground offset');
  for (const file of ['standing.glb', 'downed.glb'])
    checked(file, roster.sha256[file], directory);
  const result = {
    ...base,
    roster: { ...roster, root: RUNTIME_URL_ROOT + directory },
  };
  if (realmsHash === undefined) return result;
  function retarget() {
    const root = 'npcs/looks/retarget-v1/';
    const { files, groups, upgrades } = readJsonFile(
      checked('retarget.json', retargetHash, root),
      'Target-specific motion'
    ).value;
    if (
      groups.length !== 70 ||
      upgrades
        .map((g) => g.id)
        .sort()
        .join() !== 'dark-fantasy,dungeons-realms'
    )
      fail('Unexpected retarget groups');
    const resources = [];
    for (const group of [...groups, ...upgrades]) {
      const { id, bodies, groundShift } = group;
      if (!/^[a-z0-9-]+$/.test(id) || !group.native)
        fail('Unexpected retarget ID');
      const standing = `${id}-standing.glb`;
      resources.push(standing, `${id}-downed.glb`);
      if (upgrades.includes(group)) {
        const profile = profiles.find((p) =>
          p.standingHashes?.includes(group.baseHash)
        );
        if (!profile || profile.jointCount !== group.jointCount)
          fail('Missing verified head extension binding');
        profile.standingHashes.push(files[standing]);
      } else {
        if (
          bodies.length !== 1 ||
          bodies[0].family !== `dnd5e:npcs:retarget:${id}` ||
          used.has(bodies[0].family) ||
          !group.clips.includes('Walk_Forward') ||
          !group.clips.some((c) => /idle/i.test(c))
        )
          fail('Invalid retarget pair');
        used.add(bodies[0].family);
        resources.push(`${id}-01_A.png`);
      }
      for (const b of bodies) {
        if (
          !['', ...b.hair].includes(b.defaultHair) ||
          !['', ...b.beards].includes(b.defaultBeard) ||
          !['', ...b.ears].includes(b.ear) ||
          [b.body, ...b.hair, ...b.beards, ...b.ears].some(
            (n) => !Number.isFinite(groundShift[n])
          )
        )
          fail('Invalid retarget fit');
      }
    }
    exactObject(files, resources, 'Retarget resources');
    for (const file of resources) checked(file, files[file], root);
    const result = { root: RUNTIME_URL_ROOT + root, files, groups, upgrades };
    if (goblinFitHash === undefined) return result;
    function fit(name, hash, models, count) {
      const directory = `npcs/looks/${name}-fit-v1/`;
      const fitted = readJsonFile(
        checked('fit.json', hash, directory),
        `${name} fits`
      ).value;
      if (models.length !== count) fail(`Unexpected ${name} roster`);
      const pairs = models.flatMap((g) => [
        `${g.id}-standing.glb`,
        `${g.id}-downed.glb`,
      ]);
      exactObject(fitted, pairs, `${name} fits`);
      for (const file of pairs) checked(file, fitted[file], directory);
      return { root: RUNTIME_URL_ROOT + directory, files: fitted };
    }
    const goblinFit = fit(
      'goblin',
      goblinFitHash,
      groups.filter(
        (g) =>
          g.pack === 'Dungeon Pack' &&
          g.bodies[0].hair.includes('Goblin_Hair_01')
      ),
      6
    );
    if (warcampFitHash === undefined) return { ...result, goblinFit };
    const warcampFit = fit(
      'warcamp',
      warcampFitHash,
      groups.filter((g) => g.pack === 'Goblin War Camp'),
      2
    );
    const headFits = [warcampFit];
    if (largeHeadFitHash !== undefined) {
      const ids = new Set([
        'bosszombies-zombieboss-slobber-01',
        'fantasy-village-barmaid-01',
        'fantasy-village-butcher-01',
      ]);
      headFits.push(
        fit(
          'large-head',
          largeHeadFitHash,
          groups.filter((g) => ids.has(g.id)),
          ids.size
        )
      );
    }
    return { ...result, goblinFit, headFits };
  }
  function coverage() {
    const root = 'npcs/looks/coverage-v1/';
    const { groups, embedded, files, motion } = readJsonFile(
      checked('coverage.json', coverageHash, root),
      'Cast coverage'
    ).value;
    const counts = new Map([
      ['dungeons-realms', 9],
      ['prototype', 6],
      ['kingdom-extra', 3],
    ]);
    const resources = [
      'animated-armor-open-helm-downed.glb',
      'bartender-01-downed.glb',
      'kingdom.glb',
      'warcamp.glb',
    ];
    for (const g of groups) {
      if (
        !counts.has(g.id) ||
        g.bodies.length !== counts.get(g.id) ||
        !g.native ||
        g.maps.join() !== '01_A' ||
        g.jointCount !== (g.id === 'dungeons-realms' ? 50 : 55)
      )
        fail('Wrong Cast coverage group');
      counts.delete(g.id);
      resources.push(
        ...['standing.glb', 'downed.glb', '01_A.png'].map(
          (file) => `${g.id}-${file}`
        )
      );
      for (const row of g.bodies) {
        if (
          !row.family.startsWith(`dnd5e:npcs:${g.id}:`) ||
          used.has(row.family) ||
          !Number.isFinite(g.groundShift[row.body]) ||
          row.hair.length ||
          row.beards.length ||
          row.ears.length
        )
          fail('Invalid native Cast body');
        used.add(row.family);
      }
    }
    if (counts.size || embedded.length !== 12 || motion.length !== 2)
      fail('Incomplete Cast coverage');
    exactObject(files, resources, 'Cast resources');
    for (const file of resources) checked(file, files[file], root);
    // Existing rules/weapon bindings are not author-selectable identities.
    // Approve the same geometry under distinct presentation-only IDs.
    const presentationRefs = new Map([
      [
        'dnd5e:npcs:skeleton:soldier-01',
        'dnd5e:npcs:dungeon:skeleton-soldier-01',
      ],
      ['dnd5e:npcs:thug:01', 'dnd5e:npcs:kingdom-extra:headsman-01'],
      ['dnd5e:npcs:bandit:01', 'dnd5e:npcs:pirate-pack:seaman-01'],
    ]);
    const entries = embedded.map(({ standing, downed, ...entry }) => {
      const assetRef = presentationRefs.get(entry.assetRef) ?? entry.assetRef;
      if (
        used.has(assetRef) ||
        !entry.assetRef.startsWith('dnd5e:npcs:') ||
        !/^npcs\/[a-z0-9-]+\.glb$/.test(standing) ||
        !/^npcs\/(looks\/coverage-v1\/)?[a-z0-9-]+-downed\.glb$/.test(downed) ||
        !entry.animationClips.includes('Walk_Forward') ||
        !entry.animationClips.some((c) => /idle/i.test(c))
      )
        fail('Unexpected embedded Cast body');
      used.add(assetRef);
      checked(standing, entry.standingSha256, '');
      checked(downed, entry.downedSha256, '');
      return {
        ...entry,
        assetRef,
        manifestId: entry.assetRef,
        releaseId: 'coverage-v1',
        rulesRef: null,
        pose: 'Embedded gait with static downed sibling.',
        rootWrapper: 'Source runtime wrapper',
        forwardAxis: '+Z',
        standingUrl: RUNTIME_URL_ROOT + standing,
        downedUrl: RUNTIME_URL_ROOT + downed,
      };
    });
    const bound = new Set();
    for (const extension of motion) {
      const profile = profiles.find((p) => p.id === extension.id);
      if (
        !profile ||
        profile.library.sha256 !== extension.baseSha256 ||
        !['kingdom.glb', 'warcamp.glb'].includes(extension.file)
      )
        fail('Unverified motion donor');
      const clips = [...profile.library.clips];
      for (const [ref, a] of Object.entries(extension.activities)) {
        if (
          !/^dnd5e:activities:[a-z-]+$/.test(ref) ||
          Object.hasOwn(profile.activities, ref) ||
          a.moving
        )
          fail('Unexpected gesture');
        clips.push(a.enter, a.sustain, a.exit);
      }
      if (
        new Set(clips).size !== 48 ||
        clips.sort().join() !== [...extension.clips].sort().join()
      )
        fail('Missing Cast motion phase');
      for (const hash of extension.standing) {
        sha256(hash, 'standing body');
        if (bound.has(hash)) fail('Ambiguous Cast rig');
        bound.add(hash);
      }
      profile.activities = { ...profile.activities, ...extension.activities };
      profile.library = {
        url: RUNTIME_URL_ROOT + root + extension.file,
        sha256: files[extension.file],
        clips: extension.clips,
      };
      profile.standingHashes = extension.standing;
    }
    return { root: RUNTIME_URL_ROOT + root, groups, files, entries };
  }
  function packRelease(name, hash) {
    const native = name === 'fantasy';
    const root = `npcs/looks/${name}-v1/`;
    const release = readJsonFile(
      checked(`${name}.json`, hash, root),
      `${name} rosters`
    ).value;
    const counts = native
      ? new Map([
          ['dark-fantasy', 13],
          ['fantasy-characters', 12],
          ['fantasy-rivals', 8],
        ])
      : new Map([
          ['viking', 10],
          ['elven', 11],
          ['pirate', 17],
        ]);
    const resources = [];
    for (const group of release.groups) {
      const { id, bodies, maps, groundShift } = group;
      if (
        !counts.has(id) ||
        bodies.length !== counts.get(id) ||
        !maps.includes('01_A') ||
        maps.some((code) => !/^0[1-5]_[ABCD]$/.test(code)) ||
        Boolean(group.native) !== native
      )
        fail('Unexpected realm roster or palette');
      if (native) {
        const letters = id === 'fantasy-rivals' ? 'ABCD' : 'ABC';
        const expected = Array.from(
          { length: id === 'fantasy-characters' ? 5 : 4 },
          (_, i) => [...letters].map((letter) => `0${i + 1}_${letter}`)
        ).flat();
        if (
          group.jointCount !== (id === 'dark-fantasy' ? 50 : 55) ||
          maps.join() !== expected.join()
        )
          fail('Unexpected native binding or atlas');
      }
      counts.delete(id);
      resources.push(
        `${id}-standing.glb`,
        `${id}-downed.glb`,
        ...maps.map((code) => `${id}-${code}.png`)
      );
      for (const row of bodies) {
        if (
          !/^(SM_Chr_|SK_Character_)[A-Za-z0-9_]+$/.test(row.body) ||
          (native &&
            (row.hair.length ||
              row.beards.length ||
              row.ears.length ||
              row.cells)) ||
          row.family !==
            `dnd5e:npcs:${id}:${row.body
              .replace(/^(SM_Chr_|SK_Character_)/, '')
              .toLowerCase()
              .replaceAll('_', '-')}` ||
          used.has(row.family)
        )
          fail('Invalid realm family');
        used.add(row.family);
        if (
          !['', ...row.hair].includes(row.defaultHair) ||
          !['', ...row.beards].includes(row.defaultBeard) ||
          !['', ...row.ears].includes(row.ear) ||
          !Object.hasOwn(recipe.colors, row.color) ||
          [row.body, ...row.hair, ...row.beards, ...row.ears].some(
            (name) => !Number.isFinite(groundShift[name])
          )
        )
          fail('Invalid realm slots');
      }
    }
    if (counts.size) fail('Missing realm roster');
    exactObject(release.files, resources, 'Realm models and maps');
    for (const file of resources) checked(file, release.files[file], root);
    return { ...release, root: RUNTIME_URL_ROOT + root };
  }
  return {
    ...result,
    realms: packRelease('realms', realmsHash),
    ...(coverageHash === undefined ? {} : { coverage: coverage() }),
    ...(retargetHash === undefined ? {} : { retarget: retarget() }),
    ...(fantasyHash === undefined
      ? {}
      : { fantasy: packRelease('fantasy', fantasyHash) }),
  };
}

const q = (value) => JSON.stringify(value);

export function renderNpcAppearanceCatalogModule({
  commit,
  manifestSha256,
  selectionSha256,
  releases,
  appearances,
  weaponSets = [],
  activityProfiles = [],
  village,
}) {
  const entries = appearances
    .map(
      (appearance) =>
        `  ${q(appearance.assetRef)}: Object.freeze({\n${[
          ['releaseId', appearance.releaseId],
          ['manifestId', appearance.manifestId],
          ['assetRef', appearance.assetRef],
          ['displayName', appearance.displayName],
          ['rulesRef', null],
          ['sourceName', appearance.sourceName],
          ['sourcePack', appearance.sourcePack],
          ['standingUrl', appearance.standingUrl],
          ['downedUrl', appearance.downedUrl],
          ['standingSha256', appearance.standingSha256],
          ['downedSha256', appearance.downedSha256],
        ]
          .map(([key, value]) => `    ${key}: ${q(value)},`)
          .join(
            '\n'
          )}\n    animationClips: Object.freeze(${q(appearance.animationClips)}),\n    jointCount: ${q(appearance.jointCount)},\n    pose: ${q(appearance.pose)},\n    rootWrapper: ${q(appearance.rootWrapper)},\n    forwardAxis: ${q(appearance.forwardAxis)},\n${appearance.look ? `    look: Object.freeze(${q(appearance.look)}),\n` : ''}  }),`
    )
    .join('\n');
  const source = `// Generated by scripts/generate-npc-appearance-catalog.mjs. Do not edit.\n\nimport type { MainHandSocket } from '../components/hex-grid/mainHandPresentation';\nimport type { NpcActivityProfile } from '../npc-activities/activityTypes';\n${village ? `import { createVillageCatalog } from '../npc-appearances/villageLooks';` : ''}\nexport const GENERATED_NPC_APPEARANCE_PROVIDER = Object.freeze({\n  commit: ${q(commit)},\n  manifestSha256: ${q(manifestSha256)},\n  selectionSha256: ${q(selectionSha256)},\n  releases: Object.freeze(${q(releases)}),\n});\n\nexport interface GeneratedNpcAppearance {\n  readonly releaseId: string;\n  readonly manifestId: string;\n  readonly assetRef: string;\n  readonly displayName: string;\n  readonly rulesRef: null;\n  readonly sourceName: string;\n  readonly sourcePack: string;\n  readonly standingUrl: string;\n  readonly downedUrl: string;\n  readonly standingSha256: string;\n  readonly downedSha256: string;\n  readonly animationClips: readonly string[];\n  readonly jointCount: number;\n  readonly pose: string;\n  readonly rootWrapper: string;\n  readonly forwardAxis: string;\n  readonly look?: { readonly familyRef: string; readonly style: string; readonly skinPalette: string };\n}\n\nexport interface GeneratedNpcWeapon {\n  readonly weaponRef: string;\n  readonly itemRef: string;\n  readonly weaponUrl: string;\n  readonly weaponSha256: string;\n  readonly socket: MainHandSocket;\n}\n\nexport interface GeneratedNpcWeaponSet {\n  readonly appearanceRef: string;\n  readonly bodyUrl: string;\n  readonly bodySha256: string;\n  readonly catalogSha256: string;\n  readonly weapons: readonly GeneratedNpcWeapon[];\n}\n\n/** Exact standing-body fits, governed by the same NPC provider pin. */\nexport const NPC_WEAPON_SETS: readonly GeneratedNpcWeaponSet[] = Object.freeze(${q(weaponSets)} as const);\n\nexport const NPC_ACTIVITY_PROFILES: readonly NpcActivityProfile[] = Object.freeze(${q(activityProfiles)} as const);\n\nexport interface NpcAppearanceResolutionDiagnostic {\n  readonly assetRef: string;\n  readonly reason: 'unsupported-exact-asset-ref';\n}\n\nexport const GENERATED_NPC_APPEARANCES: Readonly<Record<string, GeneratedNpcAppearance>> = Object.freeze({\n${entries}\n});\n\n/** Deterministic exact release selection; it is separate from every prop catalog. */\nexport const NPC_APPEARANCE_CATALOG: readonly GeneratedNpcAppearance[] =\n  Object.freeze(Object.values(GENERATED_NPC_APPEARANCES));\n${village ? `export const VILLAGE = createVillageCatalog(${q(village)},NPC_APPEARANCE_CATALOG);` : ''}\n/** Exact-only lookup. It never substitutes an appearance or rules identity. */\nexport function resolveNpcAppearance(\n  assetRef: string,\n  onDiagnostic?: (diagnostic: NpcAppearanceResolutionDiagnostic) => void\n): GeneratedNpcAppearance | undefined {\n  const appearance = Object.hasOwn(GENERATED_NPC_APPEARANCES, assetRef)\n    ? GENERATED_NPC_APPEARANCES[assetRef]\n    : ${village ? 'VILLAGE.looks.get(assetRef) ?? VILLAGE.realms.get(assetRef) ?? VILLAGE.embedded.get(assetRef)' : 'undefined'};\n  if (!appearance) {\n    onDiagnostic?.({ assetRef, reason: 'unsupported-exact-asset-ref' });\n  }\n  return appearance;\n}\n`;
  return execFileSync(
    process.execPath,
    [PRETTIER_CLI, '--stdin-filepath', GENERATED_FORMAT_PATH],
    { encoding: 'utf8', input: source }
  );
}

export function generateNpcAppearanceCatalog({
  providerRoot,
  selectionPath,
  outputPath,
  runtimeRoot,
  check = false,
}) {
  if (lstatSync(providerRoot).isSymbolicLink()) {
    fail('provider root must not be a symlink');
  }
  const canonicalProvider = realpathSync(providerRoot);
  const commit = cleanProviderCommit(canonicalProvider);
  const selection = parseSelection(selectionPath);
  const manifest = parseManifest(
    canonicalProvider,
    runtimeRoot ? realpathSync(runtimeRoot) : undefined,
    selection
  );
  const releases = selection.releases.map(({ releaseId }) => releaseId);
  const source = renderNpcAppearanceCatalogModule({
    commit,
    manifestSha256: manifest.manifestSha256,
    selectionSha256: selection.selectionSha256,
    releases,
    appearances: manifest.appearances,
    weaponSets: manifest.weaponSets,
    activityProfiles: manifest.activityProfiles,
    village: villageRecipe(
      canonicalProvider,
      runtimeRoot,
      selection.villageRecipeSha256,
      manifest.appearances,
      selection.villageRosterSha256,
      selection.realmsSha256,
      selection.fantasySha256,
      selection.coverageSha256,
      manifest.activityProfiles,
      selection.retargetSha256,
      selection.goblinFitSha256,
      selection.warcampFitSha256,
      selection.largeHeadFitSha256
    ),
  });
  if (
    source.includes(canonicalProvider) ||
    source.includes(MANIFEST_RELATIVE)
  ) {
    fail('generated output leaked provider path identity');
  }
  if (check) {
    let current;
    try {
      current = readFileSync(outputPath, 'utf8');
    } catch {
      fail(`generated catalog is missing: ${outputPath}`);
    }
    if (current !== source) {
      fail('generated catalog is stale; run assets:sync:bump');
    }
  } else {
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, source);
  }
  return {
    providerCommit: commit,
    manifestSha256: manifest.manifestSha256,
    selectionSha256: selection.selectionSha256,
    releaseCount: releases.length,
    appearanceCount: manifest.appearances.length,
  };
}

function argument(name, required = true) {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  if (required && (!value || value.startsWith('--'))) fail(`missing ${name}`);
  return value;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const receipt = generateNpcAppearanceCatalog({
    providerRoot: argument('--provider-root'),
    selectionPath: argument('--selection'),
    outputPath: argument('--output'),
    runtimeRoot: argument('--runtime-root', false),
    check: process.argv.includes('--check'),
  });
  console.log(
    `NPC appearance catalog: ${receipt.appearanceCount} exact appearances from ${receipt.releaseCount} release(s), pinned to ${receipt.providerCommit}`
  );
}

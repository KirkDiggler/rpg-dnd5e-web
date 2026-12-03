// The schema3 target/compatibility/recommendation wire. Geometry validation belongs
// to the exact model adapter; these names alone never certify a loaded model.
const NAME = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
// GLTFLoader preserves material names literally, unlike node identifiers.
const MATERIAL_NAME = /^(?=.*\S)[^\p{C}\p{Zl}\p{Zp}]+$/u;
const SHA = /^[a-f0-9]{64}$/;
const COLLECTION =
  /^dnd5e:material-collection:[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:_[a-z0-9]+)*$/;
const ASSET =
  /^dnd5e:(?:props:[a-z0-9]+(?:-[a-z0-9]+)*|(?:props|env):[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:[-_][a-z0-9]+)*)$/;
function fail(message) {
  throw new Error(`World material catalog: ${message}`);
}
function keys(value, expected, path) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    expected.some((key) => !Object.hasOwn(value, key)) ||
    Object.keys(value).some((key) => !expected.includes(key))
  )
    fail(`${path} has invalid fields`);
}
function pattern(value, regex, path) {
  if (typeof value !== 'string' || !regex.test(value))
    fail(`${path} is invalid`);
  return value;
}
function rows(value, path) {
  if (!Array.isArray(value) || !value.length)
    fail(`${path} must be a nonempty array`);
  return value;
}
function references(value, known, path) {
  const result = rows(value, path);
  if (result.some((ref) => typeof ref !== 'string' || !known.has(ref)))
    fail(`${path} has an unknown reference`);
  if (new Set(result).size !== result.length)
    fail(`${path} has duplicate references`);
  return [...result];
}

function appearanceGroups(value, compatible, path) {
  const seen = new Set();
  let originals = 0;
  const groups = rows(value, path).map((row, index) => {
    const at = `${path}[${index}]`;
    keys(row, ['original', 'materialRefs'], at);
    if (
      typeof row.original !== 'boolean' ||
      !Array.isArray(row.materialRefs) ||
      (!row.original && !row.materialRefs.length)
    )
      fail(`${at} is invalid`);
    if (row.original) originals++;
    const materialRefs = row.materialRefs.map((ref) => {
      if (typeof ref !== 'string' || !compatible.has(ref) || seen.has(ref))
        fail(`${path} has an unknown, incompatible or duplicate reference`);
      seen.add(ref);
      return ref;
    });
    return { original: row.original, materialRefs };
  });
  if (originals !== 1 || seen.size !== compatible.size)
    fail(
      `${path} must partition compatible references with one Original group`
    );
  return groups;
}

/** Typed metadata views of the same material catalog, never a second source.
 * @param {{collections: unknown, bindings: unknown, atlasRefs: Set<string>, atlasFamilies: Set<string>, atlasMaterialFamilies?: Map<string,string>}} input
 * @returns {{collections: import('./worldMaterialTypes').WorldMaterialCollection[], bindings: import('./worldMaterialTypes').WorldAtlasBinding[]}}
 */
export function parseWorldAtlasMetadata({
  collections,
  bindings,
  atlasRefs,
  atlasFamilies,
  atlasMaterialFamilies,
}) {
  if (!atlasRefs.size) fail('schema3 must include atlas choices');
  const collectionRefs = new Set();
  const parsedCollections = rows(collections, 'collections').map(
    (row, index) => {
      const at = `collections[${index}]`;
      keys(row, ['ref', 'displayName', 'materials'], at);
      const ref = pattern(row.ref, COLLECTION, `${at}.ref`);
      if (collectionRefs.has(ref)) fail(`duplicate collection ref: ${ref}`);
      collectionRefs.add(ref);
      if (
        typeof row.displayName !== 'string' ||
        !row.displayName.trim() ||
        row.displayName !== row.displayName.trim() ||
        /[\p{C}\p{Zl}\p{Zp}]/u.test(row.displayName)
      )
        fail(`${at}.displayName is invalid`);
      return {
        ref,
        displayName: row.displayName,
        materials: references(row.materials, atlasRefs, `${at}.materials`),
      };
    }
  );
  const assetRefs = new Set();
  const parsedBindings = rows(bindings, 'bindings').map((row, index) => {
    const at = `bindings[${index}]`;
    keys(row, ['assetRef', 'glbSha256', 'surfaces'], at);
    const assetRef = pattern(row.assetRef, ASSET, `${at}.assetRef`);
    if (assetRefs.has(assetRef)) fail(`duplicate asset binding: ${assetRef}`);
    assetRefs.add(assetRef);
    const glbSha256 = pattern(row.glbSha256, SHA, `${at}.glbSha256`);
    const ids = new Set(),
      targets = new Set();
    const surfaces = rows(row.surfaces, `${at}.surfaces`).map((surface, si) => {
      const path = `${at}.surfaces[${si}]`;
      keys(
        surface,
        [
          'id',
          'node',
          'material',
          'texCoord',
          'defaultBaseColorSha256',
          'sampler',
          'compatibleFamilies',
          'suggestedCollections',
          ...(surface && Object.hasOwn(surface, 'appearanceGroups')
            ? ['appearanceGroups']
            : []),
        ],
        path
      );
      const id = pattern(surface.id, NAME, `${path}.id`);
      const node = pattern(surface.node, NAME, `${path}.node`);
      const material = pattern(
        surface.material,
        MATERIAL_NAME,
        `${path}.material`
      );
      if (material !== material.trim()) fail(`${path}.material is padded`);
      const target = JSON.stringify([node, material]);
      if (ids.has(id) || targets.has(target))
        fail(`${path} has duplicate surface scope`);
      ids.add(id);
      targets.add(target);
      if (
        !Number.isInteger(surface.texCoord) ||
        surface.texCoord < 0 ||
        surface.texCoord > 3
      )
        fail(`${path}.texCoord is invalid`);
      const defaultBaseColorSha256 = pattern(
        surface.defaultBaseColorSha256,
        SHA,
        `${path}.defaultBaseColorSha256`
      );
      keys(
        surface.sampler,
        ['wrapS', 'wrapT', 'magFilter', 'minFilter'],
        `${path}.sampler`
      );
      const sampler = {};
      for (const [key, allowed] of Object.entries({
        wrapS: [33071, 33648, 10497],
        wrapT: [33071, 33648, 10497],
        magFilter: [9728, 9729],
        minFilter: [9728, 9729, 9984, 9985, 9986, 9987],
      })) {
        const value = surface.sampler[key];
        if (!Number.isInteger(value) || !allowed.includes(value))
          fail(`${path}.sampler.${key} is invalid`);
        sampler[key] = value;
      }
      const compatibleFamilies = references(
        surface.compatibleFamilies,
        atlasFamilies,
        `${path}.compatibleFamilies`
      );
      let grouped = {};
      if (Object.hasOwn(surface, 'appearanceGroups')) {
        if (
          !(atlasMaterialFamilies instanceof Map) ||
          atlasMaterialFamilies.size !== atlasRefs.size ||
          [...atlasRefs].some((ref) => !atlasMaterialFamilies.has(ref))
        )
          fail(
            `${path}.appearanceGroups needs complete material family identities`
          );
        const compatible = new Set(
          [...atlasMaterialFamilies]
            .filter(([, family]) => compatibleFamilies.includes(family))
            .map(([ref]) => ref)
        );
        grouped = {
          appearanceGroups: appearanceGroups(
            surface.appearanceGroups,
            compatible,
            `${path}.appearanceGroups`
          ),
        };
      }
      return {
        id,
        node,
        material,
        texCoord: surface.texCoord,
        defaultBaseColorSha256,
        sampler,
        compatibleFamilies,
        ...grouped,
        suggestedCollections: references(
          surface.suggestedCollections,
          collectionRefs,
          `${path}.suggestedCollections`
        ),
      };
    });
    return { assetRef, glbSha256, surfaces };
  });
  return { collections: parsedCollections, bindings: parsedBindings };
}

function channelCapability(value, path) {
  if (!value || !['absent', 'fixed', 'adjustable'].includes(value.kind))
    fail(`${path} has an invalid kind`);
  if (value.kind !== 'adjustable') {
    keys(value, ['kind'], path);
    return { kind: value.kind };
  }
  keys(value, ['kind', 'minMultiplier', 'maxMultiplier'], path);
  const { minMultiplier, maxMultiplier } = value;
  if (
    !Number.isFinite(minMultiplier) ||
    !Number.isFinite(maxMultiplier) ||
    minMultiplier <= 0 ||
    minMultiplier > 1 ||
    maxMultiplier < 1
  )
    fail(`${path} has an invalid interval`);
  return { kind: 'adjustable', minMultiplier, maxMultiplier };
}

/** Schema4 channel declarations only; source bytes/basis remain provider and
 * exact-model adapter checks. Returns detached known facts, never source paths.
 * @param {unknown} value
 * @returns {import('./materialChannelTypes').MaterialChannelBinding[]}
 */
export function parseMaterialChannelBindings(value) {
  if (!Array.isArray(value)) fail('channelBindings must be an array');
  const identities = new Set(),
    logical = new Map();
  return Array.from(value, (row, index) => {
    const at = `channelBindings[${index}]`;
    keys(row, ['assetRef', 'representation', 'glbSha256', 'targets'], at);
    const assetRef = pattern(
      row.assetRef,
      /^dnd5e:(?:(?:props|env):[a-z0-9-]+:[a-z0-9_]+|npcs:[a-z0-9][a-z0-9:-]*)$/,
      `${at}.assetRef`
    );
    if (!['model', 'standing', 'downed'].includes(row.representation))
      fail(`${at} has an invalid representation`);
    const glbSha256 = pattern(row.glbSha256, SHA, `${at}.glbSha256`);
    const identity = JSON.stringify([assetRef, row.representation]);
    if (identities.has(identity)) fail(`${at} has a duplicate representation`);
    identities.add(identity);
    const ids = new Set(),
      selectors = new Set();
    const targets = Array.from(
      rows(row.targets, `${at}.targets`),
      (target, ti) => {
        const path = `${at}.targets[${ti}]`;
        keys(target, ['id', 'label', 'selectors', 'normal', 'emissive'], path);
        const id = pattern(target.id, NAME, `${path}.id`);
        if (ids.has(id)) fail(`${path} has a duplicate target`);
        ids.add(id);
        if (
          typeof target.label !== 'string' ||
          !target.label.trim() ||
          target.label !== target.label.trim() ||
          /[\p{C}\p{Zl}\p{Zp}]/u.test(target.label)
        )
          fail(`${path} has an invalid label`);
        const selected = Array.from(
          rows(target.selectors, `${path}.selectors`),
          (selector, si) => {
            const where = `${path}.selectors[${si}]`;
            keys(selector, ['node', 'material'], where);
            const node = pattern(selector.node, NAME, `${where}.node`);
            const material = pattern(
              selector.material,
              NAME,
              `${where}.material`
            );
            const key = JSON.stringify([node, material]);
            if (selectors.has(key)) fail(`${where} has a duplicate selector`);
            selectors.add(key);
            return { node, material };
          }
        );
        return {
          id,
          label: target.label,
          selectors: selected,
          normal: channelCapability(target.normal, `${path}.normal`),
          emissive: channelCapability(target.emissive, `${path}.emissive`),
        };
      }
    );
    const signature = JSON.stringify(
      targets
        .map(({ id, label, normal, emissive }) => ({
          id,
          label,
          normal,
          emissive,
        }))
        .sort((a, b) => a.id.localeCompare(b.id))
    );
    if (logical.has(assetRef) && logical.get(assetRef) !== signature)
      fail(`${at} logical targets differ across representations`);
    logical.set(assetRef, signature);
    return { assetRef, representation: row.representation, glbSha256, targets };
  });
}

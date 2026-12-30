// @vitest-environment node
import { expect, it } from 'vitest';
import { CHARACTER_CUSTOMIZATION_CATALOG as catalog } from '../src/generated/characterCustomizationCatalog';
import { projectBodyVariants } from './generateCharacterCustomizationCatalog';
const bodies = catalog.profileOrder.flatMap((race) =>
  Object.values(catalog.profiles[race].bodies).map((b) => ({
    race,
    classRef: b.classRef,
    file: `${race}-${b.classRef}.glb`,
    baseSha256: b.sha256,
    sha256: 'a'.repeat(64),
    meshNames: catalog.outfits[
      b.classRef as keyof typeof catalog.outfits
    ].meshNames.map((x) => x.replace('_Male_', '_Female_')),
  }))
);
const project = (records: unknown[]) =>
  projectBodyVariants(
    {
      schemaVersion: 1,
      bodyRef: 'modular-fantasy-hero:body:female',
      facialHairDefault: { kind: 'none' },
      bodies: records,
    },
    catalog
  );
it('requires exactly one verified counterpart per base body and rejects redirects, drift and unrelated tint targets', () => {
  expect(project(bodies)).toHaveLength(48);
  expect(project(bodies)[0].facialHairDefault).toEqual({ kind: 'none' });
  expect(() => project(bodies.slice(1))).toThrow();
  for (const bad of [
    bodies[1],
    { ...bodies[0], file: '../body.glb' },
    { ...bodies[0], baseSha256: 'b'.repeat(64) },
    { ...bodies[0], meshNames: ['Head'] },
    { ...bodies[0], sha256: 'bad' },
  ])
    expect(() => project([bad, ...bodies.slice(1)])).toThrow();
});

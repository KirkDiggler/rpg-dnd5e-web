import {
  GENERATED_WORLD_ATLAS_BINDINGS as bindings,
  GENERATED_WORLD_ATLAS_MATERIALS as materials,
} from '@/generated/worldMaterialCatalog';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { WORLD_BUILDING_CATALOG_BY_REF } from './catalog';
import { readDiscoveryPick } from './discoveryBridge';
import { RegionPalette } from './RegionPalette';
import { canPlaceLook, type PropLook } from './regionPalette';
import { RepeatPlacementPreview } from './RepeatPlacementPreview';
vi.mock('@react-three/drei', () => ({ Html: () => null }));
vi.mock('./WorldPropModel', () => ({
  WorldPropModel: ({ materialOverrides }: { materialOverrides: unknown }) => (
    <group name="palette-ghost" userData={{ materialOverrides }} />
  ),
}));
const atlas = { materials, bindings, collections: [] };
const ref = 'dnd5e:props:fantasy-kingdom:table_fancy_01';
const original = { ref, overrides: [] };
const chosen = {
  ref,
  overrides: [
    {
      surfaceId: 'atlas',
      materialRef: 'dnd5e:material:fantasy-kingdom:atlas_01_c',
    },
  ],
};
const place = vi.fn();
it('opens the library on the chosen finish instead of searching a second tiny catalog', () => {
  const browse = vi.fn();
  render(
    <RegionPalette
      name="Court"
      looks={[chosen]}
      change={vi.fn()}
      place={vi.fn()}
      repeat={vi.fn()}
      atlas={atlas}
      browse={browse}
    />
  );
  expect(screen.queryByLabelText('Find props to add')).toBeNull();
  fireEvent.click(screen.getByText('Inspect'));
  expect(browse).toHaveBeenCalledWith(chosen);
});
it('shows the chosen finish on every repeat preview', async () => {
  const transform = { x: 0, y: 0, z: 0, rotationY: 0 };
  const renderer = await ReactThreeTestRenderer.create(
    <RepeatPlacementPreview
      entry={WORLD_BUILDING_CATALOG_BY_REF.get(ref)!}
      transforms={[transform, { ...transform, x: 2 }]}
      materialOverrides={chosen.overrides}
    />
  );
  try {
    expect(
      renderer.scene
        .findAllByProps({ name: 'palette-ghost' })
        .map((o) => o.props.userData.materialOverrides)
    ).toEqual([chosen.overrides, chosen.overrides]);
  } finally {
    await renderer.unmount();
  }
});
function Site({ initial }: { initial: PropLook[] }) {
  const [looks, setLooks] = useState(initial);
  return (
    <RegionPalette
      name="Ballroom"
      looks={looks}
      change={setLooks}
      place={place}
      repeat={vi.fn()}
      atlas={atlas}
    />
  );
}
afterEach(() => {
  cleanup();
  localStorage.clear();
});
it('copies selected looks into another site without changing the shelf', () => {
  const first = render(<Site initial={[original, chosen]} />);
  fireEvent.click(screen.getAllByLabelText(/Select Table Fancy 01/)[1]);
  fireEvent.change(screen.getByLabelText('New collection name'), {
    target: { value: 'Tavern Essentials' },
  });
  fireEvent.click(screen.getByText('Save selection'));
  first.unmount();
  render(<Site initial={[]} />);
  fireEvent.change(screen.getByLabelText('Find collections'), {
    target: { value: 'tavern' },
  });
  fireEvent.click(screen.getByText('Add all'));
  fireEvent.click(screen.getByText('Place'));
  expect(place).toHaveBeenCalledWith(chosen);
  fireEvent.click(screen.getByText('Remove'));
  expect(screen.queryByText('Place')).toBeNull();
  fireEvent.click(screen.getByText('Add all'));
  expect(screen.getAllByText('Place')).toHaveLength(1);
});
it('validates exact installed choices, not arbitrary frame messages', () => {
  const data = { type: 'studio.pick.v1', look: chosen };
  expect(readDiscoveryPick(data, atlas)).toEqual(chosen);
  expect(readDiscoveryPick({ ...data, type: 'other' }, atlas)).toBeNull();
  expect(
    readDiscoveryPick({ ...data, look: { ref, overrides: [{}] } }, atlas)
  ).toBeNull();
  expect(
    readDiscoveryPick({ ...data, look: { ...chosen, ref: 'unknown' } }, atlas)
  ).toBeNull();
  expect(canPlaceLook(chosen, { ...atlas, materials: [] })).toBe(false);
  expect(canPlaceLook(original)).toBe(true);
});

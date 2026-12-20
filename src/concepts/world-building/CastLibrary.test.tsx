import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import type { CastRole } from './castRoles';
import { PaletteDiscovery } from './PaletteDiscovery';
vi.mock('./CastPreview', () => ({
  CastPreview: ({ appearanceRef }: { appearanceRef: string }) => (
    <output>{appearanceRef}</output>
  ),
}));
vi.mock('@/npc-appearances', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/npc-appearances')>()),
  NpcAppearanceThumbnailProducer: () => null,
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it('curates two bodies without changing prop finishes or needing a region', () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const change = vi.fn();
  let saved: CastRole[] = [];
  function Harness() {
    const [roles, set] = useState<CastRole[]>([]);
    return (
      <PaletteDiscovery
        open
        regions={[]}
        choose={vi.fn()}
        looks={[]}
        change={change}
        switchView={vi.fn()}
        close={vi.fn()}
        roles={roles}
        changeRoles={(next) => {
          saved = next;
          set(next);
        }}
      />
    );
  }
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('New list name'), {
    target: { value: 'Nobles' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create list' }));
  const pick = (name: string) =>
    fireEvent.click(screen.getByRole('radio', { name }));
  const add = () => screen.getByRole('button', { name: 'Add to Nobles' });
  pick('Village Man 01');
  pick('Style 03');
  pick('Skin palette B');
  expect(screen.getByRole('status').textContent).toBe(
    'dnd5e:npcs:village:male-01-style-03-b'
  );
  fireEvent.click(add());
  pick('Merchant');
  fireEvent.click(add());
  expect(saved[0]?.lookRefs).toEqual([
    'dnd5e:npcs:village:male-01-style-03-b',
    'dnd5e:npcs:kingdom:merchant-01',
  ]);
  fireEvent.click(screen.getByRole('radio', { name: 'Village Man 01 · 03 B' }));
  expect(screen.getByRole('status').textContent).toBe(
    'dnd5e:npcs:village:male-01-style-03-b'
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Remove Village Man 01 · 03 B' })
  );
  expect(saved[0]?.lookRefs).toHaveLength(1);
  expect(change).not.toHaveBeenCalled();
});

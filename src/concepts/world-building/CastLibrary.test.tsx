import { VILLAGE } from '@/generated/npcAppearanceCatalog';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { CastLibrary } from './CastLibrary';
import type { CastRole } from './castRoles';
import { PaletteDiscovery } from './PaletteDiscovery';
vi.mock('./CastPreview', () => ({
  CastPreview: ({
    appearanceRef,
    idle,
  }: {
    appearanceRef: string;
    idle?: string;
  }) => <output data-idle={idle}>{appearanceRef}</output>,
}));
vi.mock('@/npc-appearances', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/npc-appearances')>()),
  NpcAppearanceThumbnailProducer: () => null,
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it('collects two versions of one outfit and remembers the exact hair, beard and color', () => {
  let saved: CastRole[] = [];
  function Editor() {
    const [roles, set] = useState<CastRole[]>([
      { id: 'court', name: 'Nobles', lookRefs: [] },
    ]);
    return (
      <CastLibrary
        roles={roles}
        change={(next) => {
          saved = next;
          set(next);
        }}
      />
    );
  }
  render(<Editor />);
  const pick = (name: string) =>
    fireEvent.click(screen.getByRole('radio', { name }));
  const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
  pick('Style 03');
  click('Hair & beard');
  pick('Bald');
  pick('Full beard');
  click('Gray');
  click('Add to Nobles');
  pick('Hair 16');
  pick('Clean-shaven');
  click('Auburn');
  click('Add to Nobles');
  const refs = saved[0]!.lookRefs;
  expect(refs.map((r) => VILLAGE.choice(r))).toMatchObject([
    { style: '03', hair: '', beard: 'Beard_01', color: 'Gray' },
    { style: '03', hair: 'Hair_16', beard: '', color: 'Auburn' },
  ]);
  click('Outfit & skin');
  pick('Style 04');
  expect(VILLAGE.choice(screen.getByRole('status').textContent!)).toMatchObject(
    { style: '04', hair: 'Hair_16', color: 'Auburn' }
  );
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
  expect(screen.getByRole('radio', { name: 'Skin palette F' })).toBeTruthy();
  pick('Style 03');
  pick('Skin palette B');
  expect(screen.getByRole('status').textContent).toBe(
    'dnd5e:npcs:village:male-01-style-03-b'
  );
  fireEvent.click(add());
  expect(
    screen.getByLabelText('Look idle').querySelectorAll('option')
  ).toHaveLength(18);
  expect(screen.getByLabelText('Look idle').textContent).toContain(
    'Kneeling prayer'
  );
  pick('Merchant');
  const idle = 'dnd5e:activities:arms-folded';
  fireEvent.change(screen.getByLabelText('Look idle'), {
    target: { value: idle },
  });
  expect(screen.getByRole('status').getAttribute('data-idle')).toBe(idle);
  expect(saved[0]?.lookIdles).toBeUndefined();
  fireEvent.click(add());
  expect(saved[0]?.lookIdles).toEqual({
    'dnd5e:npcs:kingdom:merchant-01': idle,
  });
  fireEvent.change(screen.getByLabelText('Look idle'), {
    target: { value: '' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Update look' }));
  expect(saved[0]?.lookIdles).toBeUndefined();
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

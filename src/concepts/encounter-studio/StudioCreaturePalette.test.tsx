import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { readDraftYaml } from './draftFile';
import { createFakeStudioSession } from './fixtures/fakeStudioSession';
import castleYaml from './fixtures/the-mad-king.yaml?raw';
import { StudioCreaturePalette } from './StudioCreaturePalette';

afterEach(cleanup);

it('reuses an imported modular guard without a list', () => {
  const read = readDraftYaml(castleYaml);
  if (!read.ok) throw new Error(read.refusal);
  const ref = 'dnd5e:monsters:guard';
  const look = 'dnd5e:npcs:village:male-01-v1-1307';
  for (const actor of read.draft.room.monsterDeclarations)
    if (actor.ref === ref) actor.appearanceRef = look;
  const onPlace = vi.fn(() => true);
  render(
    <StudioCreaturePalette
      session={{
        ...createFakeStudioSession(),
        document: { draft: read.draft, scope: read.scope },
      }}
      onPlace={onPlace}
      onConfigure={vi.fn()}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Guard' }));
  fireEvent.click(screen.getByRole('button', { name: 'Place on map' }));
  expect(onPlace).toHaveBeenCalledWith(ref, look);
});

it('picks a specific look thumbnail from a site list without changing the cast member', () => {
  const read = readDraftYaml(castleYaml);
  if (!read.ok) throw new Error(read.refusal);
  const ref = 'dnd5e:npcs:village:male-01-style-03-b';
  read.draft.scene.castRoles = [
    {
      id: 'nobles',
      name: 'Nobles',
      lookRefs: [ref, 'dnd5e:npcs:kingdom:retired'],
    },
  ];
  const document = { draft: read.draft, scope: read.scope };
  const before = structuredClone(document);
  const onPlace = vi.fn(() => true);
  render(
    <StudioCreaturePalette
      session={{ ...createFakeStudioSession(), document }}
      onPlace={onPlace}
      onConfigure={vi.fn()}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Guard' }));
  fireEvent.change(screen.getByLabelText('Cast look list'), {
    target: { value: 'nobles' },
  });
  const place = screen.getByRole('button', { name: 'Place on map' });
  expect((place as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('radio', { name: 'Village Man 01 · 03 B' }));
  fireEvent.click(place);
  expect(onPlace).toHaveBeenCalledWith('dnd5e:monsters:guard', ref, 'nobles');
  expect(document).toEqual(before);
});

it('chooses a Village outfit and complexion by thumbnail for this placement only', () => {
  const read = readDraftYaml(castleYaml);
  if (!read.ok) throw new Error(read.refusal);
  const modelRef = 'dnd5e:npcs:village:male-01';
  const ref = 'dnd5e:monsters:guard';
  read.draft.scene.creaturePalette = [
    { id: 'guard-look', ref, name: 'Guard', modelRef },
  ];
  const document = { draft: read.draft, scope: read.scope };
  const before = structuredClone(document);
  const onPlace = vi.fn(() => true);
  render(
    <StudioCreaturePalette
      session={{ ...createFakeStudioSession(), document }}
      onPlace={onPlace}
      onConfigure={vi.fn()}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Guard' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Style 03' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Skin palette B' }));
  fireEvent.click(screen.getByRole('button', { name: 'Place on map' }));
  expect(onPlace).toHaveBeenCalledWith(ref, `${modelRef}-style-03-b`);
  expect(document).toEqual(before);
});

it('offers the imported castle members their existing looks without writing defaults', () => {
  const read = readDraftYaml(castleYaml);
  if (!read.ok) throw new Error(read.refusal);
  const document = { draft: read.draft, scope: read.scope };
  const before = structuredClone(document);
  const session = { ...createFakeStudioSession(), document };
  render(
    <StudioCreaturePalette
      session={session}
      onPlace={() => true}
      onConfigure={vi.fn()}
    />
  );
  const members = within(screen.getByRole('list', { name: 'Cast' }));
  for (const name of [
    'Guard',
    'Guard Captain',
    'Commoner',
    'Knight',
    'Prisoner',
    'The Mad King',
  ]) {
    fireEvent.click(members.getByRole('button', { name }));
    expect(
      (
        screen.getByRole('button', {
          name: 'Place on map',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
    expect(
      (
        screen.getByLabelText(
          'Appearance for this placement'
        ) as HTMLSelectElement
      ).value
    ).not.toBe('');
  }
  expect(
    (
      screen.getByLabelText(
        'Appearance for this placement'
      ) as HTMLSelectElement
    ).value
  ).toBe('dnd5e:npcs:kingdom:prince-01');
  expect(document).toEqual(before);
});

it('does not invent a look for an unpictured template or replace an unavailable explicit default', () => {
  const read = readDraftYaml(castleYaml);
  if (!read.ok) throw new Error(read.refusal);
  read.draft.room.monsterDeclarations = [];
  const session = {
    ...createFakeStudioSession(),
    document: { draft: read.draft, scope: read.scope },
  };
  const view = render(
    <StudioCreaturePalette
      session={session}
      onPlace={() => true}
      onConfigure={vi.fn()}
    />
  );
  expect(
    (screen.getByRole('button', { name: 'Place on map' }) as HTMLButtonElement)
      .disabled
  ).toBe(true);
  read.draft.scene.creaturePalette = [
    {
      id: 'guard-look',
      ref: 'dnd5e:monsters:guard',
      name: 'Guard',
      modelRef: 'dnd5e:npcs:unpublished:missing',
    },
  ];
  view.rerender(
    <StudioCreaturePalette
      session={session}
      onPlace={() => true}
      onConfigure={vi.fn()}
    />
  );
  expect(
    (screen.getByRole('button', { name: 'Place on map' }) as HTMLButtonElement)
      .disabled
  ).toBe(true);
  expect(screen.getByRole('status').textContent).toContain('Model unavailable');
});

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorldBuildingConcept } from '../world-building/WorldBuildingConcept';
import {
  parseRoomDocumentJson,
  ROOM_DRAFT_STORAGE_KEY,
  stringifyRoomDraft,
  type RoomDraftDocument,
} from '../world-building/roomDraft';
import { moveSelection } from '../world-building/sceneState';
import type { KeyValueStorage } from '../world-building/types';
import { StudioArrangePanel } from './StudioArrangePanel';
import {
  createRegionLightingDocument,
  createUnresolvedRegionLightingDocument,
  LIGHTING_REGIONS,
} from './fixtures/regionLighting';
import { createPopulatedStudioDocument } from './fixtures/studioDocument';
import type {
  EncounterStudioSession,
  StudioArrangeIntent,
} from './studioSession';

// Real owner/session/adapters/history/storage; no WebGL/browser proof claimed.
vi.mock('@react-three/fiber', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@react-three/fiber')>()),
  Canvas: () => null,
}));
vi.mock('@/compositions/CompositionThumbnailRenderer', () => ({
  ThumbnailRenderer: () => null,
}));
afterEach(cleanup);

function owner(document = createPopulatedStudioDocument()) {
  const bytes = new Map([
    [
      ROOM_DRAFT_STORAGE_KEY,
      stringifyRoomDraft(document.draft, document.scope),
    ],
  ]);
  const setItem = vi.fn((key: string, value: string) => {
    bytes.set(key, value);
  });
  const storage: KeyValueStorage = {
    getItem: (key) => bytes.get(key) ?? null,
    setItem,
  };
  const calls: StudioArrangeIntent[] = [];
  let session: EncounterStudioSession;
  let expanded = true;
  const presentation = () => (
    <WorldBuildingConcept
      roomMode
      storage={storage}
      studioPresentation={{
        view: '3d',
        render: (next) => {
          session = next;
          return (
            <StudioArrangePanel
              session={{
                ...next,
                commitArrange: (intent) => {
                  calls.push(intent);
                  return next.commitArrange(intent);
                },
              }}
              expanded={expanded}
            />
          );
        },
      }}
    />
  );
  const mounted = render(presentation());
  return {
    get session() {
      return session!;
    },
    calls,
    bytes,
    writes: () =>
      setItem.mock.calls.filter(([key]) => key === ROOM_DRAFT_STORAGE_KEY)
        .length,
    selectScene(ids: string[]) {
      act(() => session.viewportProps.onSelect(ids));
    },
    selectWall() {
      act(() => session.wallEditing.select('studio-wall'));
    },
    selectActor() {
      act(() =>
        session.viewportProps.roomAuthoring!.onSelectActorTarget!({
          kind: 'actor',
          id: 'goblin-1',
        })
      );
    },
    collapse(value: boolean) {
      expanded = !value;
      mounted.rerender(presentation());
    },
  };
}
const change = (name: string, value: string): void => {
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
};
const apply = (): void => {
  fireEvent.submit(screen.getByRole('form', { name: 'Arrange selected noun' }));
};
const token = (name: string): string =>
  (screen.getByLabelText(name) as HTMLInputElement).value;

function diagonalDocument(): RoomDraftDocument {
  const document = createPopulatedStudioDocument();
  const wall = document.draft.room.walls![0];
  wall.line = { start: { x: 0, z: 0 }, end: { x: 3, z: 2 } };
  wall.openings = [];
  wall.blocker.footprint.width = Math.hypot(3, 2);
  return document;
}

describe('Arrange staged fields joined to the actual document owner', () => {
  it('right-angle mode is shared editor state, retires gestures and never rewrites literal Arrange coordinates', () => {
    const joined = owner();
    joined.selectWall();
    const before = joined.session.document;
    const writes = joined.writes();
    const stale = joined.session.wallEditing.edit;
    expect(
      (screen.getByLabelText('Right angles') as HTMLInputElement).checked
    ).toBe(true);
    fireEvent.click(screen.getByLabelText('Right angles'));
    expect(joined.session.wallEditing.rightAngleEnabled).toBe(false);
    expect(joined.session.document).toBe(before);
    expect(joined.writes()).toBe(writes);
    act(() =>
      expect(stale({ ...before.draft.room.walls![0], label: 'Stale' })).toBe(
        false
      )
    );
    joined.collapse(true);
    joined.collapse(false);
    expect(
      (screen.getByLabelText('Right angles') as HTMLInputElement).checked
    ).toBe(false);
    // Restore the constraint before testing that numeric entries bypass it.
    fireEvent.click(screen.getByLabelText('Right angles'));
    change('End Z', '1.6');
    apply();
    expect(joined.session.document.draft.room.walls![0].line.end.z).toBe(1.6);
    expect(joined.writes()).toBe(writes + 1);
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
  });
  it('leads with exact endpoints, keeps midpoint secondary and commits both endpoints atomically with shared history', () => {
    const document = diagonalDocument();
    const attached =
      createPopulatedStudioDocument().draft.room.walls![0].openings.find(
        (opening) => opening.door
      )!;
    document.draft.room.walls![0].openings = [
      { ...attached, position: 1, width: 0.5 },
    ];
    const joined = owner(document);
    joined.selectWall();
    const before = joined.session.document;
    expect(token('Start X')).toBe('0');
    expect(token('End Z')).toBe('2');
    expect(
      screen.getByLabelText('Wall midpoint X').closest('details')?.open
    ).toBe(false);
    const writes = joined.writes();
    change('Start X', '3'); // matches the OLD end X, evaluated with the new end
    change('Start Z', '2');
    change('End X', '6.135791357913579');
    change('End Z', '4.2');
    expect(joined.session.document).toBe(before);
    apply();
    const after = joined.session.document;
    expect(after.draft.room.walls![0].line).toEqual({
      start: { x: 3, z: 2 },
      end: { x: 6.135791357913579, z: 4.2 },
    });
    expect(after.scope).toEqual(before.scope);
    expect(after.draft.scene).toEqual(before.draft.scene);
    expect(after.draft.room.doorBindings).toEqual(
      before.draft.room.doorBindings
    );
    expect(after.draft.room.walls![0].openings).toEqual(
      before.draft.room.walls![0].openings
    );
    expect(joined.writes()).toBe(writes + 1);
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
    act(() => joined.session.redo());
    expect(joined.session.document).toEqual(after);
    const equal = joined.session.document;
    const equalWrites = joined.writes();
    change('End X', '6.135791357913579');
    apply();
    expect(joined.session.document).toBe(equal);
    expect(joined.writes()).toBe(equalWrites);
    change('End Z', '5');
    change('Wall length', '12');
    apply();
    expect(screen.getByRole('alert').textContent).toMatch(/refused/);
    expect(joined.session.notice).toMatch(/separately/);
    expect(joined.session.document).toBe(equal);
    expect(joined.writes()).toBe(equalWrites);
  });
  it('wall-endpoint snap toggles only editor state and retires captured edits', () => {
    const joined = owner(diagonalDocument());
    joined.selectWall();
    expect(
      (screen.getByLabelText('Snap corners') as HTMLInputElement).checked
    ).toBe(true);
    const before = joined.session.document;
    const writes = joined.writes();
    const stale = joined.session.wallEditing.edit;
    fireEvent.click(screen.getByLabelText('Snap corners'));
    expect(joined.session.wallEditing.endpointSnapEnabled).toBe(false);
    act(() =>
      expect(stale({ ...before.draft.room.walls![0], label: 'Stale' })).toBe(
        false
      )
    );
    expect(joined.session.document).toBe(before);
    expect(joined.writes()).toBe(writes);
  });
  it('shows canonical single-root values; one Enter submits every dirty section once and undo restores the whole noun', () => {
    const joined = owner();
    joined.selectScene(['studio-decoration']);
    const before = joined.session.document;
    expect(token('World X')).toBe('-2.25');
    expect(token('World Y')).toBe('1');
    expect(token('Y facing (degrees)')).toBe('21.199438');
    apply();
    expect(joined.calls).toHaveLength(0);
    const writes = joined.writes();
    change('World X', '-1.5');
    change('World Z', '2');
    change('Y facing (degrees)', '45');
    change('Height scale (%)', '137.1234567');
    fireEvent.keyDown(screen.getByLabelText('World X'), { key: 'Enter' });
    expect(joined.calls).toHaveLength(1);
    expect(joined.calls[0]).toEqual({
      kind: 'scene-edit',
      target: { kind: 'scene', ids: ['studio-decoration'] },
      position: { x: -1.5, z: 2 },
      rotation: { kind: 'absolute', radians: Math.PI / 4 },
      heightScale: 1.371234567,
    });
    expect(joined.writes()).toBe(writes + 1);
    const prop = joined.session.document.draft.scene.items.find(
      (item) => item.id === 'studio-decoration'
    )!;
    expect(prop.transform).toMatchObject({
      x: -1.5,
      y: 1,
      z: 2,
      rotationY: Math.PI / 4,
    });
    expect(prop.heightScale).toBe(1.371234567);
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
    expect(joined.session.canUndo).toBe(false);
  });

  it('quick-turns the selected prop in the inspector without applying or dropping other staged fields', () => {
    const joined = owner();
    joined.selectScene(['studio-decoration']);
    const before = joined.session.document;
    change('World X', '7');
    change('Y facing (degrees)', '12.5');
    const turns = within(
      screen.getByRole('group', { name: 'Turn selected props' })
    );
    fireEvent.click(turns.getByRole('button', { name: '+90°' }));
    expect(token('Y facing (degrees)')).toBe('102.5');
    expect(token('World X')).toBe('7');
    expect(joined.calls[0]).toEqual({
      kind: 'scene-edit',
      target: { kind: 'scene', ids: ['studio-decoration'] },
      rotation: { kind: 'absolute', radians: (102.5 * Math.PI) / 180 },
    });
    fireEvent.click(turns.getByRole('button', { name: '−90°' }));
    expect(token('Y facing (degrees)')).toBe('12.5');
    act(() => joined.session.undo());
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
  });

  it('quick-turns two props with nothing typed as one undoable relative turn', () => {
    const joined = owner();
    joined.selectScene(['table', 'cellar-door']);
    const before = joined.session.document;
    const turns = within(
      screen.getByRole('group', { name: 'Turn selected props' })
    );
    fireEvent.click(turns.getByRole('button', { name: '+90°' }));
    expect(joined.calls).toEqual([
      {
        kind: 'scene-edit',
        target: { kind: 'scene', ids: ['cellar-door', 'table'] },
        rotation: { kind: 'relative', radians: Math.PI / 2 },
      },
    ]);
    expect(token('Rotate by (degrees)')).toBe('0');
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
  });

  it('refuses an invalid staged angle; a multi-root quick turn uses the shared pivot and never leaves a stale pending delta', () => {
    const joined = owner();
    joined.selectScene(['table', 'cellar-door']);
    const turns = within(
      screen.getByRole('group', { name: 'Turn selected props' })
    );
    change('Rotate by (degrees)', '-');
    fireEvent.click(turns.getByRole('button', { name: 'Flip 180°' }));
    expect(joined.calls).toHaveLength(0);
    expect(screen.getByRole('alert').textContent).toMatch(/valid rotation/);
    change('Rotate by (degrees)', '5');
    fireEvent.click(turns.getByRole('button', { name: 'Flip 180°' }));
    expect(joined.calls[0]).toMatchObject({
      rotation: { kind: 'relative', radians: (185 * Math.PI) / 180 },
    });
    expect(token('Rotate by (degrees)')).toBe('0');
    change('World X', '7');
    change('Rotate by (degrees)', '90');
    fireEvent.click(turns.getByRole('button', { name: '−90°' }));
    expect(joined.calls).toHaveLength(1);
    expect(token('Rotate by (degrees)')).toBe('0');
    expect(token('World X')).toBe('7');
    act(() => joined.session.undo());
    joined.selectScene(['table', 'cellar-door']);
    expect(token('World X')).not.toBe('7');
    expect(joined.session.canUndo).toBe(false);
  });

  it('keeps mixed height honest and uses relative rotation at a true multi-root pivot; successful rotation resets to zero', () => {
    const document = createPopulatedStudioDocument();
    document.draft.scene.items.find(
      (item) => item.id === 'table'
    )!.heightScale = 1.37567891;
    const joined = owner(document);
    joined.selectScene(['table', 'cellar-door']);
    expect(screen.getByText('Selection pivot · world units')).toBeTruthy();
    expect(screen.queryByLabelText('Y facing (degrees)')).toBeNull();
    expect(screen.getByPlaceholderText('Mixed')).toBeTruthy();
    expect(token('Height scale (%)')).toBe('');
    const before = joined.session.document;
    change('Rotate by (degrees)', '12.5');
    apply();
    expect(joined.calls[0]).toEqual({
      kind: 'scene-edit',
      target: { kind: 'scene', ids: ['cellar-door', 'table'] },
      rotation: { kind: 'relative', radians: (12.5 * Math.PI) / 180 },
    });
    expect(token('Rotate by (degrees)')).toBe('0');
    expect(
      joined.session.document.draft.scene.items.find(
        (item) => item.id === 'cellar-door'
      )
    ).not.toHaveProperty('heightScale');
    expect(
      joined.session.document.draft.scene.items.find(
        (item) => item.id === 'table'
      )!.heightScale
    ).toBe(1.37567891);
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
  });

  it('untouched rounded diagonal yaw/length and rounded percent never become values; a tiny typed edit does', () => {
    const document = diagonalDocument();
    document.draft.scene.items.find(
      (item) => item.id === 'studio-decoration'
    )!.heightScale = 1.23456789123;
    const joined = owner(document);
    joined.selectWall();
    const before = joined.session.document;
    const bytes = joined.bytes.get(ROOM_DRAFT_STORAGE_KEY);
    const writes = joined.writes();
    expect(token('Wall length')).toBe('3.605551');
    expect(token('Y facing (degrees)')).toBe('-33.690068');
    change('Fixed endpoint', 'end');
    apply();
    expect(joined.calls).toHaveLength(0);
    expect(joined.bytes.get(ROOM_DRAFT_STORAGE_KEY)).toBe(bytes);
    change('Appearance elevation', '0.25');
    apply();
    expect(joined.calls[0]).toEqual({
      kind: 'wall-edit',
      target: { kind: 'wall', id: 'studio-wall' },
      appearance: { elevation: 0.25 },
    });
    expect(joined.session.document.draft.room.walls![0].line).toEqual(
      before.draft.room.walls![0].line
    );
    act(() => joined.session.undo());
    joined.selectScene(['studio-decoration']);
    expect(token('Height scale (%)')).toBe('123.456789');
    change('World X', '-2.2499999999999996');
    apply();
    expect(joined.calls.at(-1)).toEqual({
      kind: 'scene-edit',
      target: { kind: 'scene', ids: ['studio-decoration'] },
      position: { x: -2.2499999999999996 },
    });
    expect(
      joined.session.document.draft.scene.items.find(
        (item) => item.id === 'studio-decoration'
      )!.heightScale
    ).toBe(1.23456789123);
    expect(joined.writes()).toBeGreaterThan(writes);
  });

  it.each(['Apply', 'field Enter'])(
    'search Enter preserves dirty wall fields/swap, bytes and history until legitimate %s',
    (method) => {
      const joined = owner();
      joined.selectWall();
      const before = joined.session.document;
      const bytes = joined.bytes.get(ROOM_DRAFT_STORAGE_KEY);
      const writes = joined.writes();
      change('Appearance elevation', '0.25');
      fireEvent.click(
        screen.getByRole('button', { name: 'Change wall appearance' })
      );
      change('Search wall appearances', 'castle_wall');
      const ref = 'dnd5e:env:fantasy-kingdom:castle_wall_01';
      fireEvent.click(
        document.querySelector(`[data-wall-appearance-ref="${ref}"]`)!
      );
      const search = screen.getByLabelText('Search wall appearances');
      expect(fireEvent.keyDown(search, { key: 'Enter' })).toBe(false); // cancels native implicit submission too
      expect(joined.calls).toHaveLength(0);
      expect(joined.session.document).toBe(before);
      expect(joined.bytes.get(ROOM_DRAFT_STORAGE_KEY)).toBe(bytes);
      expect(joined.writes()).toBe(writes);
      expect(joined.session.canUndo).toBe(false);
      expect(joined.session.canRedo).toBe(false);
      expect(token('Appearance elevation')).toBe('0.25');
      expect(token('Search wall appearances')).toBe('castle_wall');
      expect(
        document
          .querySelector(`[data-wall-appearance-ref="${ref}"]`)!
          .getAttribute('aria-pressed')
      ).toBe('true');
      if (method === 'Apply') apply();
      else
        fireEvent.keyDown(screen.getByLabelText('Appearance elevation'), {
          key: 'Enter',
        });
      expect(joined.calls).toHaveLength(1);
      expect(joined.writes()).toBe(writes + 1);
      expect(
        joined.session.document.draft.room.walls![0].appearance
      ).toMatchObject({ elevation: 0.25, assetRef: ref });
      act(() => joined.session.undo());
      expect(joined.session.document).toEqual(before);
      expect(joined.session.canUndo).toBe(false);
    }
  );

  it('attached door exposes only owning-wall position/width and commits its whole dirty form once', () => {
    const joined = owner();
    const target = {
      kind: 'door' as const,
      wallId: 'studio-wall',
      openingId: 'studio-opening',
      doorId: 'studio-door',
    };
    act(() => expect(joined.session.doorEditing.select(target)).toBe(true));
    const before = joined.session.document;
    const writes = joined.writes();
    expect(screen.queryByLabelText('World X')).toBeNull();
    expect(screen.queryByLabelText('Y facing (degrees)')).toBeNull();
    expect(token('Along wall position')).toBe('6');
    expect(token('Door width')).toBe('2');
    change('Along wall position', '6.125');
    change('Door width', '1.5');
    fireEvent.keyDown(screen.getByLabelText('Door width'), { key: 'Enter' });
    expect(joined.calls).toEqual([
      { kind: 'door-edit', target, position: 6.125, width: 1.5 },
    ]);
    expect(joined.writes()).toBe(writes + 1);
    expect(joined.session.document.draft.room.doorBindings).toEqual(
      before.draft.room.doorBindings
    );
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
    expect(joined.session.canUndo).toBe(false);
  });

  it('wall position, facing, fixed-endpoint length, dimensions and explicit appearance choice form one transaction', () => {
    const joined = owner();
    joined.selectWall();
    const before = joined.session.document;
    const writes = joined.writes();
    expect(screen.queryByLabelText('World Y')).toBeNull();
    expect(screen.queryByLabelText('Search wall appearances')).toBeNull();
    expect(document.querySelector('[data-wall-appearance-ref]')).toBeNull();
    change('Wall midpoint X', '1');
    change('Wall midpoint Z', '-2');
    change('Y facing (degrees)', '30');
    change('Wall length', '10');
    change('Fixed endpoint', 'end');
    change('Wall height', '4');
    change('Appearance thickness', '0.5');
    change('Appearance elevation', '0.25');
    fireEvent.click(
      screen.getByRole('button', { name: 'Change wall appearance' })
    );
    expect(
      document.querySelector('[data-wall-appearance-ref] img')
    ).not.toBeNull();
    const ref = 'dnd5e:env:fantasy-kingdom:castle_wall_01';
    fireEvent.click(
      document.querySelector(`[data-wall-appearance-ref="${ref}"]`)!
    );
    expect(joined.writes()).toBe(writes);
    apply();
    expect(joined.calls).toHaveLength(1);
    expect(joined.calls[0]).toEqual({
      kind: 'wall-edit',
      target: { kind: 'wall', id: 'studio-wall' },
      midpoint: { x: 1, z: -2 },
      yaw: Math.PI / 6,
      length: { value: 10, anchor: 'end' },
      appearance: { height: 4, thickness: 0.5, elevation: 0.25, assetRef: ref },
    });
    const wall = joined.session.document.draft.room.walls![0];
    expect((wall.line.start.x + wall.line.end.x) / 2).toBeCloseTo(1);
    expect((wall.line.start.z + wall.line.end.z) / 2).toBeCloseTo(-2);
    expect(wall.openings).toEqual(
      before.draft.room.walls![0].openings.map((opening) => ({
        ...opening,
        position: opening.position + 2,
      }))
    );
    expect(joined.session.document.draft.room.doorBindings).toEqual(
      before.draft.room.doorBindings
    );
    expect(joined.writes()).toBe(writes + 1);
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
    expect(joined.session.canUndo).toBe(false);
  });

  it('numeric length clamps through the actual owner to protect attached openings in one undo step', () => {
    const joined = owner();
    joined.selectWall();
    const before = joined.session.document;
    const writes = joined.writes();
    change('Wall length', '2');
    apply();
    const wall = joined.session.document.draft.room.walls![0];
    expect(wall.line).toEqual({
      start: { x: -4, z: -3 },
      end: { x: 3, z: -3 },
    });
    expect(token('Wall length')).toBe('7');
    expect(wall.openings).toEqual(before.draft.room.walls![0].openings);
    expect(joined.session.document.draft.room.doorBindings).toEqual(
      before.draft.room.doorBindings
    );
    expect(joined.calls).toHaveLength(1);
    expect(joined.writes()).toBe(writes + 1);
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
    expect(joined.session.canUndo).toBe(false);
  });

  it.each(['', '-', '+', '1e', 'Infinity', 'NaN'])(
    'retains incomplete numeric token %j without partially committing earlier fields',
    (invalid) => {
      const joined = owner();
      joined.selectWall();
      const before = joined.session.document;
      const writes = joined.writes();
      change('Wall midpoint X', '1');
      change('Appearance thickness', invalid);
      fireEvent.blur(screen.getByLabelText('Wall midpoint X'));
      expect(joined.calls).toHaveLength(0);
      apply();
      expect(joined.calls).toHaveLength(0);
      expect(screen.getByRole('alert').textContent).toMatch(/finite numeric/);
      expect(token('Appearance thickness')).toBe(invalid);
      expect(joined.session.document).toBe(before);
      expect(joined.writes()).toBe(writes);
    }
  );

  it('label text and XZ are atomic; owner refusal retains the complete draft; Cancel/Escape never commit', () => {
    const joined = owner();
    act(() => joined.session.createMapLabel('Original', { x: 0, z: 0 }));
    const id = joined.session.document.draft.scene.mapLabels![0].id;
    act(() => joined.session.mapLabelSelection.select(id));
    const before = joined.session.document;
    const writes = joined.writes();
    expect(screen.queryByLabelText('Y facing (degrees)')).toBeNull();
    change('Rename label', 'Renamed');
    // The canvas is unbounded (rpg-project#725); only the world sanity bound
    // (±100000) refuses a label point.
    change('Label world X', '200000');
    apply();
    expect(joined.session.document).toBe(before);
    expect(token('Rename label')).toBe('Renamed');
    expect(token('Label world X')).toBe('200000');
    expect(screen.getByRole('alert').textContent).toMatch(/refused/);
    change('Label world X', '1');
    change('Label world Z', '-1');
    fireEvent.keyDown(screen.getByLabelText('Rename label'), { key: 'Enter' });
    expect(joined.calls).toHaveLength(2);
    expect(joined.writes()).toBe(writes + 1);
    expect(joined.session.document.draft.scene.mapLabels![0]).toMatchObject({
      id,
      text: 'Renamed',
      location: { x: 1, z: -1 },
    });
    change('Rename label', 'Never commit');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(token('Rename label')).toBe('Renamed');
    change('Rename label', 'Never commit');
    fireEvent.keyDown(screen.getByLabelText('Rename label'), { key: 'Escape' });
    expect(token('Rename label')).toBe('Renamed');
    expect(joined.calls).toHaveLength(2);
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
  });

  it('actor/start expose only integer hex capabilities and default facing removal preserves absence', () => {
    const joined = owner();
    joined.selectActor();
    const actor = () =>
      joined.session.document.draft.room.monsterDeclarations.find(
        (monster) => monster.id === 'goblin-1'
      )!;
    expect(screen.queryByLabelText('World X')).toBeNull();
    expect(screen.queryByLabelText('Height scale (%)')).toBeNull();
    expect(screen.getByRole('option', { name: 'Asset default' })).toBeTruthy();
    expect(
      within(screen.getByLabelText('Starting facing')).getAllByRole('option')
    ).toHaveLength(9);
    change('Starting hex q', '0.5');
    apply();
    expect(joined.calls).toHaveLength(0);
    expect(screen.getByRole('alert').textContent).toMatch(/integers/);
    change('Starting hex q', '0');
    change('Starting hex r', '1');
    // Facing is a self-contained picker: it applies at once, alone, and the
    // staged hex stays staged behind Apply (S5-Q1).
    change('Starting facing', 'ne');
    expect(joined.calls[0]).toEqual({
      kind: 'actor-start',
      target: { kind: 'actor', id: 'goblin-1' },
      facing: { kind: 'compass', value: 'ne' },
    });
    expect(token('Starting hex r')).toBe('1');
    apply();
    expect(joined.calls[1]).toEqual({
      kind: 'actor-start',
      target: { kind: 'actor', id: 'goblin-1' },
      location: { q: 0, r: 1 },
    });
    expect(actor().startingCell).toEqual({
      location: { q: 0, r: 1 },
      facing: 'ne',
    });
    change('Starting facing', '');
    expect(actor().startingCell).not.toHaveProperty('facing');
    act(() =>
      joined.session.viewportProps.roomAuthoring!.onSelectActorTarget!({
        kind: 'start',
      })
    );
    expect(screen.queryByLabelText('Starting facing')).toBeNull();
    expect(screen.queryByLabelText('Y facing (degrees)')).toBeNull();
    change('Starting hex q', '1');
    apply();
    expect(joined.calls.at(-1)?.kind).toBe('start-position');
    expect(joined.session.document.draft.room.partyStart?.q).toBe(1);
  });

  it('shows the same Appearance area when a prop has no published material controls', () => {
    const joined = owner();
    joined.selectScene(['studio-decoration']);
    const session = joined.session;
    const finishes = session.wallEditing.finishes;
    const catalog = finishes?.catalog.catalog;
    if (!finishes || !catalog?.atlas)
      throw Error('Expected loaded catalog fixture');
    // This prop is now enrolled normally. Make the absent-declaration case
    // explicit instead of relying on a gap in the live published library.
    const assetRef = session.document.draft.scene.items.find(
      (item) => item.id === 'studio-decoration'
    )!.assetRef;
    cleanup();
    render(
      <StudioArrangePanel
        expanded
        session={{
          ...session,
          wallEditing: {
            ...session.wallEditing,
            finishes: {
              ...finishes,
              catalog: {
                ...finishes.catalog,
                catalog: {
                  ...catalog,
                  atlas: {
                    ...catalog.atlas,
                    bindings: catalog.atlas.bindings.filter(
                      (binding) => binding.assetRef !== assetRef
                    ),
                  },
                },
              },
            },
          },
        }}
      />
    );
    expect(screen.getByRole('group', { name: 'Appearance' })).toBeTruthy();
    expect(
      screen.getByText('This asset has no published material choices.')
    ).toBeTruthy();
  });

  it('offers the full normal library on the previously unenrolled decoration', () => {
    const joined = owner();
    joined.selectScene(['studio-decoration']);
    const choosers = screen.getAllByRole('combobox', { name: /^Texture pack/ });
    expect(choosers.length).toBeGreaterThan(0);
    for (const chooser of choosers) {
      expect(
        within(chooser).getByRole('option', { name: 'Original' })
      ).toBeTruthy();
      expect(
        Array.from((chooser as HTMLSelectElement).options).some(
          (option) =>
            option.value ===
            'dnd5e:material:model-originals:color_d83068070af2e5868b3891a4'
        )
      ).toBe(true);
    }
    expect(
      screen.queryByText('This asset has no published material choices.')
    ).toBeNull();
  });

  it('stages atlas choices on one prop through Apply Cancel and history', async () => {
    const document = createPopulatedStudioDocument();
    document.draft.scene.items.find(
      (item) => item.id === 'studio-decoration'
    )!.assetRef = 'dnd5e:props:fantasy-kingdom:chair_fancy_01';
    const joined = owner(document);
    joined.selectScene(['studio-decoration']);
    await screen.findByLabelText('Texture pack');
    const before = joined.session.document;
    const pack = 'dnd5e:material:fantasy-kingdom:atlas_04_c';
    change('Texture pack', pack);
    expect(joined.session.document).toBe(before);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(token('Texture pack')).toBe('');
    change('Texture pack', pack);
    apply();
    expect(
      joined.session.document.draft.scene.items.find(
        (item) => item.id === 'studio-decoration'
      )!.materialOverrides
    ).toEqual([{ surfaceId: 'atlas', materialRef: pack }]);
    expect(
      joined.session.document.draft.scene.items.filter(
        (item) => item.id !== 'studio-decoration'
      )
    ).toEqual(
      before.draft.scene.items.filter((item) => item.id !== 'studio-decoration')
    );
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
    act(() => joined.session.redo());
    joined.selectScene(['studio-decoration']);
    fireEvent.click(screen.getByRole('button', { name: 'Reset Texture pack' }));
    apply();
    expect(
      joined.session.document.draft.scene.items.find(
        (item) => item.id === 'studio-decoration'
      )!.materialOverrides
    ).toEqual([]);
  });

  it('stages paired masonry finishes without changing wall geometry', async () => {
    const document = createPopulatedStudioDocument();
    document.draft.room.walls![0].appearance.assetRef =
      'dnd5e:env:fantasy-kingdom:castle_wall_fit_01';
    const joined = owner(document);
    joined.selectWall();
    await screen.findByLabelText('Wall finish (both sides)');
    const before = joined.session.document;
    const brick = 'dnd5e:material:fantasy-kingdom:wall_brick_01';
    change('Wall finish (both sides)', brick);
    expect(joined.session.document).toBe(before);
    expect(
      screen.getAllByText('Included in selected pack').length
    ).toBeGreaterThan(0);
    apply();
    expect(
      joined.session.document.draft.scene.wallFinishes!['studio-wall']
    ).toEqual({ 'positive-z': brick, 'negative-z': brick });
    expect(joined.session.document.draft.room).toEqual(before.draft.room);
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
    act(() => joined.session.redo());
    fireEvent.click(
      screen.getByRole('button', { name: 'Reset Wall finish (both sides)' })
    );
    apply();
    expect(joined.session.document.draft.scene.wallFinishes).toBeUndefined();
  });

  it('stages the shared appearance choice and Cancel leaves the real owner untouched', () => {
    const joined = owner();
    joined.selectActor();
    const before = joined.session.document;
    const writes = joined.writes();
    change('NPC appearance', 'dnd5e:npcs:kingdom:merchant-01');
    expect(joined.session.document).toBe(before);
    expect(joined.writes()).toBe(writes);
    expect(joined.calls).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(joined.session.document).toBe(before);
    expect(screen.getByRole('group', { name: 'Appearance' })).toBeTruthy();
  });

  it.each(['dnd5e:npcs:kingdom:merchant-01', 'dnd5e:npcs:village:male-01'])(
    'saves %s through the real owner once, with undo/redo and no rules or faction changes',
    (family) => {
      const joined = owner();
      joined.selectActor();
      const before = joined.session.document;
      const original = before.draft.room.monsterDeclarations.find(
        (actor) => actor.id === 'goblin-1'
      )!;
      const writes = joined.writes();
      const look = `${family}-style-03-b`;
      change('NPC appearance', family);
      change('Style', `${family}-style-03-a`);
      change('Skin palette', look);
      expect(joined.calls).toHaveLength(0);
      expect(joined.writes()).toBe(writes);
      apply();
      expect(joined.calls).toHaveLength(1);
      expect(joined.calls.at(-1)).toEqual({
        kind: 'actor-start',
        target: { kind: 'actor', id: 'goblin-1' },
        appearanceRef: look,
      });
      expect(
        joined.calls.every(
          (call) =>
            call.kind === 'actor-start' &&
            Object.keys(call).sort().join() === 'appearanceRef,kind,target'
        )
      ).toBe(true);
      expect(joined.writes()).toBe(writes + 1);
      const chosen =
        joined.session.document.draft.room.monsterDeclarations.find(
          (actor) => actor.id === 'goblin-1'
        )!;
      expect(chosen).toEqual({ ...original, appearanceRef: look });
      expect(joined.session.document.draft.room.monsterBindings).toEqual(
        before.draft.room.monsterBindings
      );
      const persisted = parseRoomDocumentJson(
        joined.bytes.get(ROOM_DRAFT_STORAGE_KEY)!
      );
      expect(
        persisted.draft.room.monsterDeclarations.find(
          (actor) => actor.id === 'goblin-1'
        )?.appearanceRef
      ).toBe(look);
      act(() => joined.session.undo());
      expect(joined.session.document).toEqual(before);
      act(() => joined.session.redo());
      expect(token('NPC appearance')).toBe(look);
      expect(token('Style')).toBe(look);
      expect(token('Skin palette')).toBe(look);
      change('NPC appearance', '');
      expect(screen.queryByLabelText('Style')).toBeNull();
      apply();
      expect(
        joined.session.document.draft.room.monsterDeclarations.find(
          (actor) => actor.id === 'goblin-1'
        )
      ).not.toHaveProperty('appearanceRef');
    }
  );

  it.each([
    'thoughtful',
    'arms-folded',
    'hands-on-hips',
    'standing-prayer',
    'shy',
    'slumped',
    'dramatic',
    'drunken-sway',
    'arms-folded-grumpy',
    'hands-on-hips-grumpy',
    'kneel',
    'wave',
    'large-wave',
    'eat',
    'drink',
    'aggressive',
  ])(
    'saves provider default %s with undo/redo and preserves it across an unsupported look change',
    (name) => {
      const joined = owner();
      joined.selectActor();
      change('NPC appearance', 'dnd5e:npcs:goblin:prisoner-02');
      apply();
      const before = joined.session.document;
      const writes = joined.writes();
      const activity = `dnd5e:activities:${name}`;
      change('Default activity', activity);
      expect(joined.writes()).toBe(writes + 1);
      expect(joined.calls.at(-1)).toEqual({
        kind: 'actor-start',
        target: { kind: 'actor', id: 'goblin-1' },
        defaultActivityRef: activity,
      });
      const original = before.draft.room.monsterDeclarations.find(
        (a) => a.id === 'goblin-1'
      )!;
      const chosen =
        joined.session.document.draft.room.monsterDeclarations.find(
          (a) => a.id === 'goblin-1'
        )!;
      expect(chosen).toEqual({ ...original, defaultActivityRef: activity });
      expect(joined.session.document.draft.room.monsterBindings).toEqual(
        before.draft.room.monsterBindings
      );
      const persisted = parseRoomDocumentJson(
        joined.bytes.get(ROOM_DRAFT_STORAGE_KEY)!
      );
      expect(
        persisted.draft.room.monsterDeclarations.find(
          (a) => a.id === 'goblin-1'
        )
      ).toEqual(chosen);
      act(() => joined.session.undo());
      expect(joined.session.document).toEqual(before);
      act(() => joined.session.redo());
      expect(token('Default activity')).toBe(activity);
      change('NPC appearance', 'dnd5e:npcs:goblin:warrior-male-01');
      apply();
      expect(token('Default activity')).toBe(activity);
      expect(
        screen.getByRole('option', { name: `Unavailable: ${activity}` })
      ).toBeDefined();
      change('Default activity', '');
      expect(
        joined.session.document.draft.room.monsterDeclarations.find(
          (a) => a.id === 'goblin-1'
        )
      ).not.toHaveProperty('defaultActivityRef');
    }
  );

  it.each([
    'soldier-male-01',
    'soldier-female-01',
    'peasant-male-01',
    'peasant-female-01',
    'blacksmith-female-01',
    'blacksmith-male-01',
    'hermit-01',
    'jester-01',
    'king-01',
    'mage-cape-01',
    'merchant-01',
    'monk-01',
    'nun-01',
    'priest-01',
    'prince-01',
    'princess-01',
    'rider-01',
  ])('authors and persists a default activity for kingdom %s', (body) => {
    const joined = owner();
    joined.selectActor();
    change('NPC appearance', `dnd5e:npcs:kingdom:${body}`);
    apply();
    const select = screen.getByLabelText(
      'Default activity'
    ) as HTMLSelectElement;
    expect(select.disabled).toBe(false);
    expect(Array.from(select.options).filter((o) => o.value)).toHaveLength(17);
    change('Default activity', 'dnd5e:activities:arms-folded');
    const saved = parseRoomDocumentJson(
      joined.bytes.get(ROOM_DRAFT_STORAGE_KEY)!
    );
    expect(
      saved.draft.room.monsterDeclarations.find((a) => a.id === 'goblin-1')
    ).toMatchObject({
      appearanceRef: `dnd5e:npcs:kingdom:${body}`,
      defaultActivityRef: 'dnd5e:activities:arms-folded',
    });
    act(() => joined.session.undo());
    expect(token('Default activity')).toBe('');
    act(() => joined.session.redo());
    expect(token('Default activity')).toBe('dnd5e:activities:arms-folded');
  });

  it('distinguishes a retained list idle from an equal personal choice through Undo', () => {
    const doc = createPopulatedStudioDocument();
    const merchant = 'dnd5e:npcs:kingdom:merchant-01';
    const folded = 'dnd5e:activities:arms-folded';
    const actor = doc.draft.room.monsterDeclarations.find(
      (a) => a.id === 'goblin-1'
    )!;
    actor.appearanceRef = merchant;
    actor.defaultActivityRef = folded;
    doc.draft.scene.castRoles = [
      {
        id: 'court',
        name: 'Nobles',
        lookRefs: [merchant],
        defaultActivityRef: 'dnd5e:activities:thoughtful',
      },
    ];
    const imported = {
      roleId: 'court',
      source: 'list',
      marker: 'keep',
    } as const;
    doc.draft.scene.castIdleSources = { [actor.id]: imported };
    expect(
      parseRoomDocumentJson(stringifyRoomDraft(doc.draft, doc.scope)).draft
        .scene.castIdleSources?.[actor.id]
    ).toEqual(imported);
    const joined = owner(doc);
    joined.selectActor();
    expect(token('Default activity')).toBe('@retained');
    change('Default activity', folded);
    expect(token('Default activity')).toBe(folded);
    expect(
      parseRoomDocumentJson(joined.bytes.get(ROOM_DRAFT_STORAGE_KEY)!).draft
        .scene.castIdleSources?.[actor.id]
    ).toEqual({ roleId: 'court', source: 'individual', marker: 'keep' });
    act(() => joined.session.undo());
    expect(token('Default activity')).toBe('@retained');
  });

  it('each apply-on-change picker edit is its own history entry', () => {
    const joined = owner();
    joined.selectActor();
    const before = joined.session.document;
    change('Map name', 'Gatekeeper');
    change('Starting facing', 'ne');
    change('Starting facing', 'sw');
    expect(joined.calls).toHaveLength(2);
    // The staged map name survived both picks and is still staged.
    expect(token('Map name')).toBe('Gatekeeper');
    act(() => joined.session.undo());
    expect(
      joined.session.document.draft.room.monsterDeclarations.find(
        (monster) => monster.id === 'goblin-1'
      )!.startingCell.facing
    ).toBe('ne');
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
  });

  it('keeps a valid unavailable appearance visible and unchanged until explicitly replaced', () => {
    const document = createPopulatedStudioDocument();
    document.draft.room.monsterDeclarations.find(
      (actor) => actor.id === 'goblin-1'
    )!.appearanceRef = 'dnd5e:npcs:kingdom:future';
    const joined = owner(document);
    joined.selectActor();
    expect(
      screen.getByRole('option', {
        name: 'Unavailable: dnd5e:npcs:kingdom:future',
      })
    ).toBeTruthy();
    const writes = joined.writes();
    apply();
    expect(joined.calls).toHaveLength(0);
    expect(joined.writes()).toBe(writes);
  });

  it('clean preview fields follow owner values; dirty fields survive cosmetic preview and commit stays blocked', () => {
    const joined = owner();
    joined.selectScene(['studio-decoration']);
    const before = joined.session.document;
    change('World X', '-1.25');
    const preview = moveSelection(before.draft.scene, ['studio-decoration'], {
      x: 0.5,
      y: 0.25,
      z: 1,
    });
    act(() => joined.session.viewportProps.onTransformPreview(preview));
    expect(token('World X')).toBe('-1.25');
    expect(token('World Y')).toBe('1.25');
    expect(token('World Z')).toBe('2.3');
    expect(screen.getByRole('status').textContent).toMatch(/Preview/);
    expect(
      (
        screen.getByRole('button', {
          name: 'Apply',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    apply();
    expect(joined.calls).toHaveLength(0);
    expect(joined.session.document).toBe(before);
    joined.collapse(true);
    expect(screen.queryByRole('form')).toBeNull();
    expect(joined.session.arrange?.kind).toBe('scene');
    joined.collapse(false);
    expect(token('World X')).toBe('-1.25');
    act(() => joined.session.cancelTransients());
    expect(token('World X')).toBe('-2.25');
  });

  it('selection and epoch-only retirement discard tokens; collapse never edits and unrelated document replacement resets them', () => {
    const joined = owner();
    joined.selectWall();
    change('Wall length', '12');
    const before = joined.session.document;
    joined.collapse(true);
    expect(joined.session.document).toBe(before);
    expect(joined.calls).toHaveLength(0);
    joined.collapse(false);
    expect(token('Wall length')).toBe('12');
    act(() => joined.session.cancelTransients());
    expect(token('Wall length')).toBe('8');
    change('Wall length', '13');
    act(() => joined.session.renameDocument('Replaced snapshot'));
    expect(token('Wall length')).toBe('8');
    change('Wall length', '14');
    joined.selectActor();
    joined.selectWall();
    expect(token('Wall length')).toBe('8');
    expect(joined.calls).toHaveLength(0);
    expect(
      within(
        screen.getByRole('region', { name: 'Arrange selection' })
      ).getByRole('heading', { level: 2 }).textContent
    ).toContain('Studio north wall');
  });
  it('explicit canonical defaults preserve missing fields, history, bytes and writes exactly', () => {
    const joined = owner();
    joined.selectScene(['studio-decoration']);
    const before = joined.session.document;
    const bytes = joined.bytes.get(ROOM_DRAFT_STORAGE_KEY);
    const writes = joined.writes();
    change('World X', '-2.2');
    change('World X', '-2.25');
    change('Height scale (%)', '99');
    change('Height scale (%)', '100');
    apply();
    expect(joined.calls).toHaveLength(1);
    expect(joined.session.document).toBe(before);
    expect(
      joined.session.document.draft.scene.items.find(
        (item) => item.id === 'studio-decoration'
      )
    ).not.toHaveProperty('heightScale');
    expect(joined.session.canUndo).toBe(false);
    expect(joined.bytes.get(ROOM_DRAFT_STORAGE_KEY)).toBe(bytes);
    expect(joined.writes()).toBe(writes);
    // Facing applies on change; choosing the asset default again writes
    // absence, not an explicit default, and each pick is one undo step.
    joined.selectActor();
    change('Starting facing', 'ne');
    change('Starting facing', '');
    expect(joined.calls.at(-1)).toEqual({
      kind: 'actor-start',
      target: { kind: 'actor', id: 'goblin-1' },
      facing: { kind: 'default' },
    });
    const startingCell = () =>
      joined.session.document.draft.room.monsterDeclarations.find(
        (monster) => monster.id === 'goblin-1'
      )!.startingCell;
    expect(startingCell()).not.toHaveProperty('facing');
    act(() => joined.session.undo());
    expect(startingCell().facing).toBe('ne');
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
  });

  it('an empty group has actual origin/yaw but no invented height or free tilt/XYZ scale', () => {
    const document = createPopulatedStudioDocument();
    document.draft.scene.groups.push({
      id: 'empty',
      kind: 'group',
      label: 'Empty group',
      transform: { x: 1.125, y: 0.5, z: -2.125, rotationY: 0.25 },
    });
    const joined = owner(document);
    joined.selectScene(['empty']);
    expect(token('World X')).toBe('1.125');
    expect(token('World Y')).toBe('0.5');
    expect(token('World Z')).toBe('-2.125');
    expect(token('Y facing (degrees)')).toBe('14.323945');
    expect(screen.queryByLabelText('Height scale (%)')).toBeNull();
    expect(screen.queryByLabelText(/tilt|scale X|scale Z/i)).toBeNull();
    expect(joined.calls).toHaveLength(0);
  });
});

// A region is its own selection (rpg-project#725): no label is linked to a
// region, so its name and lighting are edited in the region view.
describe('region Arrange affordances', () => {
  it('a new unpainted region shows its paint status and Remove region removes only it, atomically', () => {
    const joined = owner();
    const initial = joined.session.document;
    act(() =>
      expect(joined.session.regionEditing.createRegion('Forest')).toBe(true)
    );
    const before = joined.session.document;
    const region = before.draft.room.regions.find((r) => r.name === 'Forest')!;
    expect(region).toMatchObject({ lighting: { intensity: 1 }, cells: [] });
    expect(token('Region name')).toBe('Forest');
    expect(
      screen.getByText('Not painted yet. Make it active and paint its cells.')
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete label' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove region' }));
    expect(joined.calls.at(-1)).toEqual({
      kind: 'region-remove',
      target: { kind: 'region', id: region.id },
    });
    expect(joined.session.document.draft).toEqual(initial.draft);
    expect(joined.session.document.scope).toEqual(before.scope);
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
  });
  it('the implicit region offers no Remove region', () => {
    const joined = owner();
    act(() =>
      joined.session.selectRegion(
        joined.session.document.draft.room.implicitRegionId
      )
    );
    expect(token('Region name')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove region' })).toBeNull();
  });
});

describe('region staged lighting joined to owner', () => {
  it('note tokens keep strict policy refusal; a region edit retains unfinished policy without invented facts', () => {
    const document = createRegionLightingDocument();
    const bytes = new Map([
      [
        ROOM_DRAFT_STORAGE_KEY,
        stringifyRoomDraft(document.draft, document.scope),
      ],
    ]);
    const storage: KeyValueStorage = {
      getItem: (key) => bytes.get(key) ?? null,
      setItem: (key, value) => {
        bytes.set(key, value);
      },
    };
    const mounted = render(<WorldBuildingConcept roomMode storage={storage} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add intel record' }));
    let session: EncounterStudioSession;
    mounted.rerender(
      <WorldBuildingConcept
        roomMode
        storage={storage}
        studioPresentation={{
          view: 'layout',
          render: (next) => {
            session = next;
            return <StudioArrangePanel session={next} expanded />;
          },
        }}
      />
    );
    act(() => session.mapLabelSelection.select('lighting-note'));
    const unfinished = session!.document;
    const savedBytes = bytes.get(ROOM_DRAFT_STORAGE_KEY);
    expect(unfinished.scope.intel!.at(-1)).toMatchObject({
      reveals: { fact: '' },
    });
    // Explicit note tokens, even equal ones, keep the complete policy gate.
    change('Rename label', 'other');
    change('Rename label', 'Plain note');
    apply();
    expect(session!.document).toBe(unfinished);
    expect(screen.getByRole('alert').textContent).toMatch(/refused/);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    act(() => session.selectRegion(LIGHTING_REGIONS.left));
    change('Region name', 'other');
    change('Region name', 'left');
    change('Lighting (%)', '15');
    apply();
    expect(
      session!.document.draft.room.regions.find(
        (r) => r.id === LIGHTING_REGIONS.left
      )
    ).toMatchObject({ name: 'left', lighting: { intensity: 0.15 } });
    expect(session!.document.scope).toEqual(unfinished.scope);
    expect(bytes.get(ROOM_DRAFT_STORAGE_KEY)).toBe(savedBytes);
    expect(() =>
      stringifyRoomDraft(session!.document.draft, session!.document.scope)
    ).toThrow();
    act(() => session!.undo());
    expect(session!.document).toEqual(unfinished);
  });
  function selectedRegion(configured = false) {
    const joined = owner(createRegionLightingDocument(configured));
    act(() => joined.session.selectRegion(LIGHTING_REGIONS.left));
    return joined;
  }
  const left = (document: RoomDraftDocument) =>
    document.draft.room.regions.find((r) => r.id === LIGHTING_REGIONS.left)!;
  // Every region carries an intensity (rpg-project#725): full intensity is
  // the bright baseline, so there is no absent-versus-100 distinction.
  it('shows full intensity as 100, treats equal values as noops and commits a change once', () => {
    const joined = selectedRegion();
    const before = joined.session.document;
    const writes = joined.writes();
    expect(token('Lighting (%)')).toBe('100');
    apply();
    expect(joined.calls).toHaveLength(0);
    change('Lighting (%)', '100');
    apply();
    expect(joined.session.document).toBe(before);
    expect(joined.writes()).toBe(writes);
    change('Lighting (%)', '40');
    apply();
    expect(joined.calls.at(-1)).toEqual({
      kind: 'region-edit',
      target: { kind: 'region', id: LIGHTING_REGIONS.left },
      intensity: 0.4,
    });
    expect(left(joined.session.document).lighting).toEqual({
      intensity: 0.4,
    });
    expect(joined.session.document.draft.scene.version).toBe(
      before.draft.scene.version
    );
    expect(joined.writes()).toBe(writes + 1);
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
  });
  it('composes dirty rename and lighting as one history step preserving the full payload', () => {
    const joined = selectedRegion();
    const before = joined.session.document;
    const writes = joined.writes();
    change('Region name', 'Kitchen');
    change('Lighting (%)', '15');
    expect(joined.session.document).toBe(before);
    fireEvent.keyDown(screen.getByLabelText('Lighting (%)'), {
      key: 'Enter',
    });
    expect(joined.calls).toEqual([
      {
        kind: 'region-edit',
        target: { kind: 'region', id: LIGHTING_REGIONS.left },
        name: 'Kitchen',
        intensity: 0.15,
      },
    ]);
    expect(joined.writes()).toBe(writes + 1);
    const expected = structuredClone(before);
    Object.assign(left(expected), {
      name: 'Kitchen',
      lighting: { intensity: 0.15 },
    });
    expect(joined.session.document).toEqual(expected);
    act(() => joined.session.undo());
    expect(joined.session.document).toEqual(before);
    expect(joined.session.canUndo).toBe(false);
  });
  it.each(['101', '-1', '', 'text', 'Infinity'])(
    'invalid lighting %j refuses the entire form',
    (value) => {
      const joined = selectedRegion();
      const before = joined.session.document;
      const writes = joined.writes();
      change('Region name', 'Never');
      change('Lighting (%)', '15');
      change('Lighting (%)', value);
      apply();
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(token('Lighting (%)')).toBe(value);
      expect(joined.calls).toHaveLength(0);
      expect(joined.session.document).toBe(before);
      expect(joined.writes()).toBe(writes);
    }
  );
  it('collapse retains the form; cancel/escape/target/epoch/document retire staged lighting', () => {
    const joined = selectedRegion(true);
    const before = joined.session.document;
    const writes = joined.writes();
    const stage = () => change('Lighting (%)', '40');
    stage();
    expect(joined.session.document).toBe(before);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(token('Lighting (%)')).toBe('15');
    stage();
    fireEvent.keyDown(screen.getByLabelText('Lighting (%)'), {
      key: 'Escape',
    });
    expect(token('Lighting (%)')).toBe('15');
    stage();
    change('Region name', 'Never');
    joined.collapse(true);
    joined.collapse(false);
    expect(token('Lighting (%)')).toBe('40');
    expect(token('Region name')).toBe('Never');
    act(() => joined.session.cancelTransients());
    expect(token('Lighting (%)')).toBe('15');
    stage();
    act(() => joined.session.selectRegion(LIGHTING_REGIONS.right));
    act(() => joined.session.selectRegion(LIGHTING_REGIONS.left));
    expect(token('Lighting (%)')).toBe('15');
    stage();
    act(() => joined.session.renameDocument('Replaced'));
    expect(token('Lighting (%)')).toBe('15');
    expect(joined.calls).toHaveLength(0);
    expect(joined.writes()).toBe(writes + 1);
    change('Lighting (%)', '100');
    apply();
    expect(joined.calls.at(-1)).toEqual({
      kind: 'region-edit',
      target: { kind: 'region', id: LIGHTING_REGIONS.left },
      intensity: 1,
    });
    expect(left(joined.session.document).lighting).toEqual({ intensity: 1 });
  });
  it('notes carry no lighting; an unpainted region keeps its saved lighting and says it is not painted', () => {
    const joined = owner(createUnresolvedRegionLightingDocument());
    act(() => joined.session.mapLabelSelection.select('lighting-note'));
    expect(screen.queryByLabelText('Lighting (%)')).toBeNull();
    act(() => joined.session.selectRegion('lighting-unbound'));
    expect(token('Lighting (%)')).toBe('30');
    expect(
      screen.getByText('Not painted yet. Make it active and paint its cells.')
    ).toBeTruthy();
    act(() => joined.session.selectRegion(LIGHTING_REGIONS.left));
    expect(token('Lighting (%)')).toBe('15');
    expect(screen.getByText(/^Painted · \d+ hexes$/)).toBeTruthy();
  });
});

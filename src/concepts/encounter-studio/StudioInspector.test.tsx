import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createRegion, setRegionLighting } from '../world-building/regionEdits';
import type { RoomWallFinish } from '../world-building/regionFinishTypes';
import {
  eraseCells,
  floorCells,
  paintCells,
  parseRoomDocumentJson,
  placeRoomMonster,
  setRoomPartyStart,
  stringifyRoomDraft,
  type RoomDraftDocument,
} from '../world-building/roomDraft';
import { addProp, groupSelection } from '../world-building/sceneState';
import {
  SharedLinesContext,
  type SharedLinesInForm,
} from '../world-building/sharedLinesContext';
import { CreatureOrders } from '../world-building/SitePolicies';
import {
  applyStudioActorArrange,
  projectStudioArrange,
  type StudioArrangeIntent,
  type StudioArrangeTarget,
} from '../world-building/studioArrange';
import {
  createGuardCastDocument,
  GUARD,
  placeCastMember,
} from './fixtures/castDocument';
import { createCastleReadBackDocument } from './fixtures/castleReadBack';
import { castleEngineReadBack } from './fixtures/engineReadBack';
import { createFakeStudioSession } from './fixtures/fakeStudioSession';
import { createPopulatedStudioDocument } from './fixtures/studioDocument';
import { READ_BACK_VIEW_STORAGE_KEY } from './ReadBack';
import { StudioInspector, type StudioInspectorProps } from './StudioInspector';
import {
  studioInspectionOf,
  type EncounterStudioSession,
} from './studioSession';

function inspector(
  session: EncounterStudioSession,
  overrides: Partial<StudioInspectorProps> = {},
  wrapper?: React.JSXElementConstructor<{ children: React.ReactNode }>
) {
  const props: StudioInspectorProps = {
    session,
    inspection: studioInspectionOf(
      session.arrange,
      session.document.draft.scene
    ),
    view: 'layout',
    layoutTool: 'select',
    armedTool: null,
    onConfigure: vi.fn(),
    onMoveCreature: vi.fn(),
    onFrameChange: vi.fn(),
    onArmTool: vi.fn(),
    onOpenRegion: vi.fn(),
    onPlacePartyStart: vi.fn(),
    ...overrides,
  };
  render(<StudioInspector {...props} />, wrapper ? { wrapper } : undefined);
  return props;
}
const region = () => screen.getByRole('region', { name: 'Inspector' });
function selected(
  session: EncounterStudioSession,
  target: StudioArrangeTarget,
  regionResolutions?: Parameters<
    typeof projectStudioArrange
  >[0]['regionResolutions']
): EncounterStudioSession {
  return {
    ...session,
    arrange: projectStudioArrange({
      draft: session.document.draft,
      target,
      selectionRevision: 1,
      regionResolutions,
    }),
  };
}
function populated(): EncounterStudioSession {
  const session = createFakeStudioSession();
  const document = createPopulatedStudioDocument();
  return { ...session, document };
}
function withScene(): EncounterStudioSession {
  const session = createFakeStudioSession();
  let scene = addProp(
    session.document.draft.scene,
    'dnd5e:props:books',
    { x: 1, y: 0, z: 1, rotationY: 0 },
    'books'
  );
  scene = addProp(
    scene,
    'dnd5e:props:candle',
    { x: 2, y: 0, z: 1, rotationY: 0 },
    'candle'
  );
  scene = addProp(
    scene,
    'dnd5e:props:barrel',
    { x: 3, y: 0, z: 1, rotationY: 0 },
    'barrel'
  );
  scene = groupSelection(scene, ['books', 'candle'], 'shelf', 'Shelf');
  return {
    ...session,
    document: {
      ...session.document,
      draft: { ...session.document.draft, scene },
    },
  };
}

describe('StudioInspector', () => {
  it('nothing selected renders the Room heading', () => {
    inspector(createFakeStudioSession());
    expect(
      within(region()).getByRole('heading', { level: 2, name: 'Room' })
    ).toBeTruthy();
  });

  it('a wall selection renders the wall name heading', () => {
    inspector(selected(populated(), { kind: 'wall', id: 'studio-wall' }));
    expect(
      within(region()).getByRole('heading', {
        level: 2,
        name: 'Studio north wall',
      })
    ).toBeTruthy();
  });

  // Regions are the floor (rpg-project#725): the Size section is retired,
  // every map label is a note, and a region's finish rides in
  // scene.regionPresentation keyed by the region id.
  it("room view shows notes, party start and each region's room-default wall finish, and no size or floor default", () => {
    const session = createFakeStudioSession();
    let draft = setRoomPartyStart(session.document.draft, { q: 1, r: 0 });
    draft = createRegion(draft, 'hall', 'Hall');
    draft.scene = {
      ...draft.scene,
      version: 7,
      mapLabels: [
        { id: 'torch', text: 'Torch note', location: { x: 0, z: 0 } },
        { id: 'hall-note', text: 'Hall', location: { x: 1, z: 0 } },
      ],
      regionPresentation: {
        hall: {
          wallFinish: {
            materialRef: 'mat:stone',
            patternStart: {} as RoomWallFinish['patternStart'],
          },
        },
      },
    };
    const props = inspector({
      ...session,
      document: { ...session.document, draft },
    });
    const room = within(region());
    expect(room.queryByRole('textbox', { name: 'Width (hexes)' })).toBeNull();
    expect(room.queryByRole('region', { name: 'Size' })).toBeNull();
    fireEvent.click(
      room.getByRole('button', { name: 'Select note Torch note' })
    );
    expect(session.mapLabelSelection.select).toHaveBeenCalledWith('torch');
    fireEvent.click(room.getByRole('button', { name: 'Select note Hall' }));
    expect(session.mapLabelSelection.select).toHaveBeenLastCalledWith(
      'hall-note'
    );
    expect(room.getByText('Hex 1, 0')).toBeTruthy();
    fireEvent.click(room.getByRole('button', { name: 'Move party start' }));
    expect(props.onPlacePartyStart).toHaveBeenCalledTimes(1);
    expect(room.getByText('Hall: mat:stone')).toBeTruthy();
    fireEvent.click(room.getByRole('button', { name: 'Edit region Hall' }));
    expect(props.onOpenRegion).toHaveBeenCalledWith('hall');
    expect(room.queryByText(/floor.default|default floor/i)).toBeNull();
    expect(room.queryByLabelText(/floor/i)).toBeNull();
  });

  it('group view lists its members and ungroups through one intent', () => {
    const ungroup = vi.fn();
    const session = selected(withScene(), { kind: 'scene', ids: ['shelf'] });
    inspector({
      ...session,
      propControls: {
        ...session.propControls,
        groupActions: (
          <button type="button" onClick={ungroup}>
            Ungroup
          </button>
        ),
      },
    });
    const view = within(region());
    expect(view.getByRole('heading', { level: 2, name: 'Shelf' })).toBeTruthy();
    fireEvent.click(view.getByRole('button', { name: 'Select member books' }));
    expect(session.selectScene).toHaveBeenCalledWith(['books']);
    expect(
      view.getByRole('button', { name: 'Select member candle' })
    ).toBeTruthy();
    fireEvent.click(view.getByRole('button', { name: 'Ungroup' }));
    expect(ungroup).toHaveBeenCalledTimes(1);
    expect(view.queryByRole('region', { name: 'Behaviour' })).toBeNull();
  });

  it('label view shows text and cell and renames through one intent', () => {
    const session = createFakeStudioSession();
    session.document.draft.scene.mapLabels = [
      { id: 'note', text: 'Old note', location: { x: 1.5, z: -2 } },
    ];
    const live = selected(session, { kind: 'label', id: 'note' });
    inspector(live);
    const view = within(region());
    expect(
      (view.getByLabelText('Rename label') as HTMLInputElement).value
    ).toBe('Old note');
    expect(
      (view.getByLabelText('Label world X') as HTMLInputElement).value
    ).toBe('1.5');
    expect(
      (view.getByLabelText('Label world Z') as HTMLInputElement).value
    ).toBe('-2');
    fireEvent.change(view.getByLabelText('Rename label'), {
      target: { value: 'New note' },
    });
    fireEvent.submit(view.getByRole('form', { name: 'Arrange selected noun' }));
    expect(live.commitArrange).toHaveBeenCalledExactlyOnceWith({
      kind: 'label-edit',
      target: { kind: 'label', id: 'note' },
      text: 'New note',
    });
  });

  it('party start view shows its cell and Move arms the gesture', () => {
    const session = createFakeStudioSession();
    const draft = setRoomPartyStart(session.document.draft, { q: 2, r: -1 });
    const props = inspector(
      selected(
        { ...session, document: { ...session.document, draft } },
        {
          kind: 'start',
        }
      )
    );
    const view = within(region());
    expect(
      view.getByRole('heading', { level: 2, name: 'Party start' })
    ).toBeTruthy();
    expect(
      (view.getByLabelText('Starting hex q') as HTMLInputElement).value
    ).toBe('2');
    expect(
      (view.getByLabelText('Starting hex r') as HTMLInputElement).value
    ).toBe('-1');
    fireEvent.click(view.getByRole('button', { name: 'Move party start' }));
    expect(props.onPlacePartyStart).toHaveBeenCalledTimes(1);
  });

  it('two picked roots show only the pick strip, and Group selection is offered', () => {
    const group = vi.fn();
    const session = selected(withScene(), {
      kind: 'scene',
      ids: ['shelf', 'barrel'],
    });
    inspector({
      ...session,
      propControls: {
        ...session.propControls,
        groupActions: (
          <button type="button" onClick={group}>
            Group selection
          </button>
        ),
      },
    });
    const view = within(region());
    expect(
      view.getByRole('heading', { level: 2, name: '2 props picked' })
    ).toBeTruthy();
    expect(view.queryByRole('region', { name: 'Size' })).toBeNull();
    expect(view.getByLabelText('World X')).toBeTruthy();
    fireEvent.click(view.getByRole('button', { name: 'Group selection' }));
    expect(group).toHaveBeenCalledTimes(1);
  });

  it('hex view shows the fixed play values read-only', () => {
    inspector(
      selected(createFakeStudioSession(), { kind: 'hex', cell: { q: 1, r: 0 } })
    );
    const view = within(region());
    expect(view.getByText('Cell q 1, r 0')).toBeTruthy();
    const play = within(view.getByRole('region', { name: 'Play' }));
    expect(
      play.getByText(
        'Void: transparent · Lighting: bright · Standing: centre-covered'
      )
    ).toBeTruthy();
    expect(play.queryByRole('textbox')).toBeNull();
    expect(play.queryByRole('combobox')).toBeNull();
    expect(
      view.queryByRole('form', { name: 'Arrange selected noun' })
    ).toBeNull();
  });

  // A region's cells are floor (rpg-project#725), so the named hex is walkable.
  it('hex view names the region and lighting and opens that region', () => {
    const session = createFakeStudioSession();
    let draft = createRegion(session.document.draft, 'hall', 'Hall');
    draft = paintCells(draft, [{ q: 0, r: 0 }], 'hall');
    draft = setRegionLighting(draft, 'hall', 0.25);
    const props = inspector(
      selected(
        { ...session, document: { ...session.document, draft } },
        {
          kind: 'hex',
          cell: { q: 0, r: 0 },
        }
      )
    );
    const view = within(region());
    expect(view.getByText(/Hall · Lighting: 25%/)).toBeTruthy();
    expect(view.getByText('Walkable floor.')).toBeTruthy();
    fireEvent.click(view.getByRole('button', { name: 'Edit region Hall' }));
    expect(props.onOpenRegion).toHaveBeenCalledWith('hall');
  });

  // The hex view names the region a cell is in and offers to make it the
  // region Paint brushes into (rpg-project#725 R5).
  it('hex view makes the region at the cell the active one', () => {
    const session = createFakeStudioSession();
    let draft = createRegion(session.document.draft, 'hall', 'Hall');
    draft = paintCells(draft, [{ q: 0, r: 0 }], 'hall');
    const onMakeActive = vi.fn();
    inspector(
      selected(
        { ...session, document: { ...session.document, draft } },
        { kind: 'hex', cell: { q: 0, r: 0 } }
      ),
      { onMakeActive, activeRegionId: draft.room.implicitRegionId }
    );
    const view = within(region());
    expect(view.getByText(/Region: Hall/)).toBeTruthy();
    fireEvent.click(view.getByRole('button', { name: 'Make Hall active' }));
    expect(onMakeActive).toHaveBeenCalledExactlyOnceWith('hall');
  });

  // The region view (rpg-project#725): its name — the label on the map — and
  // its lighting in one form, its paint status, Make active, and Remove
  // except for the implicit region.
  it('region view shows name, lighting, paint status, Make active and Remove', () => {
    const session = createFakeStudioSession();
    let draft = createRegion(session.document.draft, 'hall', 'Hall');
    draft = paintCells(
      draft,
      [
        { q: 0, r: 0 },
        { q: 1, r: 0 },
      ],
      'hall'
    );
    draft = setRegionLighting(draft, 'hall', 0.4);
    const onMakeActive = vi.fn();
    const hall = selected(
      { ...session, document: { ...session.document, draft } },
      { kind: 'region', id: 'hall' }
    );
    inspector(hall, {
      onMakeActive,
      activeRegionId: draft.room.implicitRegionId,
    });
    const view = within(region());
    expect(view.getByRole('heading', { level: 2, name: 'Hall' })).toBeTruthy();
    expect((view.getByLabelText('Region name') as HTMLInputElement).value).toBe(
      'Hall'
    );
    expect(
      (view.getByLabelText('Lighting (%)') as HTMLInputElement).value
    ).toBe('40');
    expect(view.getByText('Painted · 2 hexes')).toBeTruthy();
    expect(view.getByRole('button', { name: 'Remove region' })).toBeTruthy();
    fireEvent.click(view.getByRole('button', { name: 'Make active' }));
    expect(onMakeActive).toHaveBeenCalledExactlyOnceWith('hall');
    cleanup();
    inspector(hall, { onMakeActive, activeRegionId: 'hall' });
    expect(
      within(region())
        .getByRole('button', { name: 'Active · New floor goes here' })
        .getAttribute('aria-pressed')
    ).toBe('true');
    cleanup();
    inspector(
      selected(
        { ...session, document: { ...session.document, draft } },
        { kind: 'region', id: draft.room.implicitRegionId }
      )
    );
    expect(
      within(region()).queryByRole('button', { name: 'Remove region' })
    ).toBeNull();
  });

  it('hex view with no region says none is drawn', () => {
    inspector(
      selected(createFakeStudioSession(), { kind: 'hex', cell: { q: 0, r: 0 } })
    );
    expect(within(region()).getByText('No region is drawn here.')).toBeTruthy();
  });

  it('wall view shows finish, endpoints, height and Place a door, and Place a door arms the door tool', () => {
    const props = inspector(
      selected(populated(), { kind: 'wall', id: 'studio-wall' })
    );
    const view = within(region());
    expect(view.getByLabelText('Wall height')).toBeTruthy();
    fireEvent.click(view.getByRole('button', { name: 'About Wall height' }));
    expect(
      view.getByText(
        'Visual height only; does not change movement, sight, or door behavior.'
      )
    ).toBeTruthy();
    expect(view.getByLabelText('Start X')).toBeTruthy();
    expect(view.getByLabelText('End Z')).toBeTruthy();
    expect(
      view.getByRole('button', { name: 'Change wall appearance' })
    ).toBeTruthy();
    fireEvent.click(view.getByRole('button', { name: 'Place a door' }));
    expect(props.onArmTool).toHaveBeenCalledExactlyOnceWith('door');
  });

  it('door view shows position and width and removes the door through one intent', () => {
    const live = selected(populated(), {
      kind: 'door',
      wallId: 'studio-wall',
      openingId: 'studio-opening',
      doorId: 'studio-door',
    });
    inspector(live);
    const view = within(region());
    expect(
      (view.getByLabelText('Along wall position') as HTMLInputElement).value
    ).toBe('6');
    expect((view.getByLabelText('Door width') as HTMLInputElement).value).toBe(
      '2'
    );
    expect(
      view.getByRole('heading', { level: 2, name: 'Door · Double Door' })
    ).toBeTruthy();
    expect(view.queryByText(/dnd5e:env:dark-fortress/)).toBeNull();
    expect(
      view.getByRole('button', { name: /Copy model id/ }).getAttribute('title')
    ).toContain('dnd5e:env:dark-fortress:wall_door_double_01');
    fireEvent.click(view.getByRole('button', { name: 'Delete doorway' }));
    expect(live.commitArrange).toHaveBeenCalledExactlyOnceWith({
      kind: 'door-remove',
      target: {
        kind: 'door',
        wallId: 'studio-wall',
        openingId: 'studio-opening',
        doorId: 'studio-door',
      },
    });
  });

  describe('the hex exit (rpg-project#578)', () => {
    function hexSession(cell: { q: number; r: number }) {
      const base = populated();
      const cleared = eraseCells(
        base.document.draft,
        floorCells(base.document.draft)
      );
      const document = {
        ...base.document,
        draft: paintCells(cleared, [
          { q: 2, r: 0 },
          { q: 3, r: 0 },
        ]),
      };
      return selected({ ...base, document }, { kind: 'hex', cell });
    }

    it('a walkable hex with no exit offers Add exit, which writes the id at the hex', () => {
      const live = hexSession({ q: 3, r: 0 });
      inspector(live);
      const view = within(region());
      expect(view.getByText(/No exit here/)).toBeTruthy();
      fireEvent.click(view.getByRole('button', { name: 'Add exit' }));
      fireEvent.change(view.getByLabelText('Exit id'), {
        target: { value: 'postern' },
      });
      fireEvent.click(view.getByRole('button', { name: 'Apply exit' }));
      expect(live.exits.set).toHaveBeenCalledExactlyOnceWith(
        { q: 3, r: 0 },
        'postern'
      );
    });

    it('a duplicate exit id is refused at the field', () => {
      const live = hexSession({ q: 3, r: 0 });
      inspector(live);
      const view = within(region());
      fireEvent.click(view.getByRole('button', { name: 'Add exit' }));
      fireEvent.change(view.getByLabelText('Exit id'), {
        target: { value: 'studio-exit' },
      });
      fireEvent.click(view.getByRole('button', { name: 'Apply exit' }));
      expect(view.getByRole('alert').textContent).toBe(
        'Site exit at index 1: duplicate exit id: studio-exit'
      );
      expect(live.exits.set).not.toHaveBeenCalled();
    });

    it('a hex with an exit shows its id, with rename and Remove', () => {
      const live = hexSession({ q: 2, r: 0 });
      inspector(live);
      const view = within(region());
      expect(view.getByText(/Exit studio-exit/)).toBeTruthy();
      fireEvent.click(view.getByRole('button', { name: 'Rename exit' }));
      fireEvent.change(view.getByLabelText('Exit id'), {
        target: { value: 'gate' },
      });
      fireEvent.click(view.getByRole('button', { name: 'Apply rename' }));
      expect(live.exits.set).toHaveBeenLastCalledWith({ q: 2, r: 0 }, 'gate');
      fireEvent.click(view.getByRole('button', { name: 'Remove exit' }));
      expect(live.exits.set).toHaveBeenLastCalledWith({ q: 2, r: 0 }, null);
    });

    it('an unwalkable hex offers no exit', () => {
      inspector(hexSession({ q: 0, r: 0 }));
      const view = within(region());
      expect(view.queryByRole('button', { name: 'Add exit' })).toBeNull();
      expect(view.getByText('An exit needs walkable floor.')).toBeTruthy();
    });

    it("the exit form's help names the blocking-prop refusal", () => {
      inspector(hexSession({ q: 3, r: 0 }));
      const view = within(region());
      fireEvent.click(view.getByRole('button', { name: 'About Exit' }));
      expect(
        view.getByText(
          'An exit under a blocking prop is refused when the encounter is played.'
        )
      ).toBeTruthy();
    });
  });

  describe('the door state (rpg-project#578)', () => {
    const DOOR = {
      kind: 'door',
      wallId: 'studio-wall',
      openingId: 'studio-opening',
      doorId: 'studio-door',
    } as const;
    function doorSession(
      binding: NonNullable<
        RoomDraftDocument['draft']['room']['doorBindings']
      >[string]
    ): EncounterStudioSession {
      const base = populated();
      const document = structuredClone(base.document);
      document.draft.room.doorBindings = {
        ...document.draft.room.doorBindings,
        'studio-door': binding,
      };
      return selected({ ...base, document }, DOOR);
    }

    it('state is a pick-list of open, closed and locked that applies on change', () => {
      const live = doorSession({ closed: true });
      inspector(live);
      const state = within(region()).getByLabelText(
        'Door state'
      ) as HTMLSelectElement;
      expect(state.value).toBe('closed');
      expect([...state.options].map((option) => option.text)).toEqual([
        'Open',
        'Closed',
        'Locked',
      ]);
      fireEvent.change(state, { target: { value: 'locked' } });
      expect(live.doors.setBinding).toHaveBeenCalledExactlyOnceWith(
        'studio-door',
        { locked: [{ ability: 'str', dc: 15 }] }
      );
    });

    it('a lock row edits ability, tool and DC through the door edits', () => {
      const live = doorSession({ locked: [{ ability: 'str', dc: 15 }] });
      inspector(live);
      const view = within(region());
      fireEvent.change(view.getByLabelText('Ability for check 1 of the lock'), {
        target: { value: 'dex' },
      });
      expect(live.doors.setBinding).toHaveBeenLastCalledWith('studio-door', {
        locked: [{ ability: 'dex', dc: 15 }],
      });
      fireEvent.change(view.getByLabelText('Tool for check 1 of the lock'), {
        target: { value: 'thieves-tools' },
      });
      expect(live.doors.setBinding).toHaveBeenLastCalledWith('studio-door', {
        locked: [{ ability: 'str', dc: 15, tool: 'thieves-tools' }],
      });
      fireEvent.click(
        view.getByRole('button', { name: 'Add check to the lock' })
      );
      expect(live.doors.setBinding).toHaveBeenLastCalledWith('studio-door', {
        locked: [
          { ability: 'str', dc: 15 },
          { ability: 'str', dc: 15 },
        ],
      });
    });

    it('removing the last lock check returns the door to closed', () => {
      const live = doorSession({ locked: [{ ability: 'dex', dc: 15 }] });
      inspector(live);
      fireEvent.click(
        within(region()).getByRole('button', {
          name: 'Remove check 1 from the lock',
        })
      );
      expect(live.doors.setBinding).toHaveBeenCalledExactlyOnceWith(
        'studio-door',
        { closed: true }
      );
    });

    it('Hidden by names the concealment that lists the door, or Not hidden', () => {
      const live = doorSession({ closed: true });
      inspector(live);
      const hidden = within(region()).getByLabelText(
        'Hidden by'
      ) as HTMLSelectElement;
      expect(hidden.value).toBe('studio-secret');
      expect([...hidden.options].map((option) => option.text)).toEqual([
        'Not hidden',
        'studio-secret',
      ]);
      fireEvent.change(hidden, { target: { value: '' } });
      expect(live.concealments.setDoorHiddenBy).toHaveBeenCalledExactlyOnceWith(
        'studio-door',
        null
      );
    });
  });

  it('creature view shows look, facing and the creature orders form', () => {
    const session = createFakeStudioSession();
    const draft = placeRoomMonster(session.document.draft, {
      id: 'guard',
      ref: 'dnd5e:monsters:skeleton',
      startingCell: { location: { q: 0, r: 0 } },
    });
    const live = selected(
      {
        ...session,
        document: { ...session.document, draft },
        socialControls: {
          ...session.socialControls,
          selection: <form aria-label="Creature orders" />,
        },
      },
      { kind: 'actor', id: 'guard' }
    );
    const props = inspector(live);
    const view = within(region());
    expect(view.getByLabelText('NPC appearance')).toBeTruthy();
    expect(view.getByLabelText('Starting facing')).toBeTruthy();
    expect(view.getByRole('form', { name: 'Creature orders' })).toBeTruthy();
    // Factions and dispositions are Sides (rpg-project#970).
    fireEvent.click(view.getByRole('button', { name: 'Edit sides' }));
    expect(props.onConfigure).toHaveBeenCalledWith('factions');
  });

  it('a selected creature lists the conversations the engine says it carries', () => {
    const session = createFakeStudioSession();
    const draft = placeRoomMonster(session.document.draft, {
      id: 'guard',
      ref: 'dnd5e:monsters:skeleton',
      startingCell: { location: { q: 0, r: 0 } },
    });
    const live = selected(
      { ...session, document: { ...session.document, draft } },
      { kind: 'actor', id: 'guard' }
    );
    const open = vi.fn();
    const shown: SharedLinesInForm = {
      lineCount: () => undefined,
      open,
      carriedBy: (kind, id) =>
        kind === 'creature' && id === 'guard'
          ? [{ id: 'the-gate', lines: 3 }]
          : [],
    };
    const withLines = ({ children }: { children: React.ReactNode }) => (
      <SharedLinesContext.Provider value={shown}>
        {children}
      </SharedLinesContext.Provider>
    );
    inspector(live, {}, withLines);
    const view = within(region());
    const heading = view.getByText('Conversations');
    expect(heading).toBeTruthy();
    // At the top of the Inspector: before the read-back, when it renders.
    const readBackRoot = view.queryByText('Read back');
    if (readBackRoot) {
      expect(
        heading.compareDocumentPosition(readBackRoot) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
    fireEvent.click(
      view.getByRole('button', { name: 'Open the-gate in Conversations' })
    );
    expect(open).toHaveBeenCalledWith('the-gate');
    cleanup();

    // Another creature carries none: no heading.
    const other = placeRoomMonster(session.document.draft, {
      id: 'cook',
      ref: 'dnd5e:monsters:skeleton',
      startingCell: { location: { q: 0, r: 0 } },
    });
    inspector(
      selected(
        { ...session, document: { ...session.document, draft: other } },
        { kind: 'actor', id: 'cook' }
      ),
      {},
      withLines
    );
    expect(within(region()).queryByText('Conversations')).toBeNull();
  });

  it('a creature view never renders the Factions form', () => {
    const session = createFakeStudioSession();
    const draft = placeRoomMonster(session.document.draft, {
      id: 'guard',
      ref: 'dnd5e:monsters:skeleton',
      startingCell: { location: { q: 0, r: 0 } },
    });
    inspector(
      selected(
        {
          ...session,
          document: { ...session.document, draft },
          socialControls: {
            ...session.socialControls,
            factions: <form aria-label="Factions" />,
          },
        },
        { kind: 'actor', id: 'guard' }
      )
    );
    expect(
      within(region()).queryByRole('form', { name: 'Factions' })
    ).toBeNull();
  });

  it('prop view shows position, the arrange extras and prop orders for a declared prop', () => {
    const session = selected(withScene(), { kind: 'scene', ids: ['barrel'] });
    inspector({
      ...session,
      socialControls: {
        ...session.socialControls,
        selection: <form aria-label="Prop orders" />,
      },
    });
    const view = within(region());
    expect(
      view.getByRole('heading', { level: 2, name: 'barrel' })
    ).toBeTruthy();
    expect(view.getByLabelText('World X')).toBeTruthy();
    expect(view.getByText('Reused actions and light controls')).toBeTruthy();
    expect(view.getByRole('form', { name: 'Prop orders' })).toBeTruthy();
    expect(view.queryByText('Reused group actions')).toBeNull();
  });

  it('a refused wall edit keeps the staged height and shows the refusal', () => {
    const live = selected(populated(), { kind: 'wall', id: 'studio-wall' });
    inspector({ ...live, commitArrange: vi.fn(() => false) });
    const view = within(region());
    fireEvent.change(view.getByLabelText('Wall height'), {
      target: { value: '5' },
    });
    fireEvent.submit(view.getByRole('form', { name: 'Arrange selected noun' }));
    expect(view.getByRole('alert').textContent).toMatch(/refused/);
    expect((view.getByLabelText('Wall height') as HTMLInputElement).value).toBe(
      '5'
    );
  });

  describe('S1 the creature view names its cast member', () => {
    const LOOK = 'dnd5e:npcs:kingdom:soldier-male-01-style-02-b';
    function castSession(
      document: RoomDraftDocument,
      id: string
    ): EncounterStudioSession {
      return selected(
        { ...createFakeStudioSession(), document },
        { kind: 'actor', id }
      );
    }
    const castSection = () =>
      within(within(region()).getByRole('region', { name: 'Cast member' }));
    /** The value a cast summary gives one term. */
    const fact = (term: string): string =>
      castSection()
        .getAllByRole('term')
        .find((dt) => dt.firstChild?.textContent?.trim() === term)
        ?.nextElementSibling?.textContent?.trim() ?? '';

    it('the creature view names its cast member and links to it', () => {
      const onOpenCastMember = vi.fn();
      inspector(castSession(createGuardCastDocument(), 'gate-1'), {
        onOpenCastMember,
      });
      expect(fact('Cast member')).toBe('Guard · stat block guard');
      expect(
        castSection().getByText('Changes to Guard reach every placement.')
      ).toBeTruthy();
      expect(fact('Stat block')).toBe('base Human');
      expect(
        castSection().getByText(
          "Stamped at placement. Changing Guard's default faction does not change this."
        )
      ).toBeTruthy();
      fireEvent.click(
        castSection().getByRole('button', { name: 'Open cast member Guard' })
      );
      expect(onOpenCastMember).toHaveBeenCalledWith(GUARD);
    });

    it('a look equal to the default reads as the default, a changed one as stamped', () => {
      const document = createGuardCastDocument();
      const stamped = placeCastMember(document, 'gate-3', GUARD, 2, LOOK);
      inspector(castSession(stamped, 'gate-1'));
      expect(fact('Look')).toBe("Cast member's default");
      cleanup();
      inspector(castSession(stamped, 'gate-3'));
      expect(fact('Look')).toBe('Stamped at placement');
    });

    it("changing one placement's look leaves its sibling unchanged", () => {
      const document = createGuardCastDocument();
      const session = castSession(document, 'gate-1');
      inspector(session);
      const style = within(region()).getByLabelText('Style');
      const choice = within(style).getByRole('option', {
        name: '02',
      }) as HTMLOptionElement;
      fireEvent.change(style, { target: { value: choice.value } });
      fireEvent.click(within(region()).getByRole('button', { name: 'Apply' }));
      expect(session.commitArrange).toHaveBeenCalledTimes(1);
      const intent = vi.mocked(session.commitArrange).mock
        .calls[0]![0] as Extract<StudioArrangeIntent, { kind: 'actor-start' }>;
      expect(intent).toMatchObject({
        kind: 'actor-start',
        target: { kind: 'actor', id: 'gate-1' },
      });
      const next = applyStudioActorArrange(document.draft, intent);
      const [first, second] = next.room.monsterDeclarations;
      expect(first!.appearanceRef).toBe(
        'dnd5e:npcs:kingdom:soldier-male-01-style-02-a'
      );
      expect(second).toEqual(document.draft.room.monsterDeclarations[1]);
    });

    it('a placement whose stat block is missing warns, offers the cast and reassigns through one intent', () => {
      const document = placeCastMember(
        createGuardCastDocument(),
        'lost-1',
        'dnd5e:monsters:x',
        2
      );
      const session = castSession(document, 'lost-1');
      inspector(session);
      expect(castSection().getByRole('alert').textContent).toBe(
        "This placement's stat block, dnd5e:monsters:x, is not in the cast."
      );
      const pick = castSection().getByLabelText('Reassign to cast member');
      expect(
        [...pick.querySelectorAll('option')]
          .filter((option) => !option.disabled)
          .map((option) => option.value)
      ).toEqual([GUARD]);
      fireEvent.change(pick, { target: { value: GUARD } });
      fireEvent.click(castSection().getByRole('button', { name: 'Reassign' }));
      expect(session.creatures.setDefinition).toHaveBeenCalledTimes(1);
      expect(session.creatures.setDefinition).toHaveBeenCalledWith(
        'lost-1',
        GUARD
      );
    });

    it('a placement with a missing stat block still saves locally', () => {
      const document = placeCastMember(
        createGuardCastDocument(),
        'lost-1',
        'dnd5e:monsters:x',
        2
      );
      expect(
        parseRoomDocumentJson(
          stringifyRoomDraft(document.draft, document.scope)
        )
      ).toEqual(document);
    });
  });

  describe('S1 a selected cast member', () => {
    it('the inspector shows the cast member form, not a creature view', () => {
      const session = selected(
        {
          ...createFakeStudioSession(),
          document: createGuardCastDocument(),
        },
        { kind: 'cast', ref: GUARD }
      );
      expect(
        studioInspectionOf(session.arrange, session.document.draft.scene)
          .selection
      ).toEqual({ kind: 'castMember', ref: GUARD });
      inspector(session);
      const view = within(region());
      expect(
        view.getByRole('heading', { level: 2, name: 'Guard' })
      ).toBeTruthy();
      expect(
        view.getByRole('form', { name: 'Cast member Guard' })
      ).toBeTruthy();
      expect(view.queryByLabelText('Map name')).toBeNull();
      expect(view.queryByLabelText('Starting hex q')).toBeNull();
      fireEvent.click(
        view.getByRole('button', { name: 'Select placement gate-2' })
      );
      expect(session.creatures.select).toHaveBeenCalledWith('gate-2');
    });

    it('a cast target whose member is gone projects to nothing', () => {
      const document = createGuardCastDocument();
      expect(
        projectStudioArrange({
          draft: document.draft,
          scope: {},
          target: { kind: 'cast', ref: 'dnd5e:monsters:nobody' },
          selectionRevision: 1,
        })
      ).toBeNull();
    });
  });

  describe('S5 type scale and grouping', () => {
    function creatureSession(): EncounterStudioSession {
      const session = createFakeStudioSession();
      const draft = placeRoomMonster(session.document.draft, {
        id: 'guard',
        ref: 'dnd5e:monsters:skeleton',
        startingCell: { location: { q: 0, r: 0 } },
      });
      const monster = draft.room.monsterDeclarations[0]!;
      return selected(
        {
          ...session,
          document: { ...session.document, draft },
          socialControls: {
            ...session.socialControls,
            selection: (
              <CreatureOrders
                scope={{ factions: [{ id: 'garrison' }] }}
                room={draft.room}
                monster={monster}
                binding={{ faction: 'garrison' }}
                onFactionChange={vi.fn()}
                onOrdersChange={vi.fn()}
              />
            ),
          },
        },
        { kind: 'actor', id: 'guard' }
      );
    }
    const sectionTitles = (level: number): string[] =>
      within(region())
        .getAllByRole('heading', { level })
        .map((heading) => heading.textContent ?? '');

    it('a creature view has a Placement and a Behaviour section in that order', () => {
      inspector(creatureSession());
      expect(sectionTitles(3)).toEqual(['Read back', 'Placement', 'Behaviour']);
      const placement = within(region()).getByRole('region', {
        name: 'Placement',
      });
      expect(within(placement).getByLabelText('Map name')).toBeTruthy();
      expect(within(placement).getByLabelText('Starting facing')).toBeTruthy();
      expect(
        within(placement).getByRole('button', { name: 'Move creature' })
      ).toBeTruthy();
      const behaviour = within(region()).getByRole('region', {
        name: 'Behaviour',
      });
      expect(within(behaviour).getByLabelText('Creature faction')).toBeTruthy();
      expect(within(placement).queryByLabelText('Creature faction')).toBeNull();
    });

    it('Inherits and Overrides are subsection headings', () => {
      inspector(creatureSession());
      const behaviour = within(region()).getByRole('region', {
        name: 'Behaviour',
      });
      const titles = within(behaviour)
        .getAllByRole('heading', { level: 4 })
        .map((heading) => heading.textContent);
      expect(titles).toContain('Inherits');
      expect(titles).toContain('Overrides');
      expect(
        within(behaviour).getByRole('region', { name: 'Inherits' })
      ).toBeTruthy();
      expect(
        within(behaviour).getByRole('region', { name: 'Overrides' })
      ).toBeTruthy();
    });

    it('a prop view has Placement and Behaviour', () => {
      const session = selected(withScene(), { kind: 'scene', ids: ['barrel'] });
      inspector({
        ...session,
        socialControls: {
          ...session.socialControls,
          selection: <form aria-label="Prop orders" />,
        },
      });
      expect(sectionTitles(3)).toEqual(['Read back', 'Placement', 'Behaviour']);
      const placement = within(region()).getByRole('region', {
        name: 'Placement',
      });
      expect(within(placement).getByLabelText('World X')).toBeTruthy();
      const behaviour = within(region()).getByRole('region', {
        name: 'Behaviour',
      });
      expect(
        within(behaviour).getByRole('form', { name: 'Prop orders' })
      ).toBeTruthy();
    });

    it('a wall view separates wall placement from immediate owned-section edits', () => {
      inspector(selected(populated(), { kind: 'wall', id: 'studio-wall' }));
      expect(sectionTitles(3)).toEqual(['Placement', 'Wall sections']);
      expect(
        within(region()).getByRole('region', { name: 'Wall sections' })
      ).toBeTruthy();
      expect(
        within(
          within(region()).getByRole('region', { name: 'Placement' })
        ).getByLabelText('Start X')
      ).toBeTruthy();
    });
  });

  describe('S5 words, not ids', () => {
    const ID = '4cbfe6a7-d24c-4ef5-a0cc-a188b902d921';
    function unnamed(): EncounterStudioSession {
      const session = createFakeStudioSession();
      const draft = placeRoomMonster(session.document.draft, {
        id: ID,
        ref: 'dnd5e:monsters:goblin',
        startingCell: { location: { q: 0, r: 0 } },
      });
      const monster = draft.room.monsterDeclarations[0]!;
      return selected(
        {
          ...session,
          document: { ...session.document, draft },
          socialControls: {
            ...session.socialControls,
            selection: (
              <CreatureOrders
                scope={{}}
                room={draft.room}
                monster={monster}
                binding={undefined}
                onFactionChange={vi.fn()}
                onOrdersChange={vi.fn()}
                titled={false}
              />
            ),
          },
        },
        { kind: 'actor', id: ID }
      );
    }

    it('the creature view never prints the placement id as text', () => {
      inspector(unnamed());
      expect(region().textContent).not.toContain(ID);
      expect(
        within(region()).getByRole('heading', { level: 2, name: 'Goblin' })
      ).toBeTruthy();
    });

    it('Copy id copies the placement id', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      });
      inspector(unnamed());
      const copy = within(region()).getByRole('button', {
        name: 'Copy placement id',
      });
      expect(copy.getAttribute('title')).toBe(ID);
      fireEvent.click(copy);
      expect(writeText).toHaveBeenCalledWith(ID);
      expect(await within(region()).findByText('Copied')).toBeTruthy();
    });

    it('the kind shows its name with the ref on hover', () => {
      inspector(unnamed());
      const kind = within(region()).getByText('Kind', { selector: 'dt' })
        .nextElementSibling as HTMLElement;
      expect(kind.textContent).toBe('Goblin');
      expect(kind.getAttribute('title')).toBe('dnd5e:monsters:goblin');
      expect(region().textContent).not.toContain('Rules:');
    });
  });

  describe('S5 Apply, Cancel and help off the flow', () => {
    function goblin(): EncounterStudioSession {
      const session = createFakeStudioSession();
      const draft = placeRoomMonster(session.document.draft, {
        id: 'guard',
        ref: 'dnd5e:monsters:skeleton',
        startingCell: { location: { q: 0, r: 0 } },
      });
      return selected(
        { ...session, document: { ...session.document, draft } },
        { kind: 'actor', id: 'guard' }
      );
    }

    it('no button, status or message in the studio contains Arrange', () => {
      const views: EncounterStudioSession[] = [
        createFakeStudioSession(),
        goblin(),
        selected(populated(), { kind: 'wall', id: 'studio-wall' }),
        selected(populated(), {
          kind: 'door',
          wallId: 'studio-wall',
          openingId: 'studio-opening',
          doorId: 'studio-door',
        }),
        selected(withScene(), { kind: 'scene', ids: ['barrel'] }),
        selected(withScene(), { kind: 'scene', ids: ['barrel', 'shelf'] }),
        selected(populated(), { kind: 'start' }),
      ];
      for (const session of views) {
        inspector(session);
        const visible = [
          ...within(region()).queryAllByRole('button'),
          ...within(region()).queryAllByRole('status'),
          ...within(region()).queryAllByRole('alert'),
          ...region().querySelectorAll('h2, h3, h4, p, label, dt, dd'),
        ].map((element) => element.textContent ?? '');
        expect(visible.filter((text) => /Arrange/.test(text))).toEqual([]);
        cleanup();
      }
    });

    it('Map name has a help affordance and no inline sentence', () => {
      inspector(goblin());
      const sentence =
        'Map name is an authoring label, not a stat-block change.';
      const help = within(region()).getByRole('button', {
        name: 'About Map name',
      });
      expect(help.getAttribute('aria-expanded')).toBe('false');
      const text = within(region()).getByText(sentence);
      // Hidden until asked for, and not a paragraph in the form's flow.
      expect(text.hidden).toBe(true);
      expect(text.closest('p')).toBeNull();
      fireEvent.click(help);
      expect(help.getAttribute('aria-expanded')).toBe('true');
      expect(text.hidden).toBe(false);
    });

    it('the About this panel disclosure is collapsed by default', () => {
      inspector(selected(populated(), { kind: 'wall', id: 'studio-wall' }));
      const about = within(region())
        .getByText('About this panel')
        .closest('details')!;
      expect(about.open).toBe(false);
      expect(about.textContent).toContain('Heading is Start → End');
    });

    it('changing facing commits one intent without Apply', () => {
      const session = goblin();
      inspector(session);
      fireEvent.change(within(region()).getByLabelText('Starting facing'), {
        target: { value: 'ne' },
      });
      expect(session.commitArrange).toHaveBeenCalledTimes(1);
      expect(session.commitArrange).toHaveBeenCalledWith({
        kind: 'actor-start',
        target: { kind: 'actor', id: 'guard' },
        facing: { kind: 'compass', value: 'ne' },
      });
    });

    it('typing a map name commits only on Apply', () => {
      const session = goblin();
      inspector(session);
      fireEvent.change(within(region()).getByLabelText('Map name'), {
        target: { value: 'Gatekeeper' },
      });
      expect(session.commitArrange).not.toHaveBeenCalled();
      fireEvent.click(within(region()).getByRole('button', { name: 'Apply' }));
      expect(session.commitArrange).toHaveBeenCalledTimes(1);
      expect(session.commitArrange).toHaveBeenCalledWith({
        kind: 'actor-start',
        target: { kind: 'actor', id: 'guard' },
        mapName: 'Gatekeeper',
      });
    });
  });

  describe('S2 read it back', () => {
    it('the creature view opens with the engine’s read-back above Placement', () => {
      const session = createFakeStudioSession();
      const castle = createCastleReadBackDocument();
      const onOpenFact = vi.fn();
      inspector(
        selected(
          { ...session, document: castle },
          { kind: 'actor', id: 'gate-1' }
        ),
        {
          onOpenFact,
          readBack: {
            readBack: castleEngineReadBack(),
            readBackIsCurrent: true,
            unavailable: null,
          },
        }
      );
      const sections = within(region())
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent);
      expect(sections.indexOf('Read back')).toBe(0);
      expect(sections.indexOf('Read back')).toBeLessThan(
        sections.indexOf('Placement')
      );
      const readBack = within(region()).getByRole('region', {
        name: 'Read back',
      });
      fireEvent.click(within(readBack).getByRole('button', { name: 'Full' }));
      expect(readBack.textContent).toContain(
        'Guard (gate-1) runs the routine `gate-1-policy` (as `policy`)'
      );
      // The choice is remembered per viewer; later tests start Folded.
      localStorage.removeItem(READ_BACK_VIEW_STORAGE_KEY);
      fireEvent.click(
        within(readBack).getAllByRole('button', {
          name: 'Open topic admitted',
        })[0]!
      );
      expect(onOpenFact).toHaveBeenCalledWith('admitted', 'topic');
    });
  });
});

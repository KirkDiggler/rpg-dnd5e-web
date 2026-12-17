import { cubeToWorld, HEX_SIZE } from '@/components/hex-grid/hexMath';
import type { MainHandPresentation } from '@/components/hex-grid/mainHandPresentation';
import { resolveNpcMainHandPresentation } from '@/components/hex-grid/npcMainHandPresentation';
import { DUNGEON_SURFACE_Y } from '@/rendering/dungeonSurface';
import ReactThreeTestRenderer from '@react-three/test-renderer';
import { isValidElement, type ReactNode } from 'react';
import * as THREE from 'three';
import { beforeAll, expect, it, vi } from 'vitest';

vi.mock('@react-three/drei', () => ({
  Html: ({
    style,
    children,
  }: {
    style?: { pointerEvents?: string };
    children?: ReactNode;
  }) => (
    <group
      name="actor-html-label"
      userData={{
        pointerEvents: style?.pointerEvents,
        label: isValidElement<{ 'aria-label'?: string }>(children)
          ? children.props['aria-label']
          : undefined,
      }}
    />
  ),
  useGLTF: () => ({ scene: new THREE.Group() }),
}));
vi.mock('@/components/hex-grid/ClassCharacterModel', () => ({
  ClassCharacterModel: ({
    url,
    sustainOnDraw,
    mainHandPresentation,
  }: {
    url: string;
    sustainOnDraw?: boolean;
    mainHandPresentation?: MainHandPresentation;
  }) => (
    <group
      name="shared-room-monster-model"
      userData={{ url, mainHandPresentation, sustainOnDraw }}
    />
  ),
}));

import {
  HIGHLIGHTED_COLOR,
  RoomActorMarkers,
  RoomActorPreview,
} from './RoomActorMarkers';

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

it('draws the first placement weapons entry as its main hand (#1847)', async () => {
  const bindings = {
    'skeleton-1': {
      weapons: ['dnd5e:weapons:shortsword', 'dnd5e:weapons:shortbow'],
    },
  };
  const renderer = await ReactThreeTestRenderer.create(
    <RoomActorMarkers
      monsters={[
        {
          id: 'skeleton-1',
          ref: 'dnd5e:monsters:skeleton',
          startingCell: { location: { q: 0, r: 0 } },
        },
      ]}
      monsterBindings={bindings}
      partyStart={null}
      selectedActorId={null}
      onSelectActor={vi.fn()}
    />
  );
  try {
    const model = renderer.scene.findByProps({
      name: 'shared-room-monster-model',
    });
    expect(model.instance.userData.mainHandPresentation).toMatchObject({
      ref: 'dnd5e:item:shortsword',
    });
  } finally {
    await renderer.unmount();
  }
});

it('uses the saved authoring name instead of the base monster type', async () => {
  const renderer = await ReactThreeTestRenderer.create(
    <RoomActorMarkers
      monsters={[
        {
          id: 'guard-1',
          ref: 'dnd5e:monsters:human',
          startingCell: { location: { q: 0, r: 0 } },
        },
      ]}
      actorNames={{ 'guard-1': 'Standard Guard' }}
      partyStart={null}
      selectedActorId={null}
      onSelectActor={vi.fn()}
    />
  );
  expect(
    renderer.scene
      .findAllByProps({ name: 'actor-html-label' })
      .some(
        (label) =>
          label.instance.userData.label === 'Monster Standard Guard guard-1'
      )
  ).toBe(true);
  await renderer.unmount();
});

it('makes every display-only label wrapper transparent to canvas clicks', async () => {
  const renderer = await ReactThreeTestRenderer.create(
    <>
      <RoomActorMarkers
        monsters={[
          {
            id: 'unknown',
            ref: 'dnd5e:monsters:missing',
            startingCell: { location: { q: 0, r: 0 } },
          },
        ]}
        partyStart={{ q: 1, r: 0 }}
        selectedActorId={null}
        onSelectActor={vi.fn()}
      />
      <RoomActorPreview
        hoverCell={{ q: 2, r: 0 }}
        label="Preview"
        color="#ffffff"
      />
    </>
  );
  const labels = renderer.scene.findAllByProps({ name: 'actor-html-label' });
  expect(labels).toHaveLength(4); // unavailable chip, monster label, start, preview
  for (const label of labels)
    expect(label.instance.userData.pointerEvents).toBe('none');
  await renderer.unmount();
});

it('reads authored order from existing bindings and uses the shared exact-body fit, without a default or later-weapon fallback', async () => {
  const monsters = [
    {
      id: 'skeleton-1',
      ref: 'dnd5e:monsters:skeleton',
      startingCell: { location: { q: 0, r: 0 } },
    },
  ];
  const draw = (weapons?: string[]) => (
    <RoomActorMarkers
      monsters={monsters}
      monsterBindings={weapons ? { 'skeleton-1': { weapons } } : undefined}
      partyStart={null}
      selectedActorId={null}
      onSelectActor={vi.fn()}
    />
  );
  const renderer = await ReactThreeTestRenderer.create(
    draw(['dnd5e:weapons:shortbow', 'dnd5e:weapons:shortsword'])
  );
  const presentation = () =>
    renderer.scene.findByProps({ name: 'shared-room-monster-model' }).instance
      .userData.mainHandPresentation;
  expect(presentation()).toEqual(
    resolveNpcMainHandPresentation({
      bodyUrl: '/models/synty/npcs/skeleton-soldier-01.glb',
      mainHandRef: 'dnd5e:weapons:shortbow',
    }).presentation
  );
  await renderer.update(
    draw(['dnd5e:weapons:shortsword', 'dnd5e:weapons:shortbow'])
  );
  expect(presentation().ref).toBe('dnd5e:item:shortsword');
  await renderer.update(
    draw(['dnd5e:weapons:longsword', 'dnd5e:weapons:shortbow'])
  );
  expect(presentation()).toBeUndefined();
  await renderer.update(draw());
  expect(presentation()).toBeUndefined();
  await renderer.unmount();
});

it('previews explicit appearances without changing the rules ref or substituting for an unknown choice', async () => {
  const draw = (appearanceRef: string) => (
    <RoomActorMarkers
      monsters={[
        {
          id: 'merchant',
          ref: 'dnd5e:monsters:skeleton',
          appearanceRef,
          startingCell: { location: { q: 0, r: 0 } },
        },
      ]}
      partyStart={null}
      selectedActorId="merchant"
      onSelectActor={vi.fn()}
    />
  );
  const renderer = await ReactThreeTestRenderer.create(
    draw('dnd5e:npcs:kingdom:merchant-01')
  );
  expect(
    renderer.scene.findByProps({ name: 'shared-room-monster-model' }).instance
      .userData.url
  ).toBe('/models/synty/npcs/castle-merchant-01.glb');
  await renderer.update(draw('dnd5e:npcs:kingdom:missing'));
  expect(
    renderer.scene.findAllByProps({ name: 'shared-room-monster-model' })
  ).toHaveLength(0);
  expect(
    renderer.scene.findAllByProps({ name: 'room-actor-pick-merchant' })
  ).toHaveLength(1);
  await renderer.unmount();
});

it('uses the shared skeleton-safe model renderer inside each snapped actor transform', async () => {
  const monsters = [
    {
      id: 'a',
      ref: 'dnd5e:monsters:skeleton',
      startingCell: { location: { q: -1, r: 2 } },
    },
    {
      id: 'b',
      ref: 'dnd5e:monsters:skeleton',
      startingCell: { location: { q: 2, r: -1 } },
    },
  ];
  const renderer = await ReactThreeTestRenderer.create(
    <RoomActorMarkers
      monsters={monsters}
      partyStart={null}
      selectedActorId={null}
      onSelectActor={vi.fn()}
    />
  );
  try {
    for (const monster of monsters) {
      const marker = renderer.scene.findByProps({
        name: `room-monster-${monster.id}`,
      });
      const model = marker.findByProps({ name: 'shared-room-monster-model' });
      expect(model.instance.userData.sustainOnDraw).toBe(true);
      expect(model.instance.userData.url).toBe(
        '/models/synty/npcs/skeleton-soldier-01.glb'
      );
      const center = cubeToWorld(
        {
          x: monster.startingCell.location.q,
          y: -monster.startingCell.location.q - monster.startingCell.location.r,
          z: monster.startingCell.location.r,
        },
        HEX_SIZE
      );
      expect(marker.instance.position.toArray()).toEqual([
        center.x,
        DUNGEON_SURFACE_Y,
        center.z,
      ]);
    }
  } finally {
    await renderer.unmount();
  }
});

it('typed actor start and party start have distinct picks/highlights; typed null never falls back to legacy start', async () => {
  const select = vi.fn();
  const legacy = vi.fn();
  const monster = {
    id: 'start',
    ref: 'dnd5e:monsters:skeleton',
    startingCell: { location: { q: 0, r: 0 } },
  };
  const draw = (
    target: { kind: 'actor'; id: string } | { kind: 'start' } | null
  ) => (
    <RoomActorMarkers
      monsters={[monster]}
      partyStart={{ q: 1, r: 0 }}
      selectedActorId="start"
      onSelectActor={legacy}
      selectedActorTarget={target}
      onSelectActorTarget={select}
    />
  );
  const renderer = await ReactThreeTestRenderer.create(
    draw({ kind: 'actor', id: 'start' })
  );
  const actorRing = () =>
    renderer.scene
      .findByProps({ name: 'room-monster-start' })
      .findByProps({ name: 'room-actor-ring-start' });
  const startRing = () =>
    renderer.scene
      .findByProps({ name: 'room-party-start' })
      .findByProps({ name: 'room-actor-ring-start' });
  const color = (ring: ReturnType<typeof actorRing>) =>
    (
      (ring.instance as THREE.Mesh).material as THREE.MeshBasicMaterial
    ).color.getHexString();
  expect(color(actorRing())).toBe('fbbf24');
  expect(color(startRing())).not.toBe('fbbf24');
  await renderer.fireEvent(actorRing(), 'pointerDown', {
    button: 0,
    stopPropagation: vi.fn(),
  });
  expect(select).toHaveBeenLastCalledWith({ kind: 'actor', id: 'start' });
  await renderer.fireEvent(startRing(), 'pointerDown', {
    button: 0,
    stopPropagation: vi.fn(),
  });
  expect(select).toHaveBeenLastCalledWith({ kind: 'start' });
  expect(legacy).not.toHaveBeenCalled();
  await renderer.update(draw({ kind: 'start' }));
  expect(color(actorRing())).not.toBe('fbbf24');
  expect(color(startRing())).toBe('fbbf24');
  await renderer.update(draw(null));
  expect(color(actorRing())).not.toBe('fbbf24');
  expect(color(startRing())).not.toBe('fbbf24');
  await renderer.unmount();
});

it("draws a selected cast member's placements, and only those, in the highlight colour", async () => {
  const monster = (id: string, q: number) => ({
    id,
    ref: 'dnd5e:monsters:human',
    startingCell: { location: { q, r: 0 } },
  });
  const renderer = await ReactThreeTestRenderer.create(
    <RoomActorMarkers
      monsters={[
        monster('gate-1', 0),
        monster('gate-2', 1),
        monster('cook', 2),
      ]}
      partyStart={null}
      selectedActorId={null}
      onSelectActor={vi.fn()}
      highlightedActorIds={new Set(['gate-1', 'gate-2'])}
    />
  );
  const ring = (id: string): string =>
    (
      (
        renderer.scene.findByProps({ name: `room-actor-ring-${id}` })
          .instance as THREE.Mesh
      ).material as THREE.MeshBasicMaterial
    ).color.getHexString();
  const highlight = new THREE.Color(HIGHLIGHTED_COLOR).getHexString();
  expect(ring('gate-1')).toBe(highlight);
  expect(ring('gate-2')).toBe(highlight);
  expect(ring('cook')).not.toBe(highlight);
  await renderer.unmount();
});

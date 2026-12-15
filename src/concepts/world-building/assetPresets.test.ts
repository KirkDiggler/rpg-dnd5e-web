import { describe, expect, it } from 'vitest';
import {
  readPreset,
  uniformPreset,
  withPlacementPreset,
  writePreset,
} from './assetPresets';
import { createRoomDraft } from './roomDraft';
import { createEmptyScene } from './sceneState';

const preset = {
  blocksMovement: true,
  blocksLineOfSight: false,
  footprint: { width: 1.25, depth: 2, offsetX: -0.45, offsetZ: 0.75 },
};
function memory() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  };
}

describe('placement presets', () => {
  it('saves only the six supported values for the exact asset, not unknown document fields', () => {
    const store = memory();
    const extended = {
      ...preset,
      orders: 'never copy',
      footprint: { ...preset.footprint, unknown: true },
    };
    expect(uniformPreset([extended, preset])).toEqual(preset);
    expect(writePreset(store, 'pack:table', extended)).toBe(true);
    expect(readPreset(store, 'pack:table').value).toEqual(preset);
    expect(readPreset(store, 'other:table').value).toBeNull();
    expect(writePreset(store, 'pack:table', null)).toBe(true);
    expect(readPreset(store, 'pack:table')).toEqual({
      value: null,
      status: 'empty',
    });
  });
  it('refuses missing or mixed declarations, including local offsets and either flag', () => {
    expect(uniformPreset([])).toBeNull();
    expect(uniformPreset([preset, undefined])).toBeNull();
    for (const different of [
      { ...preset, blocksMovement: false },
      { ...preset, blocksLineOfSight: true },
      { ...preset, footprint: { ...preset.footprint, width: 3 } },
      { ...preset, footprint: { ...preset.footprint, depth: 3 } },
      { ...preset, footprint: { ...preset.footprint, offsetX: 0 } },
      { ...preset, footprint: { ...preset.footprint, offsetZ: 0 } },
    ])
      expect(uniformPreset([preset, different])).toBeNull();
  });
  it('does not trust corrupt storage, invalid dimensions, or failed writes', () => {
    for (const raw of [
      '{',
      JSON.stringify({ ...preset, blocksMovement: 'yes' }),
      JSON.stringify({
        ...preset,
        footprint: { ...preset.footprint, width: 0 },
      }),
    ])
      expect(readPreset({ ...memory(), getItem: () => raw }, 'table')).toEqual({
        value: null,
        status: 'invalid',
      });
    const silent = { getItem: () => null, setItem: () => undefined };
    expect(writePreset(silent, 'table', preset)).toBe(false);
    const blocked = () => {
      throw new Error('quota');
    };
    const store = { getItem: blocked, setItem: blocked };
    expect(readPreset(store, 'table')).toEqual({
      value: null,
      status: 'unavailable',
    });
    expect(writePreset(store, 'table', preset)).toBe(false);
    expect(writePreset(store, 'table', null)).toBe(false);
  });
  it('gives each new prop independent settings without touching overrides', () => {
    const room = createRoomDraft(createEmptyScene('test'), 'room').room;
    const override = { ...preset, blocksMovement: false };
    room.propDeclarations.old = override;
    const next = withPlacementPreset(room, ['old', 'a', 'b'], preset);
    expect(next.propDeclarations.old).toEqual(override);
    next.propDeclarations.a.footprint.width = 3;
    expect(next.propDeclarations.b).toEqual(preset);
    expect(room.propDeclarations).toEqual({ old: override });
  });
});

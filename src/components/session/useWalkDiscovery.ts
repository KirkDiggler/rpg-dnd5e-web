import type { GetAtlasResponse } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import type { Act } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { useRef, useState } from 'react';
import type { CubeCoord } from '../hex-grid/hexMath';
import { applyCellsRevealed, type CellsPatch } from './applyReveal';
import { WalkDiscovery } from './walkDiscovery';

/** Mounted inside the keyed seat. The scene starts from the atlas the player
 * was looking at when Move was sent. The live knowledge cache keeps accepting
 * every patch and refresh, even a complete atlas ahead of the animation. */
export function useWalkDiscovery(
  member: string,
  atlas: GetAtlasResponse | null
) {
  const latest = useRef(atlas);
  latest.current = atlas;
  const [shown, setShown] = useState<GetAtlasResponse | null>(null);
  const [playback] = useState(() => {
    let director: WalkDiscovery | undefined;
    let projected: GetAtlasResponse | null = null;
    function begin() {
      director = new WalkDiscovery(member);
      projected = latest.current;
      setShown(projected);
    }
    function reset() {
      director = undefined;
      projected = null;
      setShown(null);
    }
    function release(read: (walk: WalkDiscovery) => CellsPatch[]) {
      if (!director || !projected) return;
      try {
        const patches = read(director);
        if (!patches.length) return;
        projected = patches.reduce(applyCellsRevealed, projected);
        setShown(projected);
      } catch {
        // A structural replacement can require a baseline newer than the
        // displayed one. Only useSessionKnowledge owns recovery and errors.
        reset();
      }
    }
    return {
      begin,
      bind(seq: number | undefined) {
        if (seq === undefined) return reset();
        // A streamed continuation may start after the earlier route finished.
        if (!director) begin();
        director?.bind(seq);
      },
      accept(act: Act) {
        release((walk) => walk.accept(act));
      },
      land(seq: number, cell: CubeCoord) {
        release((walk) => walk.land(seq, cell));
      },
      finish(seq: number) {
        if (director?.isCurrent(seq)) reset();
      },
      reset,
    };
  });
  return { sceneAtlas: shown ?? atlas, playback };
}

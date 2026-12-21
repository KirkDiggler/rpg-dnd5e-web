import type {
  GetAtlasResponse,
  GetViewResponse,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import type { Act } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CubeCoord } from '../hex-grid/hexMath';
import { coordToKey } from '../hex-grid/hexMath';
import {
  applyCellsRevealed,
  MissingStructuralWallError,
  type CellsPatch,
} from './applyReveal';
import type { SightedMember } from './sightingEntities';
import { WalkDiscovery } from './walkDiscovery';

type Visible = GetViewResponse['visibleCells'];
interface Departure {
  known: Set<string>;
  visible: Visible;
  members: Map<string, SightedMember>;
}
const key = ({ x, y }: { x: number; y: number }) => `${x},${y}`;

/** A remembered figure is the old observation, not the destination's live
 * figure painted grey. Leave already-live actors free to animate. */
export function membersDuringWalk(
  current: readonly SightedMember[],
  departure?: Departure
) {
  if (!departure) return current;
  return current.flatMap((body) => {
    const prior = departure.members.get(body.subject);
    if (!prior) return [];
    return prior.remembered ? prior : body;
  });
}

/** Mounted inside the keyed seat. The scene starts from the atlas the player
 * was looking at when Move was sent. The live knowledge cache keeps accepting
 * every patch and refresh, even a complete atlas ahead of the animation. */
export function useWalkDiscovery(
  member: string,
  atlas: GetAtlasResponse | null,
  visible: Visible,
  members: readonly SightedMember[]
) {
  const latest = useRef({ atlas, visible, members });
  latest.current = { atlas, visible, members };
  const [departure, setDeparture] = useState<Departure>();
  const [shown, setShown] = useState<GetAtlasResponse | null>(null);
  const [playback] = useState(() => {
    let director: WalkDiscovery | undefined;
    let projected: GetAtlasResponse | null = null;
    let destination: string | undefined;
    let continuing = false;
    let idle: ReturnType<typeof setTimeout> | undefined;
    function cancelIdle() {
      clearTimeout(idle);
      idle = undefined;
    }
    function begin(target?: CubeCoord) {
      cancelIdle();
      destination = target && coordToKey(target);
      continuing = false;
      director = new WalkDiscovery(member);
      const start = latest.current;
      projected = start.atlas;
      setDeparture({
        known: new Set(start.atlas?.cells.map(key)),
        visible: start.visible,
        members: new Map(start.members.map((body) => [body.subject, body])),
      });
      setShown(projected);
    }
    function reset() {
      cancelIdle();
      continuing = false;
      director = undefined;
      projected = null;
      setDeparture(undefined);
      setShown(null);
    }
    function painted() {
      if (!continuing) return reset();
      // WalkAct has no final-segment flag. A stopped or lost continuation
      // may never reach the requested cell. Bypass only in a gap with no
      // route playing; a new binding cancels this safety exit.
      if (idle === undefined) idle = setTimeout(reset, 10000);
    }
    function release(read: (walk: WalkDiscovery) => CellsPatch[]) {
      if (!director || !projected) return;
      for (const patch of read(director)) {
        try {
          projected = applyCellsRevealed(projected, patch);
        } catch (error) {
          if (!(error instanceof MissingStructuralWallError)) continue;
          // Only the departure scene can lack a wall already in the live
          // cache. Defer the linked wall/door layout and its presentations,
          // not the floor learned at this landing. Never patch the cache.
          projected = applyCellsRevealed(projected, {
            ...patch,
            structuralWalls: [],
            structuralDoors: [],
            structuralWallOpeningsReplacements: [],
            propPresentations: [],
          });
        }
        setShown(projected);
      }
    }
    return {
      begin,
      cancelIdle,
      bind(seq: number | undefined, continues?: boolean) {
        cancelIdle();
        if (continues !== undefined) continuing = continues;
        if (seq === undefined) return painted();
        // A streamed continuation may start after the earlier route finished.
        if (!director) begin();
        director?.bind(seq);
      },
      accept(act: Act) {
        release((walk) => walk.accept(act));
      },
      land(seq: number, cell: CubeCoord) {
        if (director?.isCurrent(seq) && coordToKey(cell) === destination)
          continuing = false;
        release((walk) => walk.land(seq, cell));
      },
      finish(seq: number) {
        if (director?.isCurrent(seq)) painted();
      },
      reset,
    };
  });
  useEffect(() => playback.cancelIdle, [playback]);
  // A view is a snapshot, not a per-step visibility delta. Keep the old
  // light on known floor until arrival. Only newly learned tiles can take
  // their live lighting earlier, as the timeline adds them to sceneAtlas.
  const sceneVisible = useMemo(() => {
    if (!departure || !departure.visible.length) return visible;
    return [
      ...departure.visible,
      ...visible.filter((cell) => !departure.known.has(key(cell))),
    ];
  }, [departure, visible]);
  return { sceneAtlas: shown ?? atlas, sceneVisible, departure, playback };
}

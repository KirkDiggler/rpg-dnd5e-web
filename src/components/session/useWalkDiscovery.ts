import type {
  GetAtlasResponse,
  GetViewResponse,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import type { Act } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { useMemo, useRef, useState } from 'react';
import type { CubeCoord } from '../hex-grid/hexMath';
import { applyCellsRevealed, type CellsPatch } from './applyReveal';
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
    function begin() {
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
      director = undefined;
      projected = null;
      setDeparture(undefined);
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

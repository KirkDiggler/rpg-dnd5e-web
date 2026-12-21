import { Timeline, type Marker } from '@/playback/timeline';
import type { Act } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { coordToKey, type CubeCoord } from '../hex-grid/hexMath';
import { cellsPatchOf } from './actGeometry';
import type { CellsPatch } from './applyReveal';
import { ownWalk } from './arrivingWalk';
import { isOwnKnowledge } from './sharedVia';

/** One local journey. The move controller already plays the body; this timeline
 * follows it, not a second copy of the animation. A personal perception splits
 * its walk at the last delivered cell. Never match by the discovered cell, by
 * segment number (a segment can have many steps), or by requested destination.
 * The client's click paths don't revisit cells. A continuation can repeat the
 * preceding endpoint; that is still the same landing. */
export class WalkDiscovery {
  private readonly timeline = new Timeline<'walk' | CellsPatch>();
  private readonly walk = this.timeline.add('walk');
  private readonly progress = this.timeline.takeReady()[0]!;
  private readonly boundaries = new Map<string, Marker>();
  private readonly member: string;
  private sequence?: number;

  constructor(member: string) {
    this.member = member;
  }
  bind(seq: number) {
    this.sequence = seq;
  }
  isCurrent(seq: number) {
    return this.sequence === seq;
  }
  accept(act: Act): CellsPatch[] {
    if (!act.act || act.refused || !isOwnKnowledge(act, this.member)) return [];
    const last = ownWalk(act, this.member)?.cells.at(-1);
    if (last) this.boundaries.set(act.act, this.walk.marker(coordToKey(last)));
    const boundary = this.boundaries.get(act.act);
    if (!boundary || act.body.case !== 'perception' || !act.body.value.cells)
      return [];
    this.timeline.add(cellsPatchOf(act.body.value.cells), [boundary]);
    return this.release();
  }
  land(seq: number, cell: CubeCoord): CellsPatch[] {
    if (!this.isCurrent(seq)) return [];
    this.progress.mark(coordToKey(cell));
    return this.release();
  }
  private release(): CellsPatch[] {
    const patches: CellsPatch[] = [];
    for (const cue of this.timeline.takeReady()) {
      if (cue.payload !== 'walk') patches.push(cue.payload);
      cue.complete();
    }
    return patches;
  }
}

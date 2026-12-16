/**
 * holdingAffordances — which bodies and placed things the viewer may loot,
 * and which props they may pick up, from what this member perceives
 * (rpg-project#368 §4.2/§4.3).
 *
 * # The client computes ONE thing, and it is not a rule
 *
 * Adjacency, and nothing else. Whether a body is worth looting, whether a
 * prop can be picked up at all, whether the fight's turn clock forbids it
 * right now — every one of those is the rule half's, refused by name at
 * the seam. This module answers only "is that thing next to me", because
 * an affordance has to be drawn somewhere and a button on a thing three
 * rooms away is not an offer.
 *
 * # Loot is offered on EVERY downed body
 *
 * Design P3, and the single most load-bearing line in this file: a body
 * with nothing to give transfers nothing, and the affordance must not say
 * which one carries intel. There is deliberately no filter here for
 * "carries something", no ordering that puts the captain first, and
 * nothing on the wire that would let one be written — `Sighting` says a
 * subject is down and says no more. The same law as search: the answer
 * never leaks the question. Placed things use the same Loot call, but offer
 * it only when the current sighting says lootable and a traced cell is in reach.
 *
 * # Hold is offered where the wire says holdable, and never guessed
 *
 * `AtlasProp.holdable` is the author's own flag, carried verbatim, and its
 * doc comment is explicit that a client offers Hold ONLY where it is true
 * and never infers the verb from the presence of an id: ids exist for
 * anything a scenario binds to, so guessing would put a Hold button on the
 * altar as readily as on the reliquary. Two independent facts, asked
 * separately.
 *
 * The SAME law runs on the other kind of thing. `AtlasPlacedProp.holdable`
 * is the author's flag on a placed FOOTPRINT (a rectangle, not a cell prop),
 * and every placement carries an id — so the "never guess from the id" rule
 * matters MORE there: inferring the verb from a name would put a take button
 * on every wall a door stands in. A placed footprint offers Hold when any of
 * the engine-traced `cells` it stands on is adjacent (never re-derived from
 * `placement` — `AtlasPlacedProp.cells` is the engine's own trace).
 *
 * It is safe to ask because holding is structure on the truth grain — a
 * holdable thing LOOKS holdable, and every member who can see the cell
 * sees the same thing. Nothing is concealed by it, and a prop inside space
 * this member cannot see is absent from the atlas entirely.
 *
 * Offering is still not permission: Hold refuses out of range, already
 * held, or out of turn. This decides what a button is drawn on, never what
 * the server allows.
 *
 * # Leave is offered everywhere
 *
 * `GetAtlasResponse.exits` says where the ways out ARE, and its own doc
 * comment says what that is for: "FOR DRAWING THE WAY OUT, NOT FOR GATING
 * IT." R9 requires a departure from the vault to be possible — that is the
 * departure that drops the artifact where the carrier stood — so a client
 * that only offered Leave on these cells would make R9 unreachable.
 * `exitAt` therefore answers only "which way out am I standing on", for
 * the button to say so.
 */

import { hexDistance, type CubeCoord } from '@/components/hex-grid/hexMath';
import { refLabel } from '@/utils/refs';
import type { GetAtlasResponse } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import type {
  AtlasExit,
  AtlasPlacedProp,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import { Standing } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import { positionToCube } from './positionBridge';
import type { SightedMember } from './sightingEntities';

/** Adjacent means ONE CELL, and the member's own cell counts — the seam's
 * `range: 0` is "adjacent" and a body can fall where you stand. Named once
 * so both offers mean the same thing by the same number. */
export const ADJACENT = 1;

/** One body or placed thing the viewer is offered Loot on. */
export interface LootTarget {
  /** The member or placement id — what `LootRequest.target` carries. */
  subject: string;
  /** The sighting's name, or the placement id read as words. */
  name: string;
}

/** One prop the viewer may pick up. */
export interface HoldTarget {
  /** The placement id — what the pick-up request targets, and the only
   * name a prop has on this wire. */
  id: string;
  /** The prop's ref, for the button's label. */
  ref: string;
}

/**
 * Every downed member the viewer perceives within one cell — in the order
 * the sightings arrived, which is not an order this module chooses.
 *
 * `remembered` sightings are INCLUDED: a body the viewer saw fall and can
 * no longer see is still a body they can reach, and excluding it would
 * make the offer a statement about line of sight, which is a rule. If the
 * memory is stale the seam refuses; nothing is decided here.
 * Named and lootable placements follow bodies, in atlas order. The knowledge
 * fold clears the flag for memories; only the supplied cells determine reach.
 */
export function lootTargets(
  sighted: readonly SightedMember[],
  at: CubeCoord | null,
  atlas?: { placed: readonly (AtlasPlacedProp & { name?: string })[] } | null
): LootTarget[] {
  if (!at) return [];
  const targets = sighted
    .filter(
      (s) =>
        s.standing === Standing.DOWNED &&
        hexDistance(s.position, at) <= ADJACENT
    )
    .map((s) => ({ subject: s.subject, name: s.name }));
  for (const placed of atlas?.placed ?? []) {
    if (!placed.lootable || !placed.id) continue;
    if (
      !(placed.cells ?? []).some(
        (cell) => hexDistance(positionToCube(cell), at) <= ADJACENT
      )
    )
      continue;
    targets.push({
      subject: placed.id,
      name: placed.name || propLabel({ id: placed.id, ref: '' }),
    });
  }
  return targets;
}

/**
 * Every named prop within one cell of the viewer. A prop the author left
 * unnamed is absent: there is no id to send, so there is no offer to make.
 */
export function holdTargets(
  atlas: GetAtlasResponse | null,
  at: CubeCoord | null
): HoldTarget[] {
  if (!atlas || !at) return [];
  const targets: HoldTarget[] = [];
  // `?? []`, for `atlasToScene3D`'s own documented reason: a server or a
  // client-side schema older than the field hands back a message with it
  // entirely ABSENT, not empty, and a bare read is then `undefined`. An
  // atlas that says nothing about props offers nothing, which is the same
  // answer an atlas with no props gives.
  for (const prop of atlas.props ?? []) {
    // BOTH FACTS, ASKED SEPARATELY. `holdable` is the author's answer to
    // "can this be picked up"; the id is the only name the verb can send.
    // A holdable prop always has one (the compiler refuses one without),
    // so an id-less holdable prop is a producer defect — skipped rather
    // than sent as an empty target.
    if (!prop.holdable) continue;
    if (!prop.id || !prop.at) continue;
    if (hexDistance(positionToCube(prop.at), at) > ADJACENT) continue;
    targets.push({ id: prop.id, ref: prop.ref });
  }
  // PLACED FOOTPRINTS (rpg-dnd5e-web#1182) — the same offer, from the other
  // list. A placed prop is a rectangle the World Builder drew, offered when
  // its author said holdable. Adjacency is "ANY cell the engine says it
  // stands on", read off `cells` and never re-derived from `placement`
  // (`AtlasPlacedProp.cells`'s own doc). No `ref` rides the wire here —
  // `AtlasPlacedProp` names only its id (rpg-api-protos#356 adds the ref),
  // so the button labels from the id via `propLabel`'s fallback.
  for (const placed of atlas.placed ?? []) {
    if (!placed.holdable) continue;
    // `id` is required on `AtlasPlacedProp` (the author's name, verbatim), so
    // an id-less entry is a producer defect — skipped rather than sent as an
    // empty `HoldRequest.target`, the same guard the cell-prop loop above
    // keeps.
    if (!placed.id) continue;
    const withinReach = (placed.cells ?? []).some(
      (cell) => hexDistance(positionToCube(cell), at) <= ADJACENT
    );
    if (!withinReach) continue;
    targets.push({ id: placed.id, ref: '' });
  }
  return targets;
}

/**
 * The authored way out the member is standing on, if any — for the Leave
 * button to name it. NEVER a gate: Leave is offered wherever they stand
 * (see this module's header, and `AtlasExit`'s own doc comment).
 */
export function exitAt(
  atlas: GetAtlasResponse | null,
  at: CubeCoord | null
): AtlasExit | undefined {
  if (!atlas || !at) return undefined;
  // `?? []` for `holdTargets`'s reason, and this one is not hypothetical:
  // every dungeon authored before slice 2 declares no way out, and an
  // atlas from a server older than the field carries none at all. Both
  // mean the same thing — the member is standing on no authored exit —
  // and neither is an error.
  return (atlas.exits ?? []).find(
    (exit) => exit.at && hexDistance(positionToCube(exit.at), at) === 0
  );
}

/** A prop ref as a button label — its id, read as words (see `refLabel`).
 * The author's own vocabulary, never a lookup table this client would
 * have to keep in step with the content. */
export function propLabel(target: HoldTarget): string {
  const words = refLabel(target.ref);
  return words || target.id.replace(/[-_]+/g, ' ');
}

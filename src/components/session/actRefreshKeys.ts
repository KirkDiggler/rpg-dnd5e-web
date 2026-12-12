/**
 * actRefreshKeys — which cached reads a delivered act invalidates
 * (rpg-project#630), the act stream's counterpart of `sessionRefreshKeys.ts`.
 *
 * Each act answers with the keys the v1 beats it folds answered with, so
 * moving the funnel onto acts changes no read. The reasons for every row live
 * beside its v1 twin in `sessionRefreshKeys.ts`; this table cites them rather
 * than restating them. `actRefreshKeys.test.ts` pairs each act with the v1
 * event it replaces and asserts equal key sets.
 *
 * A REFUSED ACT names no keys: its body could not be read, so there is
 * nothing to decide from. The funnel's always-on `turn` and `afford` still
 * refresh around it.
 */
import {
  AttackOutcome,
  CastOutcome,
  ClockMark,
  Sense,
  StateKind,
  TableStepKind,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { cameThroughFriend, isOwnKnowledge } from './sharedVia';
import type { SessionRefreshKey } from './useCoalescedSessionRefreshes';

const COMBAT: SessionRefreshKey[] = ['characterData', 'afford', 'view'];
const FULL: SessionRefreshKey[] = ['characterData', 'afford', 'turn', 'view'];

/** The arrival kind a prop placement carries (Arrival.kind). */
const ARRIVED_PROP = 'prop';

export function refreshKeysForAct(
  act: Act,
  member: string
): SessionRefreshKey[] {
  if (act.refused) return [];
  // WHAT CAME THROUGH A FRIEND CHANGED NOTHING OF THE VIEWER'S
  // (rpg-project#935: known never): no sheet, no offer, no map to re-read
  // for it. The funnel's always-on `turn` and `afford` still run around it.
  // A perception another member made is likewise not the viewer's to re-read.
  // A DEED SHOWN THROUGH A FRIEND (rpg-project#959, shared view): the
  // viewer may have watched it too and so come to know the thing ("if you
  // saw it, you know it"), but at shared view their own reveal is merged into
  // the friend's version and never arrives on its own. This act is all that
  // does, so it re-reads the atlas (the thing drawn, its cell clickable); the
  // offer is re-read on every act anyway.
  if (act.body.case === 'interact' && cameThroughFriend(act, member))
    return ['atlas'];
  if (!isOwnKnowledge(act, member)) return [];
  const body = act.body;
  switch (body.case) {
    // moved: the mover re-reads where they are; everyone else re-reads view.
    case 'walk':
      return body.value.mover?.id === member
        ? ['where', 'afford', 'turn']
        : ['view'];
    // struck / missed, and warded with `turn`; a reaction reads the same.
    case 'attack':
      return body.value.outcome === AttackOutcome.WARDED ? FULL : COMBAT;
    // cast / castMissed / saved, and castWarded with `turn`.
    case 'cast':
      return body.value.results.some((r) => r.outcome === CastOutcome.WARDED)
        ? FULL
        : COMBAT;
    // activated alone refreshes nothing; each result is an activationResult
    // (a stabilized one with `turn`), and each forced save a `saved`.
    case 'activate':
      if (body.value.results.length === 0 && body.value.saves.length === 0) {
        return [];
      }
      return body.value.results.some((r) => r.stabilization) ? FULL : COMBAT;
    // RETIRED (rpg-project#934, #989): no `speak` or `arrest` body is sent.
    case 'speak':
    case 'arrest':
      return [];
    // Something shown on the viewer's own screen (rpg-project#989): it
    // changes nothing in the world, so there is nothing to re-read.
    case 'show':
      return [];
    // A step at a game table (rpg-project#1458): the act carries the whole
    // table; only a coin that moved for this viewer needs the sheet re-read.
    case 'tableStep':
      return body.value.kind === TableStepKind.DEALT ||
        (body.value.kind === TableStepKind.PAID &&
          body.value.seatMemberId === member)
        ? ['characterData']
        : [];
    // A spoken thing (rpg-project#934): the speaker re-reads their own sheet
    // and offers; anyone else re-reads what a creature's answer may have
    // changed.
    case 'speech':
      return body.value.speaker?.id === member
        ? ['characterData', 'afford']
        : ['afford', 'view'];
    case 'save': // the same saved result as the cast and activation paths
    case 'deathSave':
      return COMBAT;
    // A loot by the viewer re-reads their sheet: what the body had equipped
    // now sits in their inventory. The key is returned for EVERY loot, as the
    // body does not say what was taken, so a loot looks the same whether or
    // not the body had anything. Anyone else's loot changes nothing here.
    case 'loot':
      return body.value.by?.id === member ? ['characterData'] : [];
    case 'hold':
    case 'drop':
    case 'door':
      return ['view'];
    case 'equip':
      return ['characterData', 'afford'];
    case 'stay':
    case 'sneak':
      return [];
    case 'rest':
      return ['characterData', 'afford', 'turn'];
    // A bump (rpg-project#842) spends nothing and moves nothing: the mover
    // re-reads where the stopped walk left them and what they can do next;
    // nobody else re-reads anything for it. The barrier's answer is its own
    // table answer and refreshes as one.
    case 'barred':
      return body.value.mover?.id === member ? ['where', 'afford'] : [];
    // A member set down elsewhere (rpg-project#925). The figure's place is
    // the snapshot's, never the act's: the mover re-reads where they are and
    // everything their new place changes; anyone else re-reads the view the
    // engine's own sightings already changed.
    case 'relocate':
      return body.value.mover?.id === member
        ? ['where', 'afford', 'turn', 'view', 'roster']
        : ['view', 'roster'];
    // A thing done to a prop (rpg-project#959): the doer re-reads what a
    // spoken line's result re-reads (the call's own refresh carries it too);
    // a witness re-reads what the deed may have changed in sight, as for a
    // line heard.
    case 'interact':
      return body.value.actor?.id === member
        ? ['characterData', 'afford']
        : ['afford', 'view'];
    // answered refreshes for everybody; tempered refreshes nothing.
    case 'tableAnswer':
      return body.value.dealt ? [] : ['afford', 'view'];
    case 'state':
      switch (body.value.change) {
        case StateKind.DOWNED:
          return FULL;
        case StateKind.STANCE:
          return ['afford', 'view'];
        case StateKind.CONCENTRATION_ENDED:
          return ['characterData', 'turn'];
        // A condition lifted is the activationResult it was on v1.
        case StateKind.CONDITION_REMOVED:
          return COMBAT;
        case StateKind.EXPERIENCE:
          return ['characterData'];
        // A creature's machine moving moves no geometry and changes no sheet.
        case StateKind.MACHINE:
          return [];
        default:
          return [];
      }
    case 'perception':
      switch (body.value.sense) {
        case Sense.SIGHT:
        case Sense.CELLS:
          return ['view', 'roster'];
        // discoveryChecked, scoped to the checked member — the observer.
        case Sense.DISCOVERY:
          return body.value.observer?.id === member
            ? ['characterData', 'afford']
            : [];
        // concealmentRevealed.
        case Sense.REVEAL:
          return ['doors', 'atlas'];
        default:
          return [];
      }
    case 'clock':
      switch (body.value.mark) {
        case ClockMark.TURN_ENDED:
        case ClockMark.FIGHT_FORMED:
        case ClockMark.FIGHT_DISSOLVED:
        case ClockMark.ENDED:
          return FULL;
        case ClockMark.JOINED:
          return ['roster'];
        case ClockMark.ARRIVED:
          return body.value.arrival?.kind === ARRIVED_PROP
            ? ['atlas', 'view']
            : ['roster', 'view'];
        case ClockMark.WINDOW_OPENED:
          return ['afford', 'view'];
        case ClockMark.ROLL_WINDOW_OPENED:
          return ['afford'];
        // A raise cutting beats moves nothing on the page.
        case ClockMark.WAKE_CUT:
          return [];
        default:
          return [];
      }
    case undefined:
      return [];
  }
}

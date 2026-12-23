import type { LiveThrow } from '@/playback/liveDice';
import { useLayoutEffect, useMemo, useReducer } from 'react';
import { actStoryId } from './actStory';
import { AttackPlayback } from './attackPlayback';
import {
  createNeutralRelease,
  selectCurrentPresentation,
  type CombatPresentationRecord,
} from './presentation';
import type { UseCombatPresentationResult } from './useCombatPresentation';

function ordinary(record: CombatPresentationRecord) {
  return (
    record.eventSource === 'live' &&
    !record.conflicted &&
    record.authority.kind === 'attack' &&
    record.act?.body.case === 'attack' &&
    record.act.body.value.roll &&
    record.authority.roller &&
    !record.supersededByOutcome
  );
}

/** Read only reconciled records, never the raw feed. Hidden rows have not yet
 * reached the existing walk/turn cursor. Hold their effects from delivery. */
export function useAttackPlayback(
  view: UseCombatPresentationResult,
  hidden: ReadonlySet<string>,
  enabled = true
) {
  const { state } = view;
  const { session, viewerMember } = state;
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const { plays, seat } = useMemo(
    () => ({
      plays: new Map<string, AttackPlayback>(),
      seat: JSON.stringify([session, viewerMember]),
    }),
    [session, viewerMember]
  );
  const records = useMemo(() => {
    if (!enabled) return [];
    // A post-roll choice already has a d20. Leave that flow with its owner.
    const outcomes = new Set<string>();
    const windows = new Set<string>();
    for (const prior of state.presentations) {
      if (prior.supersededByOutcome) outcomes.add(prior.supersededByOutcome);
      if (prior.act?.body.case === 'clock' && prior.presentationId)
        windows.add(prior.presentationId);
    }
    return state.presentations.filter(
      (record) =>
        ordinary(record) &&
        !outcomes.has(record.key) &&
        !windows.has(record.presentationId ?? '')
    );
  }, [enabled, state.presentations]);
  useLayoutEffect(
    () => () => {
      for (const play of plays.values()) play.cancel();
      plays.clear();
    },
    [plays]
  );
  useLayoutEffect(() => {
    const lanes = new Set<string>();
    const keys = new Set(records.map((r) => r.key));
    for (const [key, play] of plays)
      if (!keys.has(key)) {
        play.cancel();
        plays.delete(key);
      }
    for (const r of records) {
      const event = r.act;
      if (event?.body.case !== 'attack') continue;
      const roller = r.authority.roller;
      const row = actStoryId(event, r.actIndex ?? 0);
      let play = plays.get(r.key);
      if (play?.resolved) continue;
      if (lanes.has(roller)) continue;
      lanes.add(roller);
      if (play || hidden.has(row)) continue;
      play = new AttackPlayback(
        `${seat}/${row}`,
        event.body.value,
        state.memberNames[roller] ?? roller,
        refresh
      );
      plays.set(r.key, play);
      play.start();
      refresh();
    }
  });
  const current = selectCurrentPresentation(state);
  const managed = records.find((r) => r.key === current?.key);
  // A normal response can arrive before its trace. Do not start a competing
  // map throw while waiting for the matching Act. A paused choice still owns
  // its original d20; it cannot wait for an outcome that requires an answer.
  const awaitingTrace =
    enabled &&
    current?.authority.kind === 'attack' &&
    current.responseAccepted &&
    !current.eventAccepted &&
    !current.authority.paused &&
    Boolean(current.presentationId) &&
    !current.conflicted;
  const ownsDice = Boolean(managed) || awaitingTrace;
  const done = managed && plays.get(managed.key)?.resolved;
  const { onDiceReleaseRequest, onSemanticReleaseRequest } = view;
  useLayoutEffect(() => {
    if (!done || managed?.settlement !== 'armed' || !managed.localPlayerOwned)
      return;
    if (managed.request)
      onDiceReleaseRequest(createNeutralRelease(managed.request));
    else if (managed.semanticFallback) onSemanticReleaseRequest();
  }, [done, managed, onDiceReleaseRequest, onSemanticReleaseRequest]);
  const openExperienceIds = new Set<string>();
  const active: LiveThrow[] = [];
  const verdicts: string[] = [];
  const targets = new Set(view.unresolvedAttackTargets);
  const held = new Set<string>();
  const causes = new Set<string>();
  for (const r of records) {
    const play = plays.get(r.key);
    if (play?.resolved) continue;
    if (play) openExperienceIds.add(play.experienceId);
    if (play?.active) {
      active.push(play.active);
      if (play.verdict)
        verdicts.push(`${play.active.roller.name} · ${play.verdict}`);
    }
    if (r.authority.target) targets.add(r.authority.target);
    if (r.act) held.add(actStoryId(r.act, r.actIndex ?? 0));
    if (r.act?.act) causes.add(r.act.act);
  }
  for (const { fact } of state.otherStory) {
    if (
      causes.has(fact.act.act) &&
      (fact.act.body.case === 'state' || fact.act.body.case === 'clock')
    )
      held.add(actStoryId(fact.act, fact.index));
  }
  const last = state.otherStory.at(-1)?.fact;
  return {
    active,
    openExperienceIds,
    pendingCauses: causes,
    verdicts,
    story: view.story.filter((row) => !held.has(row.id) && !hidden.has(row.id)),
    result:
      view.result &&
      (held.has(view.result.attackId) || hidden.has(view.result.attackId))
        ? undefined
        : view.result,
    unresolvedAttackTargets: targets,
    liveAnnouncement:
      last && held.has(actStoryId(last.act, last.index))
        ? null
        : view.liveAnnouncement,
    managed: ownsDice,
    diceEvents: ownsDice ? [] : view.diceEvents,
  };
}

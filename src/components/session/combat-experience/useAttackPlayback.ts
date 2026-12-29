import type { LiveThrow } from '@/playback/liveDice';
import { useLayoutEffect, useMemo, useReducer } from 'react';
import { actStoryId } from './actStory';
import { AttackPlayback, SavePlayback } from './attackPlayback';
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
      plays: new Map<string, AttackPlayback | SavePlayback>(),
      seat: JSON.stringify([session, viewerMember]),
    }),
    [session, viewerMember]
  );
  const records = useMemo(() => {
    if (!enabled) return [];
    const outcomes = new Set<string>();
    const windows = new Set<string>();
    const finals = new Map<string, CombatPresentationRecord>();
    for (const prior of state.presentations) {
      if (prior.supersededByOutcome) outcomes.add(prior.supersededByOutcome);
      if (prior.act?.body.case === 'attack' && prior.presentationId)
        finals.set(prior.presentationId, prior);
      if (prior.act?.body.case === 'clock' && prior.presentationId)
        windows.add(prior.presentationId);
    }
    return state.presentations.flatMap<{
      start: CombatPresentationRecord;
      final?: CombatPresentationRecord;
    }>((start) => {
      if (start.authority.kind === 'save' && start.act?.body.case === 'save') {
        return start.eventSource === 'live' &&
          !start.conflicted &&
          start.authority.roller &&
          start.act.body.value.roll
          ? [{ start }]
          : [];
      }
      const token = start.presentationId;
      if (
        start.act?.body.case === 'clock' &&
        token &&
        start.act.body.value.rollWindow?.roll?.terms?.length &&
        start.eventSource === 'live' &&
        !start.conflicted &&
        start.authority.roller
      ) {
        const final = finals.get(token);
        if (
          final &&
          (final.conflicted ||
            final.eventSource !== 'live' ||
            final.authority.roller !== start.authority.roller)
        )
          // A catch-up outcome cannot take over a live opening's release.
          return final.eventSource !== 'live' && start.settlement === 'armed'
            ? [{ start }]
            : [];
        return [{ start, final }];
      }
      return ordinary(start) &&
        !outcomes.has(start.key) &&
        !windows.has(token ?? '')
        ? [{ start }]
        : [];
    });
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
    const keys = new Set(records.map(({ start }) => start.key));
    for (const [key, play] of plays)
      if (!keys.has(key)) {
        play.cancel();
        plays.delete(key);
      }
    for (const { start: r, final } of records) {
      const event = r.act;
      if (!event) continue;
      const body = event.body;
      const roller = r.authority.roller;
      const row = actStoryId(event, r.actIndex ?? 0);
      let play = plays.get(r.key);
      if (play?.resolved) continue;
      if (lanes.has(roller)) continue;
      lanes.add(roller);
      if (hidden.has(row)) continue;
      if (!play) {
        const id = `${seat}/${row}`;
        const name = state.memberNames[roller] ?? roller;
        if (body.case === 'save')
          play = new SavePlayback(id, body.value, name, refresh);
        else {
          const initial =
            body.case === 'attack'
              ? body.value
              : body.case === 'clock'
                ? body.value.rollWindow
                : undefined;
          if (!initial) continue;
          play = new AttackPlayback(id, initial, name, refresh);
        }
        plays.set(r.key, play);
        play.start();
        refresh();
      }
      if (
        play instanceof AttackPlayback &&
        final?.act?.body.case === 'attack' &&
        !hidden.has(actStoryId(final.act, final.actIndex ?? 0))
      )
        play.appendOutcome(final.act.body.value);
    }
  });
  const current = selectCurrentPresentation(state);
  const sequence = records.find(
    ({ start, final }) =>
      start.key === current?.key || (final && final.key === current?.key)
  );
  const managed = sequence && current;
  // Wait for the opening window, NOT the outcome that needs the answer.
  // A legacy window without terms still gets the existing map throw.
  const awaitingTrace =
    enabled &&
    current?.authority.kind === 'attack' &&
    current.responseAccepted &&
    !current.eventAccepted &&
    Boolean(current.presentationId) &&
    !current.conflicted;
  const ownsDice = Boolean(managed) || awaitingTrace;
  const currentPlay = sequence && plays.get(sequence.start.key);
  const done =
    managed?.act?.body.case === 'clock'
      ? currentPlay instanceof AttackPlayback && currentPlay.openingSettled
      : currentPlay?.resolved;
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
  const pendingSaves: CombatPresentationRecord[] = [];
  const settledWindows = new Set<string>();
  const storyExperiences = new Map<string, string>();
  for (const { start: r, final } of records) {
    const play = plays.get(r.key);
    const openingSettled =
      play instanceof AttackPlayback && play.openingSettled;
    if (r.act?.body.case === 'clock' && openingSettled)
      settledWindows.add(actStoryId(r.act, r.actIndex ?? 0));
    if (play?.resolved) {
      // A paused attack starts on a window, but Just Happened presents the
      // final swing. Use the reconciled record, never a roller or parsed ID.
      const outcome = final ?? r;
      if (
        outcome.act?.body.case === 'attack' ||
        outcome.act?.body.case === 'save'
      )
        storyExperiences.set(
          actStoryId(outcome.act, outcome.actIndex ?? 0),
          play.experienceId
        );
      continue;
    }
    if (play) openExperienceIds.add(play.experienceId);
    if (play?.active) {
      active.push(play.active);
      if (play.verdict)
        verdicts.push(`${play.active.roller.name} · ${play.verdict}`);
    }
    // The save authority's target is a compatibility alias for the saver,
    // not a claim that this actor took damage from an attack.
    if (r.authority.kind === 'save' && r.act) {
      held.add(actStoryId(r.act, r.actIndex ?? 0));
      if (r.act.act) pendingSaves.push(r);
      continue;
    }
    if (r.authority.target) targets.add(r.authority.target);
    if (r.act && (r.act.body.case === 'attack' || !openingSettled))
      held.add(actStoryId(r.act, r.actIndex ?? 0));
    if (final?.authority.target) targets.add(final.authority.target);
    if (final?.act) {
      held.add(actStoryId(final.act, final.actIndex ?? 0));
      if (final.act.act) causes.add(final.act.act);
    }
    if (r.act?.act) causes.add(r.act.act);
  }
  for (const { fact } of state.otherStory) {
    // A turn-end save can be followed by a separate condition removal.
    // Don't hide the turn boundary or another saver sharing the same cause.
    if (
      fact.source === 'live' &&
      fact.act.body.case === 'state' &&
      pendingSaves.length
    ) {
      const subject = fact.act.body.value.party?.id;
      if (
        pendingSaves.some(
          (s) =>
            s.act?.act === fact.act.act &&
            s.authority.roller === subject &&
            s.seq < fact.seq
        )
      )
        held.add(actStoryId(fact.act, fact.index));
    }
    if (
      causes.has(fact.act.act) &&
      (fact.act.body.case === 'state' || fact.act.body.case === 'clock')
    )
      held.add(actStoryId(fact.act, fact.index));
  }
  for (const row of settledWindows) held.delete(row);
  const last = state.otherStory.at(-1)?.fact;
  return {
    active,
    openExperienceIds,
    storyExperiences,
    settledWindows,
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

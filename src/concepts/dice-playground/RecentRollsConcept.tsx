import { buildActStory } from '@/components/session/combat-experience/actStory';
import { AttackPlayback } from '@/components/session/combat-experience/attackPlayback';
import { recentEventIdentity } from '@/components/session/combat-experience/recentEventIdentity';
import { LiveDiceDrawer } from '@/components/ui/dice/LiveDiceDrawer';
import { RollHistoryContext } from '@/components/ui/dice/RollHistoryContext';
import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  AttackActSchema,
  AttackOutcome,
  Family,
  PartyKind,
  RollWindowOpenedSchema,
  type AttackAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { DESKTOP_HOTBAR_PROFILES } from '../desktop-hotbar/fixtures';
import { RECENT_IDENTITY_SAMPLES } from '../desktop-hotbar/recentStoryFixtures';
import { OrganizedHudConcept } from '../organized-hud/OrganizedHudConcept';
import styles from './DiceHud.module.css';
import { hit, inspiredHit, miss } from './useAttackFixture';

const member = (id: string) => ({ kind: PartyKind.MEMBER, id });
const names: Record<string, string> = {
  alice: 'Alice',
  captain: 'Guard Captain',
  mira: 'Mira',
  bella: 'Bella',
};
const captain = create(AttackActSchema, {
  by: member('captain'),
  to: member('alice'),
  attack: { name: 'Longsword' },
  outcome: AttackOutcome.HIT,
  roll: {
    dice: [12],
    total: 17,
    terms: [{ count: 1, dieSize: 20, rolled: [12], faces: [12] }],
    modifiers: [{ source: 'Attack bonus', value: 5 }],
  },
  damage: 6,
  damageComponents: [
    {
      roll: {
        dice: [4],
        total: 6,
        terms: [{ count: 1, dieSize: 8, rolled: [4], faces: [4] }],
        modifiers: [{ source: 'Damage bonus', value: 2 }],
      },
    },
  ],
});
const parry = create(AttackActSchema, {
  by: member('mira'),
  outcome: miss.outcome,
  roll: miss.roll,
});
const samples = [
  ['Strike', hit],
  ['Inspiration', inspiredHit],
  ['Captain', captain],
  ['Miss', parry],
] as const;
const speech = RECENT_IDENTITY_SAMPLES.find(
  (entry) => entry.act?.body.case === 'speech'
)!;

// Both sides of the link are issued together. A completed fixture emits its
// released Story row only after the director resolves, never from queued dice.
export function RecentRollsConcept() {
  const [selection, select] = useState<{ experienceId: string }>();
  const [shown, setShown] = useState<
    { entry: typeof speech; experienceId?: string }[]
  >([]);
  const plays = useRef(new Map<string, AttackPlayback>());
  const next = useRef(0);
  const [, refresh] = useReducer((n) => n + 1, 0);
  const start = useCallback((attack: AttackAct) => {
    const who = attack.by!.id;
    if (plays.current.has(who)) return;
    const serial = ++next.current;
    const id = `experience-${serial}`;
    const result = create(AttackActSchema, {
      ...attack,
      to: attack.to ?? captain.by,
      attack: attack.attack ?? captain.attack,
    });
    const act = create(ActSchema, {
      session: 'recent-dice',
      id: `act-${serial}`,
      family: Family.ACT,
      verb: 'attack',
      body: { case: 'attack', value: result },
    });
    const initial =
      attack === inspiredHit
        ? create(RollWindowOpenedSchema, {
            audience: attack.by,
            roll: hit.roll,
          })
        : result;
    const play = new AttackPlayback(id, initial, names[who], () => {
      if (plays.current.get(who) !== play) return;
      if (play.resolved) {
        const [entry] = buildActStory(
          [
            {
              act,
              index: 0,
              seq: BigInt(serial),
              source: 'live',
              visible: true,
            },
          ],
          { viewerMember: 'alice', memberNames: names }
        );
        plays.current.delete(who);
        setShown((prior) => [...prior, { entry, experienceId: id }]);
      }
      refresh();
    });
    plays.current.set(who, play);
    play.start();
    if (attack === inspiredHit) play.appendOutcome(result);
    refresh();
  }, []);
  useEffect(() => {
    const running = plays.current;
    const timer = window.setTimeout(() => {
      start(captain);
      start(inspiredHit);
      start(parry);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      for (const play of running.values()) play.cancel();
      running.clear();
    };
  }, [start]);
  const links = new Map<string, () => void>();
  const actions = new Map<
    string,
    { order: number; icon: React.ReactNode; detail: string }
  >();
  for (const { entry, experienceId } of shown) {
    if (!experienceId || !entry.act || !entry.describeContext) continue;
    links.set(entry.id, () => select({ experienceId }));
    const Icon = recentEventIdentity(entry.act, entry.describeContext).icon;
    const color =
      entry.tone === 'danger'
        ? '#e8a29a'
        : entry.tone === 'success'
          ? '#9bd0b6'
          : '#b1c6d4';
    actions.set(experienceId, {
      order: actions.size,
      icon: <Icon size={16} color={color} aria-hidden />,
      detail: [entry.headline, entry.detail, entry.rollBreakdown]
        .filter(Boolean)
        .join('\n'),
    });
  }
  const running = [...plays.current.values()];
  return (
    <RollHistoryContext.Provider value={{ links, selection, actions }}>
      <div
        className={styles.controls}
        data-preview="true"
        role="group"
        aria-label="Fixture rolls"
      >
        {samples.map(([label, attack]) => (
          <button
            type="button"
            key={label}
            disabled={plays.current.has(attack.by!.id)}
            onClick={() => start(attack)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            const entry = { ...speech, id: `speech-${++next.current}` };
            setShown((prior) => [...prior, { entry }]);
          }}
        >
          Speech
        </button>
      </div>
      <OrganizedHudConcept
        profiles={DESKTOP_HOTBAR_PROFILES}
        title="Recent Rolls"
        conceptId="dice-hud"
        iconExperiment
        previewWait
        recentStory={shown.map((item) => item.entry)}
        turnAccessory={
          <LiveDiceDrawer
            active={running.flatMap((play) =>
              play.active ? [play.active] : []
            )}
            openExperienceIds={
              new Set(running.map((play) => play.experienceId))
            }
          />
        }
      />
    </RollHistoryContext.Provider>
  );
}

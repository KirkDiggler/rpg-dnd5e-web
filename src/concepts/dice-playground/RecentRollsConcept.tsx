import { buildActStory } from '@/components/session/combat-experience/actStory';
import {
  AttackPlayback,
  SavePlayback,
} from '@/components/session/combat-experience/attackPlayback';
import { RollHistoryProvider } from '@/components/session/combat-experience/RollHistoryProvider';
import { LiveDiceDrawer } from '@/components/ui/dice/LiveDiceDrawer';
import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  AttackActSchema,
  AttackOutcome,
  Family,
  PartyKind,
  RollWindowOpenedSchema,
  SaveResultSchema,
  type AttackAct,
  type SaveResult,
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
const saves = [
  create(SaveResultSchema, {
    saver: member('alice'),
    ability: 'Dexterity',
    source: { name: 'Flame' },
    roll: {
      dice: [15, 3],
      total: 20,
      against: 14,
      beaten: true,
      terms: [
        {
          count: 1,
          dieSize: 20,
          rolled: [4, 15],
          keptIndices: [1],
          faces: [15],
        },
        {
          count: 1,
          dieSize: 4,
          rolled: [3],
          faces: [3],
          sourceName: 'Bless',
          sourceId: 'bella',
        },
      ],
      modifiers: [{ source: 'Dexterity', value: 2 }],
    },
  }),
  create(SaveResultSchema, {
    saver: member('captain'),
    ability: 'Dexterity',
    source: { name: 'Flame' },
    roll: {
      dice: [7],
      total: 9,
      against: 14,
      beaten: false,
      terms: [{ count: 1, dieSize: 20, rolled: [7], faces: [7] }],
      modifiers: [{ source: 'Dexterity', value: 2 }],
    },
  }),
];
const speech = RECENT_IDENTITY_SAMPLES.find(
  (entry) => entry.act?.body.case === 'speech'
)!;

// Both sides of the link are issued together. A completed fixture emits its
// released Story row only after the director resolves, never from queued dice.
export function RecentRollsConcept() {
  const [shown, setShown] = useState<
    { entry: typeof speech; experienceId?: string }[]
  >([]);
  const plays = useRef(new Map<string, AttackPlayback | SavePlayback>());
  const next = useRef(0);
  const [, refresh] = useReducer((n) => n + 1, 0);
  const start = useCallback((sample: AttackAct | SaveResult) => {
    const who = ('outcome' in sample ? sample.by : sample.saver)!.id;
    if (plays.current.has(who)) return;
    const serial = ++next.current;
    const id = `experience-${serial}`;
    const result =
      'outcome' in sample
        ? create(AttackActSchema, {
            ...sample,
            to: sample.to ?? captain.by,
            attack: sample.attack ?? captain.attack,
          })
        : sample;
    const act = create(ActSchema, {
      session: 'recent-dice',
      id: `act-${serial}`,
      family: Family.ACT,
      verb: 'outcome' in result ? 'attack' : 'save',
      body:
        'outcome' in result
          ? { case: 'attack', value: result }
          : { case: 'save', value: result },
    });
    function notify() {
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
    }
    const play =
      'outcome' in result
        ? new AttackPlayback(
            id,
            sample === inspiredHit
              ? create(RollWindowOpenedSchema, {
                  audience: result.by,
                  roll: hit.roll,
                })
              : result,
            names[who],
            notify
          )
        : new SavePlayback(id, result, names[who], notify);
    plays.current.set(who, play);
    play.start();
    if (
      sample === inspiredHit &&
      play instanceof AttackPlayback &&
      'outcome' in result
    )
      play.appendOutcome(result);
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
  const story = shown.map((item) => item.entry);
  const experiences = new Map<string, string>();
  for (const { entry, experienceId } of shown)
    if (experienceId) experiences.set(entry.id, experienceId);
  const running = [...plays.current.values()];
  return (
    <RollHistoryProvider story={story} experiences={experiences}>
      <div
        className={styles.controls}
        data-preview="true"
        role="group"
        aria-label="Fixture rolls"
      >
        <button
          type="button"
          className={styles.demo}
          disabled={saves.some((s) => plays.current.has(s.saver!.id))}
          onClick={() => saves.forEach(start)}
        >
          Group saves
        </button>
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
        recentStory={story}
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
    </RollHistoryProvider>
  );
}

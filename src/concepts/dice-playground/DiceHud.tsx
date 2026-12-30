import { useState } from 'react';
import { LiveDiceDrawer } from '../../components/ui/dice/LiveDiceDrawer';
import { DESKTOP_HOTBAR_PROFILES } from '../desktop-hotbar/fixtures';
import { OrganizedHudConcept } from '../organized-hud/OrganizedHudConcept';
import styles from './DiceHud.module.css';
import { fixtureBeats, hudRolls, tableActs, type Beat } from './hudRolls';
import { RecentRollsConcept } from './RecentRollsConcept';
import { RollStack } from './RollStack';
import { useAttackFixture } from './useAttackFixture';
import { useReleasedFixtures } from './useReleasedFixtures';

export default function DiceHud() {
  if (new URLSearchParams(window.location.search).get('recent') === '1')
    return <RecentRollsConcept />;
  return <FixtureHud />;
}
function FixtureHud() {
  const [incoming, setIncoming] = useState<Beat[]>([]);
  const params = new URLSearchParams(window.location.search);
  const preview = params.get('preview') === '1';
  const released = params.get('released') === '1';
  const fixtures = useReleasedFixtures();
  const { play, start, answer } = useAttackFixture();
  const active = play?.active
    ? [play.active, ...fixtures.active]
    : fixtures.active;
  const open = new Set(active.map((t) => t.experienceId));
  if (play && !play.resolved) open.add(play.experienceId);
  const deliver = released ? fixtures.deliver : setIncoming;
  return (
    <>
      <div
        className={styles.controls}
        data-preview={preview}
        role="group"
        aria-label="Fixture rolls"
      >
        <span>{released ? 'Released rolls' : 'Fixture rolls'}</span>
        {released && (
          <>
            {play?.verdict && <span role="status">Alice · {play.verdict}</span>}
            {play && !play.resolved ? (
              !play.active && (
                <>
                  <button type="button" onClick={() => answer(true)}>
                    Spend
                  </button>
                  <button type="button" onClick={() => answer(false)}>
                    Keep
                  </button>
                </>
              )
            ) : (
              <>
                <button
                  type="button"
                  className={styles.demo}
                  onClick={() => start('hit')}
                >
                  Attack + damage
                </button>
                <button type="button" onClick={() => start('choice')}>
                  Inspiration
                </button>
                <button type="button" onClick={() => start('miss')}>
                  Miss
                </button>
              </>
            )}
          </>
        )}
        <button
          type="button"
          className={styles.demo}
          onClick={() => deliver(fixtureBeats(tableActs, 'live'))}
        >
          Roll together
        </button>
        {hudRolls.map(({ name, plan, act, total, roll, kind }) => {
          const actor = fixtureBeats([act], 'live')[0];
          return (
            <button
              type="button"
              key={name}
              onClick={() =>
                deliver([{ ...actor, label: name, plan, total, roll, kind }])
              }
            >
              {name}
            </button>
          );
        })}
      </div>
      <OrganizedHudConcept
        profiles={DESKTOP_HOTBAR_PROFILES}
        title="Dice HUD"
        conceptId="dice-hud"
        iconExperiment
        previewWait
        turnAccessory={
          released ? (
            <LiveDiceDrawer active={active} openExperienceIds={open} />
          ) : (
            <RollStack incoming={incoming} />
          )
        }
      />
    </>
  );
}

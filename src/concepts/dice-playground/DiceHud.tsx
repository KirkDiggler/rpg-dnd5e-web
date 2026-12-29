import { useState } from 'react';
import { LiveDiceDrawer } from '../../components/ui/dice/LiveDiceDrawer';
import { DESKTOP_HOTBAR_PROFILES } from '../desktop-hotbar/fixtures';
import { OrganizedHudConcept } from '../organized-hud/OrganizedHudConcept';
import styles from './DiceHud.module.css';
import { fixtureBeats, hudRolls, tableActs, type Beat } from './hudRolls';
import { RollStack } from './RollStack';
import { useReleasedFixtures } from './useReleasedFixtures';

export default function DiceHud() {
  const [incoming, setIncoming] = useState<Beat[]>([]);
  const params = new URLSearchParams(window.location.search);
  const preview = params.get('preview') === '1';
  const released = params.get('released') === '1';
  const fixtures = useReleasedFixtures();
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
            <LiveDiceDrawer
              active={fixtures.active}
              openExperienceIds={
                new Set(fixtures.active.map((t) => t.experienceId))
              }
            />
          ) : (
            <RollStack incoming={incoming} />
          )
        }
      />
    </>
  );
}

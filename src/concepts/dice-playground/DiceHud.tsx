import { useState } from 'react';
import { TableDiceDrawer } from '../../components/ui/dice/playground/TableDiceDrawer';
import { useTrayPlayback } from '../../components/ui/dice/playground/useTrayPlayback';
import { DESKTOP_HOTBAR_PROFILES } from '../desktop-hotbar/fixtures';
import { OrganizedHudConcept } from '../organized-hud/OrganizedHudConcept';
import styles from './DiceHud.module.css';
import { hudRolls } from './hudRolls';

export default function DiceHud() {
  const { playback, play, busy, error } = useTrayPlayback();
  const [label, setLabel] = useState('My dice');
  const preview =
    new URLSearchParams(window.location.search).get('preview') === '1';
  return (
    <>
      <div
        className={styles.controls}
        data-preview={preview}
        role="group"
        aria-label="Fixture rolls"
      >
        <span>Fixture rolls</span>
        {hudRolls.map(({ name, plan }) => (
          <button
            type="button"
            key={name}
            disabled={busy}
            onClick={() => {
              setLabel(name);
              void play(plan);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <OrganizedHudConcept
        profiles={DESKTOP_HOTBAR_PROFILES}
        title="Dice HUD"
        conceptId="dice-hud"
        iconExperiment
        previewWait
        turnAccessory={
          <TableDiceDrawer
            playback={playback}
            busy={busy}
            error={error}
            label={label}
            onRoll={() => {
              setLabel('My dice');
              void play({ sides: 20, count: 1 });
            }}
          />
        }
      />
    </>
  );
}

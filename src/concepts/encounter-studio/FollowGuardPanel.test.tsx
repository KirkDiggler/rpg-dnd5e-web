import type { RecordRow } from '@/components/session/recordFeed';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { FollowGuardPanel } from './FollowGuardPanel';
import { followStops } from './followGuard';
import { stepsOf } from './runView';

it('navigates two roles on one row and speaks a shared utterance only once', () => {
  const row = (
    id: string,
    beat: string,
    fields: Record<string, unknown>
  ): RecordRow => ({ id, at: 1n, act: 'speak:1', beat, fields });
  const outcome = (id: string, to: string) => ({
    id,
    committed: true,
    selected: true,
    requested: 'all-clear',
    step: {
      fired: true,
      from: 'idle',
      to,
      on: 'heard',
      transitions: [
        {
          selected: true,
          index: 0,
          guard: {
            evaluated: true,
            read: true,
            verdict: 'applies',
            reason: 'fact heard.loudness:shout',
            value: true,
          },
        },
      ],
    },
  });
  const a = outcome('post', 'check'),
    b = outcome('eyes', 'look');
  const speech = { utterance: 'same', speaker: 'g', words: 'As you were.' };
  const rows = [
    row('1', 'stayed', { member: 'pc' }),
    row('2', 'behavior_decision', {
      member: 'g',
      outcomes: [
        a,
        b,
        { ...a, committed: false },
        { ...a, step: { ...a.step, fired: false } },
      ],
    }),
    row('3', 'speech', { ...speech, to: 'pc' }),
    row('4', 'speech', { ...speech, hops: 0 }),
    row('5', 'speech', { ...speech, utterance: 'another' }),
  ];
  const stops = followStops(rows, stepsOf(rows, 'pc'), 'g');
  const pick = vi.fn();
  render(
    <FollowGuardPanel
      follow={{ active: { ...stops[1]! }, stops, pick, close: vi.fn() }}
      step={1}
      name="Guard"
    />
  );
  expect(
    screen
      .getAllByRole('button', { name: /Heard the shout/ })[1]
      ?.getAttribute('aria-current')
  ).toBe('step');
  fireEvent.click(screen.getByRole('button', { name: 'Next stop' }));
  expect(pick).toHaveBeenCalledWith(stops[2]);
  expect(stops.map((s) => [s.label, s.through])).toEqual([
    ['Heard the shout', 2],
    ['Heard the shout', 2],
    ['Gave the all-clear', 3],
    ['Spoke', 5],
  ]);
});

import { describe, expect, it, vi } from 'vitest';
import { releaseThrow, type ThrowCue } from './liveDice';
import { Timeline } from './timeline';

const cue: ThrowCue = {
  experienceId: 'swing-1',
  rollId: 'attack',
  id: 'throw-1',
  roller: { id: 'alice', name: 'Alice' },
  kind: 'attack',
  label: 'Greatsword',
  rolls: [],
  total: 20,
};

describe('released drawer throws', () => {
  it.each(['settled', 'unavailable', 'skipped'] as const)(
    'advances only its own throw once on %s',
    (exit) => {
      const timeline = new Timeline<ThrowCue>();
      const first = timeline.add(cue);
      timeline.add(
        { ...cue, rollId: 'damage', id: 'throw-2', kind: 'damage' },
        [first.completed]
      );
      const notify = vi.fn();
      const live = releaseThrow(timeline.takeReady()[0]!, notify);
      expect(timeline.takeReady()).toEqual([]);
      live.finish(exit);
      expect(timeline.takeReady().map((job) => job.payload.id)).toEqual([
        'throw-2',
      ]);
      live.finish('settled');
      expect(notify.mock.calls).toEqual([[cue.id, exit]]);
    }
  );
});

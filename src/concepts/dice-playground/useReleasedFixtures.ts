import {
  releaseThrow,
  type LiveThrow,
  type ThrowCue,
} from '@/playback/liveDice';
import { Timeline, type Marker } from '@/playback/timeline';
import { useState } from 'react';
import type { Beat } from './hudRolls';

// Stand-in for the session owner: exercise the real handoff, including
// simultaneous releases, immediate removal and per-roller dependencies.
export function useReleasedFixtures() {
  const [active, setActive] = useState<LiveThrow[]>([]);
  const [scope] = useState(() => ({
    timeline: new Timeline<ThrowCue>(),
    tails: new Map<string, Marker>(),
    next: 0,
  }));
  function release(completed?: string) {
    const ready = scope.timeline
      .takeReady()
      .map((job) => releaseThrow(job, release));
    setActive((previous) => [
      ...previous.filter((cue) => cue.id !== completed),
      ...ready,
    ]);
  }
  function deliver(beats: readonly Beat[]) {
    for (const beat of beats) {
      const after = scope.tails.get(beat.roller);
      // Fixture beats are standalone; adjacent beats need not be related.
      const id = `fixture-${scope.next++}`;
      const task = scope.timeline.add(
        {
          experienceId: id,
          rollId: 'standalone',
          id,
          roller: { id: beat.roller, name: beat.name },
          kind: beat.kind,
          label: beat.label,
          rolls: [beat.roll],
          total: beat.total,
        },
        after ? [after] : []
      );
      scope.tails.set(beat.roller, task.completed);
    }
    release();
  }
  return { active, deliver };
}

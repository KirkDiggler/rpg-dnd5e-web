const completed = Symbol('completed');
type Point = string | typeof completed;

export interface Marker {
  readonly cue: Cue;
  readonly point: Point;
}

/** A dependency handle, not permission to report progress. */
export class Cue {
  marker(name: string): Marker {
    return { cue: this, point: name };
  }

  get completed(): Marker {
    return { cue: this, point: completed };
  }
}

export interface Playback<T> {
  readonly payload: T;
  mark(name: string): void;
  complete(): void;
}

interface Pending<T> {
  readonly playback: Playback<T>;
  readonly ready: () => boolean;
}

/** One live playback scope. Only already-added cues can be prerequisites. */
export class Timeline<T> {
  // Keep progress for late consumers without retaining played payloads or a log.
  private progress = new WeakMap<Cue, Set<Point>>();
  private pending: Pending<T>[] = [];

  add(payload: T, after: readonly Marker[] = []): Cue {
    const dependencies = after.map(({ cue, point }) => {
      const reached = this.progress.get(cue);
      if (!reached) throw new Error('Marker belongs to another playback scope');
      return { reached, point } as const;
    });

    const cue = new Cue();
    const reached = new Set<Point>();
    this.progress.set(cue, reached);
    this.pending.push({
      ready: () => dependencies.every((dep) => dep.reached.has(dep.point)),
      playback: {
        payload,
        mark(name) {
          if (!reached.has(completed)) reached.add(name);
        },
        complete() {
          reached.add(completed);
        },
      },
    });
    return cue;
  }

  /** Claim all eligible cues once, in append order, without head-of-line blocking. */
  takeReady(): Playback<T>[] {
    const ready: Playback<T>[] = [];
    this.pending = this.pending.filter((entry) => {
      if (!entry.ready()) return true;
      ready.push(entry.playback);
      return false;
    });
    return ready;
  }

  /** Old reporters can only touch their disconnected sets, never new work. */
  reset(): void {
    this.pending = [];
    this.progress = new WeakMap();
  }
}

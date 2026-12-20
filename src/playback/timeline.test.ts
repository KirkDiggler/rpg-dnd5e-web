import { describe, expect, it } from 'vitest';
import { Timeline } from './timeline';

describe('live timeline', () => {
  it('shares a marker, then waits for both consumers without blocking unrelated work', () => {
    const timeline = new Timeline<string>();
    const a = timeline.add('A');
    const b = timeline.add('B', [a.marker('x')]);
    const c = timeline.add('C', [a.marker('x')]);
    timeline.add('D', [b.completed, c.completed]);
    timeline.add('E');

    const first = timeline.takeReady();
    expect(first.map((p) => p.payload)).toEqual(['A', 'E']);
    expect(timeline.takeReady()).toEqual([]);
    first[0].mark('x');
    const consumers = timeline.takeReady();
    expect(consumers.map((p) => p.payload)).toEqual(['B', 'C']);
    first[0].mark('x');
    consumers[1].complete();
    consumers[1].complete();
    expect(timeline.takeReady()).toEqual([]);
    consumers[0].complete();
    expect(timeline.takeReady().map((p) => p.payload)).toEqual(['D']);
    expect(timeline.takeReady()).toEqual([]);
  });

  it('accepts late consumers without replaying previously claimed work', () => {
    const timeline = new Timeline<string>();
    const cue = timeline.add('producer');
    const [producer] = timeline.takeReady();
    producer.mark('landing');
    producer.complete();
    timeline.add('late', [cue.marker('landing'), cue.completed]);
    expect(timeline.takeReady().map((p) => p.payload)).toEqual(['late']);
    expect(timeline.takeReady()).toEqual([]);
  });

  it('never fabricates missed markers or accepts reports after completion', () => {
    const timeline = new Timeline<string>();
    const cue = timeline.add('producer');
    timeline.add('missed', [cue.marker('x')]);
    timeline.add('done', [cue.completed]);
    const [producer] = timeline.takeReady();
    producer.mark('completed');
    expect(timeline.takeReady()).toEqual([]);
    producer.complete();
    producer.mark('x');
    expect(timeline.takeReady().map((p) => p.payload)).toEqual(['done']);
  });

  it('keeps payloads opaque and identical payloads independent', () => {
    const payload = Object.freeze({ value: 1 });
    const timeline = new Timeline<typeof payload>();
    timeline.add(payload);
    const original = timeline.add(payload);
    timeline.add(payload, [original.completed]);
    const [other, live] = timeline.takeReady();
    expect(other.payload).toBe(payload);
    other.complete();
    expect(timeline.takeReady()).toEqual([]);
    live.complete();
    expect(timeline.takeReady()[0].payload).toBe(payload);
  });

  it('drops pending work and rejects old or foreign markers after reset', () => {
    const timeline = new Timeline<string>();
    const old = timeline.add('same');
    const [stale] = timeline.takeReady();
    timeline.add('queued');
    timeline.add('waiting', [old.completed]);
    timeline.reset();
    const foreign = new Timeline<string>().add('same');
    expect(() => timeline.add('bad', [foreign.completed])).toThrow();
    expect(() => timeline.add('bad', [old.marker('x')])).toThrow();
    const current = timeline.add('same');
    timeline.add('next', [current.marker('x')]);
    const ready = timeline.takeReady();
    expect(ready.map((p) => p.payload)).toEqual(['same']);
    stale.mark('x');
    stale.complete();
    expect(timeline.takeReady()).toEqual([]);
    ready[0].mark('x');
    expect(timeline.takeReady().map((p) => p.payload)).toEqual(['next']);
  });
});

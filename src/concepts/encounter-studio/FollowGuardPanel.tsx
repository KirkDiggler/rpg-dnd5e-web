import type { FollowControls } from './useFollowGuard';
export function FollowGuardPanel({
  follow,
  name,
  step,
}: {
  follow: FollowControls;
  name: string;
  step: number;
}) {
  const { active, stops, pick } = follow;
  const index = active
    ? stops.findIndex(
        (s) => s.through === active.through && s.label === active.label
      )
    : -1;
  if (!active) {
    if (!stops.length)
      return (
        <p className="es-help">
          No recorded decisions, sound trail or speech to follow for this
          creature.
        </p>
      );
    return (
      <button
        type="button"
        onClick={() => pick(stops.find((s) => s.step >= step) ?? stops[0]!)}
      >
        {/\bguard\b/i.test(name) ? 'Follow this guard' : 'Follow this creature'}
      </button>
    );
  }
  return (
    <section className="es-follow" aria-label={`Following ${name}`}>
      <div className="es-follow-head">
        <strong>Following {name}</strong>
        <button type="button" onClick={follow.close}>
          Stop following
        </button>
      </div>
      <ol>
        {stops.map((s, i) => (
          <li key={`${s.through}:${i}`}>
            <button
              type="button"
              aria-current={i === index ? 'step' : undefined}
              onClick={() => pick(s)}
            >
              {s.label} <small>· step {s.step}</small>
            </button>
          </li>
        ))}
      </ol>
      <p aria-live="polite">{active.detail}</p>
      <div className="es-buttons">
        <button
          type="button"
          disabled={index < 1}
          onClick={() => pick(stops[index - 1]!)}
        >
          Previous stop
        </button>
        <button
          type="button"
          disabled={index + 1 >= stops.length}
          onClick={() => pick(stops[index + 1]!)}
        >
          Next stop
        </button>
      </div>
    </section>
  );
}

/** Exact exponential response and displacement for a held input target.
 * Unlike velocity += ... followed by position += velocity * dt, this produces
 * the same displacement at 30, 60 and 120 Hz. Wind is resampled by the host.
 */
export function advanceVelocity(value, target, response, dt) {
  const seconds = Math.max(0, Number.isFinite(dt) ? dt : 0);
  const decay = Math.exp(-response * seconds);
  return {
    value: target + (value - target) * decay,
    distance: target * seconds + (value - target) * (1 - decay) / response,
  };
}

/** Continuous boost influence: a speed crossing must never pop the lens. */
export function boostInfluence(speed) {
  const t = Math.max(0, Math.min(1, (speed - 9.5) / 14.5));
  return t * t * (3 - 2 * t);
}

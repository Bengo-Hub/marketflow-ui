/**
 * How far around a place an ad shows (owner, 2026-12-28): 45 km unless changed, from 25 to 65 km.
 * marketflow-api sends its own limits with the Boost preset and the Run ads plan and holds every
 * launch to them (adsmanager.localRadius); these stand in for an older server.
 */
export const DEFAULT_RADIUS_KM = 45;
export const MIN_RADIUS_KM = 25;
export const MAX_RADIUS_KM = 65;

export interface RadiusLimits {
  min?: number;
  max?: number;
  /** The distance a new place starts with. */
  start?: number;
}

/** The distances to choose from, 5 km apart. A distance already set stays in the list. */
export function radiusOptions(limits: RadiusLimits | undefined, current: number): number[] {
  const min = limits?.min || MIN_RADIUS_KM;
  const max = Math.max(min, limits?.max || MAX_RADIUS_KM);
  const out = new Set<number>([current, max]);
  for (let n = min; n < max; n += 5) out.add(n);
  return [...out].sort((a, b) => a - b);
}

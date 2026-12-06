import type { SkiRoute } from '../types';

export type RouteDifficulty = SkiRoute['difficulty'];

const ORDER: RouteDifficulty[] = ['green', 'blue', 'red', 'black'];

/**
 * Routes that end at a restaurant and do not exceed the skier's max difficulty.
 * Pure and synchronous so it can be unit tested. Unverified routes are kept but
 * callers must show them as unverified.
 * TODO (TODO.md, Phase 3): replace with a graph-based router over lifts and pistes.
 */
export function findRoutesToRestaurant(
  routes: SkiRoute[],
  restaurantId: string,
  maxDifficulty: RouteDifficulty,
): SkiRoute[] {
  const limit = ORDER.indexOf(maxDifficulty);
  return routes.filter((r) => {
    if (r.endsAtRestaurantId !== restaurantId) return false;
    if (r.difficulty === 'mixed') return maxDifficulty === 'black';
    return ORDER.indexOf(r.difficulty) <= limit;
  });
}

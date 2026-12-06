/**
 * Personal data kept on this device (localStorage): favourites, visits, ratings,
 * notes, spending, the day-plan shortlist, settings and admin marker overrides.
 * Nothing here is sent anywhere. Phase 5 may add optional sync (e.g. Supabase).
 */
import { useSyncExternalStore } from 'react';
import type { MapPosition } from '../types';

export interface RestaurantUserData {
  favourite?: boolean;
  visited?: boolean;
  visitedOn?: string;
  /** 1–5 */
  rating?: number;
  notes?: string;
  spendEur?: number;
}

export type Theme = 'system' | 'light' | 'dark';
export type StartPoint = 'belambra-neige-et-ciel' | 'la-croisette';

export interface Settings {
  theme: Theme;
  startPoint: StartPoint;
  excludeBlack: boolean;
  /** shows marker editing tools on the piste map */
  adminMode: boolean;
}

export interface UserData {
  version: 1;
  restaurants: Record<string, RestaurantUserData>;
  /** restaurants picked as candidates for a day plan; not tied to a date */
  shortlist: string[];
  holidayNotes: string;
  settings: Settings;
  /** admin-edited marker positions, keyed by restaurant or place id */
  mapPositions: Record<string, MapPosition>;
}

const KEY = 'pepperandski:v1';

export const defaultUserData: UserData = {
  version: 1,
  restaurants: {},
  shortlist: [],
  holidayNotes: '',
  settings: { theme: 'system', startPoint: 'belambra-neige-et-ciel', excludeBlack: false, adminMode: false },
  mapPositions: {},
};

function load(): UserData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultUserData;
    const parsed = JSON.parse(raw) as Partial<UserData>;
    return {
      ...defaultUserData,
      ...parsed,
      settings: { ...defaultUserData.settings, ...parsed.settings },
    };
  } catch {
    return defaultUserData;
  }
}

let state: UserData = typeof localStorage === 'undefined' ? defaultUserData : load();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function setUserData(update: (prev: UserData) => UserData) {
  state = update(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or disabled: keep in memory */
  }
  emit();
}

export function replaceUserData(next: UserData) {
  setUserData(() => ({ ...defaultUserData, ...next, settings: { ...defaultUserData.settings, ...next.settings } }));
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      state = load();
      emit();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
}

export function useUserData(): UserData {
  return useSyncExternalStore(subscribe, () => state, () => defaultUserData);
}

export function updateRestaurant(id: string, patch: Partial<RestaurantUserData>) {
  setUserData((s) => ({ ...s, restaurants: { ...s.restaurants, [id]: { ...s.restaurants[id], ...patch } } }));
}

export function toggleFavourite(id: string) {
  updateRestaurant(id, { favourite: !state.restaurants[id]?.favourite });
}

export function toggleVisited(id: string) {
  const visited = !state.restaurants[id]?.visited;
  updateRestaurant(id, { visited, visitedOn: visited ? new Date().toISOString().slice(0, 10) : undefined });
}

export function toggleShortlist(id: string) {
  setUserData((s) => ({
    ...s,
    shortlist: s.shortlist.includes(id) ? s.shortlist.filter((x) => x !== id) : [...s.shortlist, id],
  }));
}

export function updateSettings(patch: Partial<Settings>) {
  setUserData((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}

export function setMapPosition(id: string, pos: MapPosition | null) {
  setUserData((s) => {
    const mapPositions = { ...s.mapPositions };
    if (pos) mapPositions[id] = pos;
    else delete mapPositions[id];
    return { ...s, mapPositions };
  });
}

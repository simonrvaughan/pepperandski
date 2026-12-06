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

/** A route the user edited and saved on this device. Recalculated from these inputs when opened. */
export interface SavedRoute {
  id: string;
  name: string;
  savedAt: string;
  start: SavedLocation;
  destination: SavedLocation & { category?: string; restaurantId?: string };
  via: SavedLocation[];
  /** OSM ids of lifts/pistes this route must avoid ("removed stages") */
  avoid: string[];
  /** edited instruction wording keyed by step key */
  custom: Record<string, string>;
  excludeBlack: boolean;
  excludeRed: boolean;
  summary: { seconds: number; metres: number; lifts: string[] };
}

export type Theme = 'system' | 'light' | 'dark';
export type StartPoint = 'belambra-neige-et-ciel' | 'la-croisette';

export interface SavedLocation {
  label: string;
  lat: number;
  lon: number;
  kind: string;
}

export interface VoiceSettings {
  enabled: boolean;
  /** en-FR = English instructions read by a French voice (French accent), names in French */
  lang: 'en-GB' | 'en-FR' | 'fr-FR';
  /** SpeechSynthesisVoice.voiceURI, or '' for the browser default for the language */
  voiceURI: string;
  /** voice for lift and piste names, so French names are pronounced in French */
  frenchNames: boolean;
  volume: number;
  rate: number;
}

export interface Settings {
  theme: Theme;
  startPoint: StartPoint;
  /** navigation: black pistes excluded by default (brief §6) */
  excludeBlack: boolean;
  /** navigation: red pistes permitted by default, can be excluded */
  excludeRed: boolean;
  /** skiing pace multiplier for time estimates: 0.75 relaxed, 1 normal, 1.25 fast */
  pace: number;
  voice: VoiceSettings;
  /** last starting point chosen for navigation (manual or simulated); kept on this device */
  lastStart: SavedLocation | null;
  /** lifts/pistes the user marked closed by hand (OSM ids). Labelled as manual information. */
  manualClosures: string[];
  prefsVersion: number;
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
  savedRoutes: SavedRoute[];
}

const KEY = 'pepperandski:v1';

export const defaultUserData: UserData = {
  version: 1,
  restaurants: {},
  shortlist: [],
  holidayNotes: '',
  settings: {
    theme: 'system',
    startPoint: 'belambra-neige-et-ciel',
    excludeBlack: true,
    excludeRed: false,
    pace: 1,
    voice: { enabled: true, lang: 'en-GB', voiceURI: '', frenchNames: true, volume: 1, rate: 0.95 },
    lastStart: null,
    manualClosures: [],
    prefsVersion: 4,
    adminMode: false,
  },
  mapPositions: {},
  savedRoutes: [],
};

function load(): UserData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultUserData;
    const parsed = JSON.parse(raw) as Partial<UserData>;
    return migrate({
      ...defaultUserData,
      ...parsed,
      settings: { ...defaultUserData.settings, ...parsed.settings, voice: { ...defaultUserData.settings.voice, ...parsed.settings?.voice } },
    });
  } catch {
    return defaultUserData;
  }
}

/** v1 stored excludeBlack:false as an unused default; navigation requires black excluded by default. */
function migrate(d: UserData): UserData {
  if ((d.settings.prefsVersion ?? 1) < 2) d = { ...d, settings: { ...d.settings, excludeBlack: true, prefsVersion: 2 } };
  // 2026-12-06: Simon asked for English spoken with a French accent by default.
  if ((d.settings.prefsVersion ?? 1) < 3) d = { ...d, settings: { ...d.settings, voice: { ...d.settings.voice, lang: d.settings.voice.lang === 'en-GB' ? 'en-FR' : d.settings.voice.lang, voiceURI: d.settings.voice.lang === 'en-GB' ? '' : d.settings.voice.voiceURI }, prefsVersion: 3 } };
  // 2026-12-06: Simon chose Moira (Irish English) as the default voice, with names in French.
  if ((d.settings.prefsVersion ?? 1) < 4) d = { ...d, settings: { ...d.settings, voice: { ...d.settings.voice, enabled: true, lang: 'en-GB', voiceURI: '', frenchNames: true }, prefsVersion: 4 } };
  return d;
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
  setUserData(() => migrate({ ...defaultUserData, ...next, settings: { ...defaultUserData.settings, ...next.settings, voice: { ...defaultUserData.settings.voice, ...next.settings?.voice } } }));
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

export function saveRoute(r: SavedRoute) {
  setUserData((s) => ({ ...s, savedRoutes: [r, ...(s.savedRoutes ?? []).filter((x) => x.id !== r.id)] }));
}
export function deleteSavedRoute(id: string) {
  setUserData((s) => ({ ...s, savedRoutes: (s.savedRoutes ?? []).filter((x) => x.id !== id) }));
}

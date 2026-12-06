import { useEffect, useState } from 'react';
import type { NetEdge, StatusLookup } from './skiNetwork';

export type LiftState = 'open' | 'closed' | 'scheduled' | 'unknown';

export interface StatusItem {
  /** official name as published */
  name: string;
  kind: 'lift' | 'piste';
  state: LiftState;
  /** epoch ms of the official update, when the source gives one */
  updatedAt: number | null;
  closesAt?: number | null;
}

export interface LiftStatusResponse {
  /** false while no permitted official feed is connected */
  live: boolean;
  provider: string | null;
  officialLinks: { label: string; url: string }[];
  items: StatusItem[];
  retrievedAt: string | null;
  note: string;
}

const OFFICIAL_LINKS = [
  { label: 'Les 3 Vallées: lifts and slopes open (all resorts)', url: 'https://www.les3vallees.com/en/live/lifts-and-trails-opening' },
  { label: 'Les Menuires', url: 'https://www.les3vallees.com/en/live/lifts-and-trails-opening/les-menuires' },
  { label: 'Val Thorens', url: 'https://www.les3vallees.com/en/live/lifts-and-trails-opening/val-thorens' },
  { label: 'Méribel', url: 'https://www.les3vallees.com/en/live/lifts-and-trails-opening/meribel' },
  { label: 'Courchevel', url: 'https://www.les3vallees.com/en/live/lifts-and-trails-opening/courchevel' },
  { label: 'Orelle', url: 'https://www.les3vallees.com/en/live/lifts-and-trails-opening/orelle' },
];
export const NO_FEED: LiftStatusResponse = {
  live: false, provider: null, officialLinks: OFFICIAL_LINKS, items: [], retrievedAt: null,
  note: 'No permitted official live status feed is connected yet, so a live route cannot be confirmed. Check the official pages.',
};

/** Fetch /api/lift-status. Any failure returns "no feed" (unknown), never "open". */
export async function getLiftStatus(): Promise<LiftStatusResponse> {
  try {
    const res = await fetch('/api/lift-status');
    if (!res.ok) return NO_FEED;
    const j = (await res.json()) as Partial<LiftStatusResponse>;
    return { ...NO_FEED, ...j, officialLinks: j.officialLinks?.length ? j.officialLinks : OFFICIAL_LINKS, items: Array.isArray(j.items) ? j.items : [] };
  } catch {
    return NO_FEED;
  }
}

export function useLiveStatus(): LiftStatusResponse {
  const [s, setS] = useState<LiftStatusResponse>(NO_FEED);
  useEffect(() => {
    let alive = true;
    const load = () => getLiftStatus().then((x) => alive && setS(x));
    load();
    const t = window.setInterval(load, 5 * 60_000);
    return () => { alive = false; window.clearInterval(t); };
  }, []);
  return s;
}

const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Match status items to network edges by exact normalised name and kind. Unmatched = unknown. */
export function liveStatusLookup(s: LiftStatusResponse): StatusLookup {
  if (!s.live || !s.items.length) return () => null;
  const map = new Map<string, StatusItem>();
  for (const it of s.items) map.set(`${it.kind}:${norm(it.name)}`, it);
  return (e: NetEdge) => {
    if (!e.name || (e.kind !== 'lift' && e.kind !== 'piste')) return null;
    const it = map.get(`${e.kind}:${norm(e.name)}`);
    if (!it || it.updatedAt == null) return null;
    return { state: it.state, checkedAt: it.updatedAt, source: s.provider ?? 'official', closesAt: it.closesAt ?? null };
  };
}

/**
 * Shared data types. Every record carries `verified` and `source` so that
 * placeholder data can never be mistaken for checked facts (see AGENTS.md).
 */
export interface Provenance {
  /** false until a person has checked the record against a primary source */
  verified: boolean;
  /** URL or note naming where the data came from; null for placeholders */
  source: string | null;
  /** ISO date the record was last checked, or null */
  lastChecked: string | null;
}

export interface LatLon {
  lat: number;
  lon: number;
}

/**
 * How much a single fact can be trusted.
 * - official:   taken from the restaurant's own website or an official resort /
 *               tourist-office listing. Not yet confirmed in person.
 * - unverified: from a secondary source, an older season, or Simon's brief.
 * - conflict:   official sources disagree; `note` explains.
 * A fact that is unknown is `null`, never a guess.
 */
export type FactStatus = 'official' | 'unverified' | 'conflict';

export interface Fact<T> {
  value: T;
  status: FactStatus;
  /** key into the record's `sources` map */
  source?: string;
  note?: string;
}

/** Position on the piste map image, as fractions (0–1) of its width and height. */
export interface MapPosition {
  x: number;
  y: number;
}

export type Difficulty = 'green' | 'blue' | 'red' | 'black';

export interface Resort extends Provenance {
  id: string;
  name: string;
  country: string;
  location: LatLon | null;
  baseAltitudeM: number | null;
  topAltitudeM: number | null;
  liftStatusProvider: string | null;
}

export interface Restaurant extends Provenance {
  /** stable slug, used in URLs */
  id: string;
  /** 1–11; matches the numbered marker on the piste map */
  number: number;
  /** official name, used for search, reservations and navigation */
  name: string;
  /** family nickname, e.g. "Eagle Nest" */
  nickname: string | null;
  /** emoji shown with the nickname */
  icon: string | null;
  /** 1 = highest. null = not set yet */
  priority: number | null;
  resortId: string;
  /** human-readable area, e.g. "Val Thorens" */
  area: string;
  sector: Fact<string> | null;
  description: Fact<string> | null;
  altitudeM: Fact<number> | null;
  gps: Fact<LatLon> | null;
  mapPosition: MapPosition | null;
  nearestLift: Fact<string> | null;
  nearestPistes: Fact<string> | null;
  pisteDifficulty: Fact<Difficulty> | null;
  skiAccess: Fact<string> | null;
  /** the access reference from Simon's brief; a starting point for research only */
  accessReference: string | null;
  routeFromLesMenuires: Fact<string> | null;
  returnRoute: Fact<string> | null;
  alternativeRoutes: Fact<string> | null;
  website: Fact<string> | null;
  phone: Fact<string> | null;
  email: Fact<string> | null;
  reservationUrl: Fact<string> | null;
  menuUrl: Fact<string> | null;
  menuPrices: Fact<string> | null;
  openingHours: Fact<string> | null;
  indoorSeating: Fact<string> | null;
  terrace: Fact<string> | null;
  terraceOrientation: Fact<string> | null;
  estimatedCost: Fact<string> | null;
  /** local file names in public/restaurants/, only once we have the right to use them */
  photos: string[];
  /** where to see photos while we have none of our own */
  photoGalleryUrl: string | null;
  /** named source URLs referenced by facts */
  sources: Record<string, string>;
  /** extra caveats shown on the page */
  notes: string[];
}

export interface Place extends Provenance {
  id: string;
  kind: 'hotel' | 'start-point';
  name: string;
  description: string;
  altitudeM: number | null;
  mapPosition: MapPosition | null;
}

export interface PisteMapConfig {
  /** path under public/, or null until the official map has been converted */
  image: string | null;
  width: number;
  height: number;
  title: string;
  source: string | null;
  /** has redistribution / public publishing been confirmed? */
  publishingPermission: 'unknown' | 'granted' | 'refused';
  notes: string;
}

export interface Holiday {
  resort: string;
  accommodation: string;
  accommodationNote: string;
  accommodationPhone: string | null;
  accommodationSource: string | null;
  guests: string[];
  arrive: string;
  depart: string;
  skiFrom: string;
  skiTo: string;
  skiPass: string;
  board: string;
  preferredAreas: string[];
  excludedAreas: string[];
}

export interface SkiRoute extends Provenance {
  id: string;
  name: string;
  resortId: string;
  difficulty: Difficulty | 'mixed';
  /** ordered list of lifts and pistes */
  legs: { type: 'lift' | 'piste'; name: string }[];
  endsAtRestaurantId: string | null;
}

export interface WeatherLocation extends Provenance {
  id: string;
  resortId: string;
  label: string;
  location: LatLon | null;
  altitudeM: number | null;
}

export interface Webcam extends Provenance {
  id: string;
  resortId: string;
  label: string;
  imageUrl: string | null;
  pageUrl: string | null;
}

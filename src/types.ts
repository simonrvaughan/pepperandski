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
  id: string;
  name: string;
  resortId: string;
  /** on-piste / village etc. */
  setting: 'on-piste' | 'village' | 'other';
  location: LatLon | null;
  cuisine: string[];
  menuFile: string | null;
  imageFile: string | null;
  nearestPiste: string | null;
}

export interface SkiRoute extends Provenance {
  id: string;
  name: string;
  resortId: string;
  difficulty: 'green' | 'blue' | 'red' | 'black' | 'mixed';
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

import type {
  Holiday,
  PisteMapConfig,
  Place,
  Resort,
  Restaurant,
  SkiRoute,
  WeatherLocation,
  Webcam,
} from '../types';
import resortsJson from './resorts.json';
import restaurantsJson from './restaurants.json';
import skiRoutesJson from './ski-routes.json';
import weatherLocationsJson from './weather-locations.json';
import webcamsJson from './webcams.json';
import placesJson from './places.json';
import pisteMapJson from './piste-map.json';
import holidayJson from './holiday.json';

export const resorts = resortsJson as Resort[];
export const restaurants = (restaurantsJson as unknown as Restaurant[]).slice().sort((a, b) => a.number - b.number);
export const skiRoutes = skiRoutesJson as SkiRoute[];
export const weatherLocations = weatherLocationsJson as WeatherLocation[];
export const webcams = webcamsJson as Webcam[];
export const places = placesJson as Place[];
export const pisteMap = pisteMapJson as PisteMapConfig;
export const holiday = holidayJson as Holiday;

export const getRestaurant = (id: string | undefined) => restaurants.find((r) => r.id === id);

/** "🦅 Eagle Nest (Le Caribou)" for nicknamed restaurants, otherwise the official name. */
export function displayName(r: Restaurant, withIcon = true): string {
  if (!r.nickname) return r.name;
  return `${withIcon && r.icon ? `${r.icon} ` : ''}${r.nickname} (${r.name})`;
}

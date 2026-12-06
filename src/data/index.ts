import type { Resort, Restaurant, SkiRoute, WeatherLocation, Webcam } from '../types';
import resortsJson from './resorts.json';
import restaurantsJson from './restaurants.json';
import skiRoutesJson from './ski-routes.json';
import weatherLocationsJson from './weather-locations.json';
import webcamsJson from './webcams.json';

export const resorts = resortsJson as Resort[];
export const restaurants = restaurantsJson as Restaurant[];
export const skiRoutes = skiRoutesJson as SkiRoute[];
export const weatherLocations = weatherLocationsJson as WeatherLocation[];
export const webcams = webcamsJson as Webcam[];

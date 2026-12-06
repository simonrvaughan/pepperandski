import type { LatLon } from '../types';

export interface WeatherNow {
  temperatureC: number;
  windKmh: number;
  snowfallCm: number;
  observedAt: string;
}

/**
 * Current weather via our Netlify function (/api/weather), which proxies Open-Meteo.
 * Returns null when the location has no verified coordinates.
 * TODO (TODO.md): confirm provider, attribution and caching before launch.
 */
export async function getWeather(location: LatLon | null): Promise<WeatherNow | null> {
  if (!location) return null;
  const params = new URLSearchParams({ lat: String(location.lat), lon: String(location.lon) });
  const res = await fetch(`/api/weather?${params}`);
  if (!res.ok) throw new Error(`Weather request failed: ${res.status}`);
  return (await res.json()) as WeatherNow;
}

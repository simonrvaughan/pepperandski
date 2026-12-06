// GET /api/weather?lat=..&lon=..  -> current conditions from Open-Meteo (no API key needed).
// TODO (TODO.md): verify Open-Meteo terms/attribution and add caching.
export default async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  const lat = Number(url.searchParams.get('lat') ?? NaN);
  const lon = Number(url.searchParams.get('lon') ?? NaN);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return Response.json({ error: 'lat and lon are required' }, { status: 400 });
  }
  const api = new URL('https://api.open-meteo.com/v1/forecast');
  api.searchParams.set('latitude', String(lat));
  api.searchParams.set('longitude', String(lon));
  api.searchParams.set('current', 'temperature_2m,wind_speed_10m,snowfall');
  api.searchParams.set('timezone', 'Europe/Paris');
  api.searchParams.set('forecast_days', '7');
  api.searchParams.set('hourly', 'temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,wind_direction_10m,snowfall,cloud_cover,visibility,sunshine_duration,precipitation_probability,freezing_level_height,snow_depth');
  const elevation = Number(url.searchParams.get('elevation') ?? NaN);
  if (Number.isFinite(elevation) && elevation >= 0 && elevation <= 4000) api.searchParams.set('elevation', String(elevation));
  try {
  const res = await fetch(api, {signal: AbortSignal.timeout(12000)});
  if (!res.ok) return Response.json({ error: 'upstream error' }, { status: 502 });
  const data = (await res.json()) as {
    hourly?: Record<string, (string | number | null)[]>;
    elevation?: number;
    current: { time: string; temperature_2m: number; wind_speed_10m: number; snowfall: number };
  };
  return Response.json(
    {
      hourly: data.hourly, elevation: data.elevation, retrievedAt: new Date().toISOString(),
      temperatureC: data.current.temperature_2m,
      windKmh: data.current.wind_speed_10m,
      snowfallCm: data.current.snowfall,
      observedAt: data.current.time,
    },
    { headers: { 'Cache-Control': 'public, max-age=600' } },
  );
  } catch { return Response.json({error:'Forecast unavailable'}, {status:502}); }
};

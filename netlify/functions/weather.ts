// GET /api/weather?lat=..&lon=..  -> current conditions from Open-Meteo (no API key needed).
// TODO (TODO.md): verify Open-Meteo terms/attribution and add caching.
export default async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return Response.json({ error: 'lat and lon are required' }, { status: 400 });
  }
  const api = new URL('https://api.open-meteo.com/v1/forecast');
  api.searchParams.set('latitude', String(lat));
  api.searchParams.set('longitude', String(lon));
  api.searchParams.set('current', 'temperature_2m,wind_speed_10m,snowfall');
  const res = await fetch(api);
  if (!res.ok) return Response.json({ error: 'upstream error' }, { status: 502 });
  const data = (await res.json()) as {
    current: { time: string; temperature_2m: number; wind_speed_10m: number; snowfall: number };
  };
  return Response.json(
    {
      temperatureC: data.current.temperature_2m,
      windKmh: data.current.wind_speed_10m,
      snowfallCm: data.current.snowfall,
      observedAt: data.current.time,
    },
    { headers: { 'Cache-Control': 'public, max-age=600' } },
  );
};

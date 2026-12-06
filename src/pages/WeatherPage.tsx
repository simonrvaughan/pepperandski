import { useEffect, useState } from 'react';
import Card from '../components/Card';
import { weatherLocations } from '../data';
import { getWeather, type WeatherNow } from '../services/weather';

const LINKS = [
  ['Open-Meteo', 'https://open-meteo.com/'],
  ['Météo-France', 'https://meteofrance.com/'],
  ['Snow-Forecast', 'https://www.snow-forecast.com/'],
  ['Les 3 Vallées (official)', 'https://www.les3vallees.com/'],
] as const;

function WeatherCard({ id }: { id: string }) {
  const loc = weatherLocations.find((w) => w.id === id)!;
  const [weather, setWeather] = useState<WeatherNow | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getWeather(loc.location).then(setWeather).catch((e: Error) => setError(e.message));
  }, [loc]);

  return (
    <Card title={`${loc.label}${loc.altitudeM ? ` · ~${loc.altitudeM.toLocaleString('en-GB')} m` : ''}`} item={loc}>
      {!loc.location && <p className="muted small">Coordinates not set yet, so no forecast.</p>}
      {weather && (
        <p>
          {weather.temperatureC} °C · wind {weather.windKmh} km/h · new snow {weather.snowfallCm} cm
          <span className="muted small block">Model value for {weather.observedAt} (Open-Meteo). Not an observation.</span>
        </p>
      )}
      {error && <p className="error">{error}</p>}
    </Card>
  );
}

export default function WeatherPage() {
  return (
    <section>
      <h1>Mountain weather</h1>
      <p className="notice">
        The full weather dashboard (hourly and multi-day forecasts by sector and altitude, wind, visibility, freezing
        level, sunshine) is Phase 2. Until then, use the official sources below.
      </p>
      <div className="link-row">
        {LINKS.map(([label, url]) => (
          <a key={url} className="button" href={url} target="_blank" rel="noreferrer">
            {label}
          </a>
        ))}
      </div>
      <h2>Forecast locations</h2>
      <p className="muted small">Altitudes are approximate, from the project brief. Times will be shown in French local time.</p>
      <div className="cards">
        {weatherLocations.map((w) => (
          <WeatherCard key={w.id} id={w.id} />
        ))}
      </div>
    </section>
  );
}

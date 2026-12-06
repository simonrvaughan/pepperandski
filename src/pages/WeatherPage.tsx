import { useEffect, useState } from 'react';
import Card from '../components/Card';
import { weatherLocations } from '../data';
import { getWeather, type WeatherNow } from '../services/weather';
import { getLiftStatus, type LiftStatusResponse } from '../services/liftStatus';

function WeatherCard({ id }: { id: string }) {
  const loc = weatherLocations.find((w) => w.id === id)!;
  const [weather, setWeather] = useState<WeatherNow | null>(null);
  const [lifts, setLifts] = useState<LiftStatusResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getWeather(loc.location).then(setWeather).catch((e: Error) => setError(e.message));
    getLiftStatus(loc.resortId).then(setLifts).catch(() => setLifts(null));
  }, [loc]);

  return (
    <Card title={loc.label} item={loc}>
      {!loc.location && <p>No coordinates yet, so no weather.</p>}
      {weather && <p>{weather.temperatureC} °C · wind {weather.windKmh} km/h · new snow {weather.snowfallCm} cm</p>}
      {error && <p className="error">{error}</p>}
      <p>Lifts: {lifts?.live ? `${lifts.lifts.filter((l) => l.state === 'open').length} open` : 'live status not connected yet'}</p>
    </Card>
  );
}

export default function WeatherPage() {
  return (
    <section>
      <h1>Weather and lift status</h1>
      {weatherLocations.map((w) => <WeatherCard key={w.id} id={w.id} />)}
    </section>
  );
}

import { useState } from 'react';
import Card from '../components/Card';
import { restaurants, skiRoutes } from '../data';
import { findRoutesToRestaurant, type Difficulty } from '../services/routePlanner';

export default function RoutePlannerPage() {
  const [restaurantId, setRestaurantId] = useState(restaurants[0]?.id ?? '');
  const [level, setLevel] = useState<Difficulty>('blue');
  const results = findRoutesToRestaurant(skiRoutes, restaurantId, level);

  return (
    <section>
      <h1>Route planner</h1>
      <label>
        Restaurant{' '}
        <select value={restaurantId} onChange={(e) => setRestaurantId(e.target.value)}>
          {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </label>{' '}
      <label>
        Hardest run I'll ski{' '}
        <select value={level} onChange={(e) => setLevel(e.target.value as Difficulty)}>
          {(['green', 'blue', 'red', 'black'] as const).map((d) => <option key={d}>{d}</option>)}
        </select>
      </label>
      {results.length === 0 && <p>No routes found at this level.</p>}
      {results.map((r) => (
        <Card key={r.id} title={r.name} item={r}>
          <ol>{r.legs.map((leg, i) => <li key={i}>{leg.type}: {leg.name}</li>)}</ol>
        </Card>
      ))}
    </section>
  );
}

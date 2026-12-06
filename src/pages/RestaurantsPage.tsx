import { useState } from 'react';
import { Link } from 'react-router-dom';
import { displayName, restaurants } from '../data';
import { useUserData } from '../state/userData';
import NumberBadge from '../components/NumberBadge';
import RestaurantActions from '../components/RestaurantActions';

type Filter = 'all' | 'favourites' | 'to-visit' | 'visited';

export default function RestaurantsPage() {
  const data = useUserData();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');

  const shown = restaurants.filter((r) => {
    const mine = data.restaurants[r.id] ?? {};
    if (filter === 'favourites' && !mine.favourite) return false;
    if (filter === 'visited' && !mine.visited) return false;
    if (filter === 'to-visit' && mine.visited) return false;
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return [r.name, r.nickname ?? '', r.area, r.sector?.value ?? ''].join(' ').toLowerCase().includes(needle);
  });

  return (
    <section>
      <h1>Restaurants</h1>
      <p className="muted">Numbers match the markers on the piste map.</p>
      <div className="toolbar">
        <input type="search" placeholder="Search by name, nickname or area" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search restaurants" />
        <div className="segmented" role="group" aria-label="Filter">
          {(
            [
              ['all', 'All'],
              ['favourites', 'Favourites'],
              ['to-visit', 'To visit'],
              ['visited', 'Visited'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" className={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 && <p>No restaurants match.</p>}
      <div className="cards">
        {shown.map((r) => (
          <article key={r.id} className={`card restaurant-card${r.nickname === 'Eagle Nest' ? ' eagle' : ''}`}>
            <Link to={`/restaurants/${r.id}`} className="restaurant-card-head">
              <NumberBadge r={r} />
              <span>
                <strong>{displayName(r, false)}</strong>
                <span className="muted small block">
                  {r.area}
                  {r.altitudeM ? ` · ${r.altitudeM.value.toLocaleString('en-GB')} m` : ''}
                </span>
              </span>
            </Link>
            {r.sector && <p className="small">{r.sector.value}</p>}
            {data.restaurants[r.id]?.rating ? <p className="small">Our rating: {'★'.repeat(data.restaurants[r.id]!.rating!)}</p> : null}
            <RestaurantActions id={r.id} compact />
          </article>
        ))}
      </div>
    </section>
  );
}

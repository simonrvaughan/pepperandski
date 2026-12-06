import { Link, useParams } from 'react-router-dom';
import { displayName, getRestaurant, pisteMap } from '../data';
import { updateRestaurant, useUserData } from '../state/userData';
import type { Difficulty, LatLon } from '../types';
import FactRow from '../components/FactRow';
import NumberBadge from '../components/NumberBadge';
import PhotoPlaceholder from '../components/PhotoPlaceholder';
import RestaurantActions from '../components/RestaurantActions';
import NotFoundPage from './NotFoundPage';

const link = (url: string) => (
  <a href={url} target="_blank" rel="noreferrer">
    {url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').slice(0, 60)}
  </a>
);

export default function RestaurantPage() {
  const { id } = useParams();
  const r = getRestaurant(id);
  const data = useUserData();
  if (!r) return <NotFoundPage />;
  const mine = data.restaurants[r.id] ?? {};
  const pos = data.mapPositions[r.id] ?? r.mapPosition;
  const s = r.sources;

  return (
    <section className="restaurant-page">
      <p>
        <Link to="/restaurants">← All restaurants</Link>
      </p>
      <PhotoPlaceholder r={r} />
      <h1 className="restaurant-title">
        <NumberBadge r={r} size="lg" /> {displayName(r, false)}
      </h1>
      {r.nickname && (
        <p className="muted">
          Official name: <strong>{r.name}</strong> (use this when booking). Family nickname: {r.nickname}.
        </p>
      )}
      <p className="muted">
        {r.area} · Priority: {r.priority ? `#${r.priority}` : 'not set'}
      </p>
      <RestaurantActions id={r.id} />

      <div className="notice">
        Researched {r.lastChecked ?? 'never'} from the sources below. Not yet verified in person.
        {r.notes.map((n) => (
          <p key={n}>{n}</p>
        ))}
      </div>

      <h2>About</h2>
      <dl className="facts">
        <FactRow label="Description" fact={r.description} sources={s} />
        <FactRow label="Resort and sector" fact={r.sector} sources={s} />
        <FactRow label="Altitude" fact={r.altitudeM} sources={s} render={(v: number) => `${v.toLocaleString('en-GB')} m`} />
        <FactRow label="GPS" fact={r.gps} sources={s} render={(v: LatLon) => `${v.lat.toFixed(5)}, ${v.lon.toFixed(5)}`} />
        <div className="fact">
          <dt>Piste map position</dt>
          <dd>
            {pos ? (
              <>
                <Link to={`/map?r=${r.id}`}>Show on map</Link>{' '}
                {!pisteMap.image && <span className="fact-badge unverified">Placeholder map</span>}
              </>
            ) : (
              <span className="fact-missing">Not yet positioned (needs the official piste map)</span>
            )}
          </dd>
        </div>
      </dl>

      <h2>Getting there on skis</h2>
      <p className="warning">
        Nothing here is a verified route. Check the official piste map and lift status before setting off.
      </p>
      <dl className="facts">
        <FactRow label="Nearest lift" fact={r.nearestLift} sources={s} />
        <FactRow label="Nearest pistes" fact={r.nearestPistes} sources={s} />
        <FactRow
          label="Piste difficulty"
          fact={r.pisteDifficulty}
          sources={s}
          render={(v: Difficulty) => <span className={`difficulty ${v}`}>{v}</span>}
        />
        <FactRow label="Ski access" fact={r.skiAccess} sources={s} />
        <div className="fact">
          <dt>Research reference</dt>
          <dd>
            {r.accessReference ?? '—'} <span className="fact-badge unverified">From the brief</span>
          </dd>
        </div>
        <FactRow label="Route from Les Menuires" fact={r.routeFromLesMenuires} sources={s} />
        <FactRow label="Return to Les Menuires" fact={r.returnRoute} sources={s} />
        <FactRow label="Alternative routes" fact={r.alternativeRoutes} sources={s} />
      </dl>

      <h2>Contact and booking</h2>
      <dl className="facts">
        <FactRow label="Website" fact={r.website} sources={s} render={link} />
        <FactRow
          label="Telephone"
          fact={r.phone}
          sources={s}
          render={(v: string) => <a href={`tel:${v.replace(/\s/g, '')}`}>{v}</a>}
        />
        <FactRow label="Email" fact={r.email} sources={s} render={(v: string) => <a href={`mailto:${v}`}>{v}</a>} />
        <FactRow label="Reservations" fact={r.reservationUrl} sources={s} render={(v: string) => <a href={v} target="_blank" rel="noreferrer">Book online</a>} />
      </dl>

      <h2>Menu and opening</h2>
      <dl className="facts">
        <FactRow label="Menu" fact={r.menuUrl} sources={s} render={(v: string) => <a href={v} target="_blank" rel="noreferrer">Open menu</a>} />
        <FactRow label="Menu prices" fact={r.menuPrices} sources={s} />
        <FactRow label="Estimated cost" fact={r.estimatedCost} sources={s} />
        <FactRow label="Opening hours" fact={r.openingHours} sources={s} />
      </dl>

      <h2>Seating and weather</h2>
      <dl className="facts">
        <FactRow label="Indoor seating" fact={r.indoorSeating} sources={s} />
        <FactRow label="Outdoor terrace" fact={r.terrace} sources={s} />
        <FactRow label="Terrace orientation" fact={r.terraceOrientation} sources={s} />
        <div className="fact">
          <dt>Sunny or poor-weather day?</dt>
          <dd className="fact-missing">Weather suitability scoring arrives in Phase 2.</dd>
        </div>
      </dl>

      <h2>Our notes</h2>
      <div className="mine">
        <label>
          Our rating
          <span className="stars" role="radiogroup" aria-label="Our rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={mine.rating === n}
                aria-label={`${n} star${n > 1 ? 's' : ''}`}
                className={(mine.rating ?? 0) >= n ? 'on' : ''}
                onClick={() => updateRestaurant(r.id, { rating: mine.rating === n ? undefined : n })}
              >
                ★
              </button>
            ))}
          </span>
        </label>
        <label>
          Visited on
          <input type="date" value={mine.visitedOn ?? ''} onChange={(e) => updateRestaurant(r.id, { visitedOn: e.target.value || undefined, visited: e.target.value ? true : mine.visited })} />
        </label>
        <label>
          We spent (€)
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={mine.spendEur ?? ''}
            onChange={(e) => updateRestaurant(r.id, { spendEur: e.target.value === '' ? undefined : Number(e.target.value) })}
          />
        </label>
        <label className="wide">
          Notes
          <textarea rows={4} value={mine.notes ?? ''} onChange={(e) => updateRestaurant(r.id, { notes: e.target.value })} placeholder="What we ate, who to ask for, the best table…" />
        </label>
        <p className="muted small wide">Saved on this device only. Photo uploads are planned for a later phase.</p>
      </div>

      <h2>Sources</h2>
      <ul className="sources">
        {Object.entries(s).map(([k, url]) => (
          <li key={k}>
            <a href={url} target="_blank" rel="noreferrer">
              {url}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

import { Link } from 'react-router-dom';
import { displayName, getRestaurant, holiday, places } from '../data';
import { formatDate } from '../services/holiday';
import { toggleShortlist, updateSettings, useUserData, type StartPoint } from '../state/userData';
import NumberBadge from '../components/NumberBadge';

export default function PlanMyDayPage() {
  const data = useUserData();
  const shortlist = data.shortlist.map((id) => getRestaurant(id)).filter((r) => !!r);
  const startPoints = places.filter((p) => p.kind === 'hotel' || p.kind === 'start-point');

  return (
    <section>
      <h1>Plan my day</h1>
      <p className="notice">
        No fixed itinerary, on purpose. Closer to the holiday ({formatDate(holiday.skiFrom, { day: 'numeric', month: 'short' })}–
        {formatDate(holiday.skiTo, { day: 'numeric', month: 'short', year: 'numeric' })}), this page will suggest days and
        routes from the forecast, live lift status and your priorities. You'll approve a plan before it is saved.
      </p>

      <h2>Starting point</h2>
      <div className="segmented" role="group" aria-label="Starting point">
        {startPoints.map((p) => (
          <button
            key={p.id}
            type="button"
            className={data.settings.startPoint === p.id ? 'on' : ''}
            aria-pressed={data.settings.startPoint === p.id}
            onClick={() => updateSettings({ startPoint: p.id as StartPoint })}
          >
            {p.kind === 'hotel' ? '🏨 ' : ''}
            {p.name}
          </button>
        ))}
      </div>

      <h2>Shortlist</h2>
      {shortlist.length === 0 ? (
        <p>
          Nothing shortlisted yet. Use <strong>+ Day plan</strong> on a <Link to="/restaurants">restaurant</Link> or on the{' '}
          <Link to="/map">map</Link>.
        </p>
      ) : (
        <ul className="plain-list">
          {shortlist.map((r) => (
            <li key={r.id} className="list-row">
              <Link to={`/restaurants/${r.id}`}>
                <NumberBadge r={r} size="sm" /> {displayName(r, false)}
              </Link>
              <button type="button" onClick={() => toggleShortlist(r.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <h2>Coming next</h2>
      <ul>
        <li>Phase 2: forecasts by sector and altitude, and a 0–100 weather suitability score for each restaurant.</li>
        <li>Phase 3: verified ski routes (lifts, pistes, return route, last-lift times), with a no-black-runs option.</li>
        <li>Phase 4: "Recommend the best day to visit this restaurant", starting with Eagle Nest.</li>
      </ul>
    </section>
  );
}

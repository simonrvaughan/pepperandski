import { Link } from 'react-router-dom';
import { displayName, holiday, restaurants } from '../data';
import { formatDate, holidayPhase } from '../services/holiday';
import { useUserData } from '../state/userData';
import NumberBadge from '../components/NumberBadge';
import RestaurantActions from '../components/RestaurantActions';

export default function HomePage() {
  const data = useUserData();
  const phase = holidayPhase(holiday.arrive, holiday.depart);
  const eagle = restaurants.find((r) => r.nickname === 'Eagle Nest');
  const visited = restaurants.filter((r) => data.restaurants[r.id]?.visited).length;

  return (
    <section>
      <div className="hero">
        <div className="hero-text">
          <p className="eyebrow">Les Trois Vallées · {formatDate(holiday.arrive, { day: 'numeric', month: 'long' })}–{formatDate(holiday.depart, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <h1>Ski · Eat · Explore</h1>
          <p className="hero-sub">
            {phase.kind === 'before' && (
              <>
                <strong>{phase.days}</strong> {phase.days === 1 ? 'day' : 'days'} until Les Menuires
              </>
            )}
            {phase.kind === 'during' && (
              <>
                Holiday day <strong>{phase.day}</strong> of {phase.of}
              </>
            )}
            {phase.kind === 'after' && <>Holiday complete. Hope it was a good one.</>}
          </p>
          <div className="hero-actions">
            <Link className="button primary" to="/map">
              Open the piste map
            </Link>
            <Link className="button ghost" to="/restaurants">
              11 restaurants
            </Link>
          </div>
        </div>
      </div>

      {eagle && (
        <article className="eagle-card">
          <div className="eagle-card-head">
            <NumberBadge r={eagle} size="lg" />
            <div>
              <p className="eyebrow">Family favourite · priority 1</p>
              <h2>{displayName(eagle, false)}</h2>
              <p className="muted">
                {eagle.area} · {eagle.sector?.value}
                {eagle.altitudeM ? ` · ${eagle.altitudeM.value.toLocaleString('en-GB')} m` : ''}
              </p>
            </div>
          </div>
          <p>
            Our number-one restaurant. Closer to the holiday, PepperandSki will look for the best weather window to get
            there.
          </p>
          <RestaurantActions id={eagle.id} />
          <div className="panel-links">
            <Link className="button" to={`/restaurants/${eagle.id}`}>
              Details
            </Link>
            <Link className="button" to={`/map?r=${eagle.id}`}>
              Show on map
            </Link>
          </div>
        </article>
      )}

      <div className="tiles">
        <Link to="/holiday" className="tile">
          <span className="tile-num">
            {visited}/{restaurants.length}
          </span>
          <span>restaurants explored</span>
        </Link>
        <Link to="/plan" className="tile">
          <span className="tile-num">{data.shortlist.length}</span>
          <span>on the day-plan shortlist</span>
        </Link>
        <Link to="/weather" className="tile">
          <span className="tile-num">⛅</span>
          <span>Mountain weather</span>
        </Link>
        <Link to="/webcams" className="tile">
          <span className="tile-num">📷</span>
          <span>Webcams</span>
        </Link>
      </div>

      <p className="muted small">
        No fixed itinerary yet, by design. Restaurants and routes will be chosen closer to the holiday using real forecasts
        and live lift status.
      </p>
    </section>
  );
}

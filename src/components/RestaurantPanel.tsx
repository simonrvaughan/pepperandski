import { Link } from 'react-router-dom';
import type { Restaurant } from '../types';
import { displayName } from '../data';
import NumberBadge from './NumberBadge';
import RestaurantActions from './RestaurantActions';
import { FactBadge } from './FactRow';
import PhotoPlaceholder from './PhotoPlaceholder';

/** Information panel opened from a map marker. */
export default function RestaurantPanel({ r, onClose }: { r: Restaurant; onClose: () => void }) {
  return (
    <aside className="panel" aria-label={`${r.name} details`}>
      <button type="button" className="panel-close" onClick={onClose} aria-label="Close">
        ✕
      </button>
      <PhotoPlaceholder r={r} />
      <h2 className="panel-title">
        <NumberBadge r={r} /> {displayName(r, false)}
      </h2>
      <p className="muted">
        {r.area}
        {r.altitudeM ? ` · ${r.altitudeM.value.toLocaleString('en-GB')} m` : ''}
      </p>
      {r.description ? <p>{r.description.value}</p> : <p className="fact-missing">No verified description yet.</p>}

      <dl className="panel-facts">
        <dt>Opening</dt>
        <dd>
          {r.openingHours ? (
            <>
              {r.openingHours.value} <FactBadge fact={r.openingHours} />
            </>
          ) : (
            'Not yet known'
          )}
          <div className="muted small">Live open/closed status is not available yet.</div>
        </dd>
        <dt>Weather</dt>
        <dd className="muted">Sector forecasts arrive in Phase 2.</dd>
        <dt>Ski access</dt>
        <dd>
          {r.skiAccess ? (
            <>
              {r.skiAccess.value} <FactBadge fact={r.skiAccess} />
            </>
          ) : (
            <>Research reference: {r.accessReference ?? 'none'} <span className="fact-badge unverified">Unverified</span></>
          )}
          <div className="muted small">Use Navigate to here for a route over the mapped ski network.</div>
        </dd>
        <dt>Menu</dt>
        <dd>
          {r.menuUrl ? (
            <a href={r.menuUrl.value} target="_blank" rel="noreferrer">
              Open menu
            </a>
          ) : (
            'No menu found yet'
          )}
        </dd>
      </dl>

      <div className="link-row">
        <Link className="button primary big" to={`/navigate?destination=${encodeURIComponent(r.id)}&start=1`}>🧭 Navigate to here</Link>
        <Link className="button" to={`/navigate?destination=hotel&from=${encodeURIComponent(r.id)}&start=1`}>🏨 Return to hotel from here</Link>
      </div>
      <RestaurantActions id={r.id} />
      <div className="panel-links">
        {r.reservationUrl ? (
          <a className="button primary" href={r.reservationUrl.value} target="_blank" rel="noreferrer">
            Reserve
          </a>
        ) : r.phone ? (
          <a className="button primary" href={`tel:${r.phone.value.replace(/\s/g, '')}`}>
            Call to reserve
          </a>
        ) : null}
        <Link className="button" to={`/restaurants/${r.id}`}>
          Full details
        </Link>
      </div>
    </aside>
  );
}

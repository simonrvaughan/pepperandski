import { Link } from 'react-router-dom';
import { displayName, holiday, restaurants } from '../data';
import { formatDate, holidayPhase } from '../services/holiday';
import { setUserData, useUserData } from '../state/userData';
import NumberBadge from '../components/NumberBadge';

export default function MyHolidayPage() {
  const data = useUserData();
  const phase = holidayPhase(holiday.arrive, holiday.depart);
  const mine = (id: string) => data.restaurants[id] ?? {};
  const visited = restaurants.filter((r) => mine(r.id).visited);
  const favourites = restaurants.filter((r) => mine(r.id).favourite);
  const spend = restaurants.reduce((sum, r) => sum + (mine(r.id).spendEur ?? 0), 0);

  return (
    <section>
      <h1>My holiday</h1>
      <div className="tiles">
        <div className="tile">
          <span className="tile-num">{phase.kind === 'before' ? phase.days : phase.kind === 'during' ? `Day ${phase.day}` : '✓'}</span>
          <span>{phase.kind === 'before' ? 'days to go' : phase.kind === 'during' ? `of ${phase.of}` : 'holiday complete'}</span>
        </div>
        <div className="tile">
          <span className="tile-num">
            {visited.length}/{restaurants.length}
          </span>
          <span>restaurants explored</span>
        </div>
        <div className="tile">
          <span className="tile-num">{favourites.length}</span>
          <span>favourites</span>
        </div>
        <div className="tile">
          <span className="tile-num">€{spend.toLocaleString('en-GB', { maximumFractionDigits: 0 })}</span>
          <span>restaurant spending</span>
        </div>
      </div>

      <h2>The trip</h2>
      <dl className="facts">
        <div className="fact"><dt>Guests</dt><dd>{holiday.guests.join(' and ')}</dd></div>
        <div className="fact"><dt>Resort</dt><dd>{holiday.resort}</dd></div>
        <div className="fact">
          <dt>Accommodation</dt>
          <dd>
            {holiday.accommodation} ({holiday.board})
            {holiday.accommodationPhone && (
              <>
                {' · '}
                <a href={`tel:${holiday.accommodationPhone.replace(/\s/g, '')}`}>{holiday.accommodationPhone}</a>
              </>
            )}
          </dd>
        </div>
        <div className="fact"><dt>Holiday</dt><dd>{formatDate(holiday.arrive)} – {formatDate(holiday.depart)}</dd></div>
        <div className="fact"><dt>Skiing</dt><dd>{formatDate(holiday.skiFrom)} – {formatDate(holiday.skiTo)}</dd></div>
        <div className="fact"><dt>Ski pass</dt><dd>{holiday.skiPass}</dd></div>
        <div className="fact"><dt>Preferred areas</dt><dd>{holiday.preferredAreas.join(', ')}</dd></div>
        <div className="fact"><dt>Not this time</dt><dd>{holiday.excludedAreas.join(', ')}</dd></div>
      </dl>

      <h2>11 restaurants to explore</h2>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={restaurants.length} aria-valuenow={visited.length}>
        <span style={{ width: `${(visited.length / restaurants.length) * 100}%` }} />
      </div>
      <ul className="challenge">
        {restaurants.map((r) => {
          const m = mine(r.id);
          return (
            <li key={r.id} className={m.visited ? 'done' : ''}>
              <Link to={`/restaurants/${r.id}`}>
                <NumberBadge r={r} size="sm" /> {displayName(r, false)}
              </Link>
              <span className="small muted">
                {m.visited ? `✓ ${m.visitedOn ?? 'visited'}` : 'to explore'}
                {m.rating ? ` · ${'★'.repeat(m.rating)}` : ''}
                {m.favourite ? ' · favourite' : ''}
              </span>
            </li>
          );
        })}
      </ul>

      <h2>Daily plans and weather outlook</h2>
      <p className="muted">
        Saved day plans and the weather outlook appear here once Phases 2–4 are built. See <Link to="/plan">Plan my day</Link>.
      </p>

      <h2>Notes</h2>
      <textarea
        className="notes"
        rows={6}
        value={data.holidayNotes}
        onChange={(e) => {
          const v = e.target.value;
          setUserData((s) => ({ ...s, holidayNotes: v }));
        }}
        placeholder="Ski hire, lessons, things to remember…"
        aria-label="Holiday notes"
      />
      <p className="muted small">Saved on this device only.</p>
    </section>
  );
}

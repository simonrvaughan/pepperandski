import { toggleFavourite, toggleShortlist, toggleVisited, useUserData } from '../state/userData';

/** Large toggle buttons: favourite, visited, add to day plan. */
export default function RestaurantActions({ id, compact = false }: { id: string; compact?: boolean }) {
  const data = useUserData();
  const mine = data.restaurants[id] ?? {};
  const planned = data.shortlist.includes(id);
  return (
    <div className={`actions${compact ? ' compact' : ''}`}>
      <button type="button" className={`toggle${mine.favourite ? ' on' : ''}`} aria-pressed={!!mine.favourite} onClick={() => toggleFavourite(id)}>
        {mine.favourite ? '★ Favourite' : '☆ Favourite'}
      </button>
      <button type="button" className={`toggle${mine.visited ? ' on' : ''}`} aria-pressed={!!mine.visited} onClick={() => toggleVisited(id)}>
        {mine.visited ? '✓ Visited' : 'Mark visited'}
      </button>
      <button type="button" className={`toggle${planned ? ' on' : ''}`} aria-pressed={planned} onClick={() => toggleShortlist(id)}>
        {planned ? '✓ In day plan' : '+ Day plan'}
      </button>
    </div>
  );
}

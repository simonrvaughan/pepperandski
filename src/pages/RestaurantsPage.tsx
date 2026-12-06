import Card from '../components/Card';
import { restaurants, resorts } from '../data';

export default function RestaurantsPage() {
  return (
    <section>
      <h1>Restaurants</h1>
      {restaurants.map((r) => (
        <Card key={r.id} title={r.name} item={r}>
          <p>
            {resorts.find((x) => x.id === r.resortId)?.name ?? r.resortId} · {r.setting}
            {r.nearestPiste ? ` · near ${r.nearestPiste}` : ''}
          </p>
          {r.menuFile && <a href={`/menus/${r.menuFile}`}>Menu</a>}
        </Card>
      ))}
    </section>
  );
}

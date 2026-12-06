import Card from '../components/Card';
import { skiRoutes } from '../data';

export default function RoutesPage() {
  return (
    <section>
      <h1>Ski routes</h1>
      {skiRoutes.map((r) => (
        <Card key={r.id} title={r.name} item={r}>
          <p className={`difficulty ${r.difficulty}`}>{r.difficulty}</p>
          <ol>
            {r.legs.map((leg, i) => (
              <li key={i}>{leg.type === 'lift' ? 'Lift' : 'Piste'}: {leg.name}</li>
            ))}
          </ol>
        </Card>
      ))}
    </section>
  );
}

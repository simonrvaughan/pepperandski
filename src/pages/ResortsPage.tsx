import Card from '../components/Card';
import { resorts } from '../data';

export default function ResortsPage() {
  return (
    <section>
      <h1>Resorts</h1>
      {resorts.map((r) => (
        <Card key={r.id} title={r.name} item={r}>
          <p>{r.country}{r.baseAltitudeM && r.topAltitudeM ? ` · ${r.baseAltitudeM}–${r.topAltitudeM} m` : ''}</p>
        </Card>
      ))}
    </section>
  );
}

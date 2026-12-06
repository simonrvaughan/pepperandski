import Card from '../components/Card';
import { webcams } from '../data';

export default function WebcamsPage() {
  return (
    <section>
      <h1>Webcams</h1>
      {webcams.map((w) => (
        <Card key={w.id} title={w.label} item={w}>
          {w.imageUrl ? <img src={w.imageUrl} alt={w.label} loading="lazy" /> : <p>No webcam image yet.</p>}
          {w.pageUrl && <a href={w.pageUrl} target="_blank" rel="noreferrer">Open webcam page</a>}
        </Card>
      ))}
    </section>
  );
}

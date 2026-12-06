import Card from '../components/Card';
import { webcams } from '../data';

export default function WebcamsPage() {
  return (
    <section>
      <h1>Webcams</h1>
      <p className="notice">
        View official resort cameras on the provider website, where available capture times are displayed:{' '}
        <a href="https://lesmenuires.com/" target="_blank" rel="noreferrer">Les Menuires</a>,{' '}
        <a href="https://www.valthorens.com/" target="_blank" rel="noreferrer">Val Thorens</a>,{' '}
        <a href="https://www.meribel.net/" target="_blank" rel="noreferrer">Méribel</a>,{' '}
        <a href="https://st-martin-belleville.com/" target="_blank" rel="noreferrer">Saint-Martin</a>.
      </p>
      <p><a className="button" href="https://www.les3vallees.com/en/live/webcams" target="_blank" rel="noreferrer">All Three Valleys webcams</a> <a className="button" href="https://www.les3vallees.com/en/live/webcams/les-menuires" target="_blank" rel="noreferrer">Les Menuires and La Masse webcams</a></p>
      <div className="cards">
        {webcams.map((w) => (
          <Card key={w.id} title={w.label} item={w}>
            {w.imageUrl ? <img src={w.imageUrl} alt={w.label} loading="lazy" /> : <p className="muted small">No official webcam added yet.</p>}
            {w.pageUrl && (
              <a href={w.pageUrl} target="_blank" rel="noreferrer">
                Open webcam page
              </a>
            )}
          </Card>
        ))}
      </div>
    </section>
  );
}

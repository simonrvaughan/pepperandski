import type { Restaurant } from '../types';

/** The numbered (or eagle) badge used for a restaurant everywhere, matching its map marker. */
export default function NumberBadge({ r, size = 'md' }: { r: Restaurant; size?: 'sm' | 'md' | 'lg' }) {
  const eagle = r.nickname === 'Eagle Nest';
  return (
    <span className={`num-badge ${size}${eagle ? ' eagle' : ''}`} aria-label={`Restaurant ${r.number}`}>
      {eagle ? '🦅' : r.number}
    </span>
  );
}

import type { Restaurant } from '../types';

/**
 * Restaurant photo, or an illustrated placeholder with a link to the official
 * gallery. We only store photos we have the right to use (AGENTS.md).
 */
export default function PhotoPlaceholder({ r }: { r: Restaurant }) {
  if (r.photos.length > 0) {
    return <img className="photo" src={`/restaurants/${r.photos[0]}`} alt={r.name} loading="lazy" />;
  }
  return (
    <div className={`photo placeholder${r.nickname === 'Eagle Nest' ? ' eagle' : ''}`}>
      <svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0 120 L70 40 L110 80 L170 20 L230 75 L270 45 L320 90 L320 120 Z" fill="currentColor" opacity="0.35" />
        <path d="M0 120 L50 85 L120 105 L190 70 L260 100 L320 80 L320 120 Z" fill="currentColor" opacity="0.6" />
      </svg>
      <span>
        No photo yet
        {r.photoGalleryUrl && (
          <>
            {' · '}
            <a href={r.photoGalleryUrl} target="_blank" rel="noreferrer">
              See the restaurant's photos
            </a>
          </>
        )}
      </span>
    </div>
  );
}

import type { Provenance } from '../types';

/** Every data-driven card shows this so unverified data is always visible as such. */
export default function VerifiedBadge({ item }: { item: Provenance }) {
  return item.verified ? (
    <span className="badge ok" title={item.source ?? undefined}>
      Verified {item.lastChecked ?? ''}
    </span>
  ) : (
    <span className="badge warn">Unverified placeholder</span>
  );
}

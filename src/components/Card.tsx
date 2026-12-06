import type { ReactNode } from 'react';
import type { Provenance } from '../types';
import VerifiedBadge from './VerifiedBadge';

export default function Card({ title, item, children }: { title: string; item: Provenance; children?: ReactNode }) {
  return (
    <article className="card">
      <h3>
        {title} <VerifiedBadge item={item} />
      </h3>
      {children}
    </article>
  );
}

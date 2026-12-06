import type { ReactNode } from 'react';
import type { Fact } from '../types';

const LABEL: Record<Fact<unknown>['status'], string> = {
  official: 'Official source',
  unverified: 'Unverified',
  conflict: 'Sources disagree',
};

export function FactBadge({ fact }: { fact: Fact<unknown> }) {
  return <span className={`fact-badge ${fact.status}`}>{LABEL[fact.status]}</span>;
}

/**
 * One labelled fact with its trust level, source link and caveat.
 * A null fact renders as "Not yet known" rather than being hidden.
 */
export default function FactRow<T>({
  label,
  fact,
  sources,
  render,
}: {
  label: string;
  fact: Fact<T> | null;
  sources: Record<string, string>;
  render?: (v: T) => ReactNode;
}) {
  const src = fact?.source ? sources[fact.source] : undefined;
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>
        {fact ? (
          <>
            <span className="fact-value">{render ? render(fact.value) : String(fact.value)}</span>{' '}
            <FactBadge fact={fact} />
            {fact.note && <span className="fact-note">{fact.note}</span>}
            {src && (
              <a className="fact-source" href={src} target="_blank" rel="noreferrer">
                Source
              </a>
            )}
          </>
        ) : (
          <span className="fact-missing">Not yet known</span>
        )}
      </dd>
    </div>
  );
}

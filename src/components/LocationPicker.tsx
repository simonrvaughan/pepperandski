import { useId, useMemo, useState } from 'react';
import { searchLocations, type LocationOption } from '../services/locations';

/** Searchable location field with a result list (no free-text guessing). */
export default function LocationPicker({
  label, value, index, onChange, placeholder, extraButtons,
}: {
  label: string;
  value: LocationOption | null;
  index: LocationOption[];
  onChange: (o: LocationOption | null) => void;
  placeholder?: string;
  extraButtons?: React.ReactNode;
}) {
  const id = useId();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const results = useMemo(() => (open ? searchLocations(index, q, 30) : []), [index, q, open]);
  return (
    <div className="loc-picker">
      <label htmlFor={id} className="loc-label">{label}</label>
      {value && !open ? (
        <div className="loc-chosen">
          <span>
            <strong>{value.label}</strong>
            <span className="muted small block">{value.detail}</span>
          </span>
          <button type="button" onClick={() => { setOpen(true); setQ(''); }}>Change</button>
        </div>
      ) : (
        <>
          <input
            id={id}
            type="search"
            value={q}
            autoComplete="off"
            placeholder={placeholder ?? 'Search villages, lifts, pistes, restaurants…'}
            onFocus={() => setOpen(true)}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          />
          {open && (
            <ul className="loc-results" role="listbox" aria-label={`${label} results`}>
              {results.map((o) => (
                <li key={o.id}>
                  <button type="button" role="option" aria-selected={value?.id === o.id} onClick={() => { onChange(o); setOpen(false); setQ(''); }}>
                    <strong>{o.label}</strong> <span className="muted small">{o.detail}</span>
                  </button>
                </li>
              ))}
              {q && !results.length && <li className="muted small">No match. Try a lift, piste or village name, or GPS coordinates such as 45.3012, 6.5401.</li>}
              {value && (
                <li><button type="button" onClick={() => setOpen(false)}>Keep {value.label}</button></li>
              )}
            </ul>
          )}
        </>
      )}
      {extraButtons && <div className="loc-extra">{extraButtons}</div>}
    </div>
  );
}

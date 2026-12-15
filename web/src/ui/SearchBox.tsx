import { useRef, useState } from 'react';
import type { Geocoder, Place } from '../geo/geocoder';
import type { Dict, Lang } from '../i18n';

interface Props {
  geocoder: Geocoder;
  lang: Lang;
  t: Dict;
  place: Place | null;
  onPick: (p: Place) => void;
  onClear: () => void;
}

type Status = 'idle' | 'loading' | 'results' | 'empty' | 'error';

/** Pretraga se šalje tek na Enter ili dugme (Nominatim ne dozvoljava autocomplete). */
export function SearchBox({ geocoder, lang, t, place, onPick, onClear }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const reqId = useRef(0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    const id = ++reqId.current;
    setStatus('loading');
    try {
      const r = await geocoder.search(query, lang);
      if (id !== reqId.current) return;
      setResults(r);
      setStatus(r.length ? 'results' : 'empty');
    } catch {
      if (id === reqId.current) setStatus('error');
    }
  }

  function pick(p: Place) {
    onPick(p);
    setQuery(p.name);
    setStatus('idle');
  }

  function clear() {
    reqId.current++;
    setQuery('');
    setResults([]);
    setStatus('idle');
    onClear();
  }

  const open = status !== 'idle';
  return (
    <div className="search">
      <form onSubmit={submit} role="search">
        <input
          type="search"
          value={query}
          placeholder={t.searchPlaceholder}
          aria-label={t.searchPlaceholder}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setStatus('idle');
            }
          }}
        />
        {(place || query) && (
          <button type="button" className="clear" onClick={clear} aria-label={t.removePin} title={t.removePin}>
            ×
          </button>
        )}
        <button type="submit" className="go" disabled={status === 'loading'}>
          {t.search}
        </button>
      </form>
      {open && (
        <div className="search-results" role="listbox" aria-label={t.pickResult}>
          {status === 'loading' && <div className="msg">{t.searching}</div>}
          {status === 'empty' && <div className="msg">{t.noResults}</div>}
          {status === 'error' && <div className="msg">{t.searchError}</div>}
          {status === 'results' && (
            <>
              <div className="msg">{t.pickResult}</div>
              {results.map((r) => (
                <button key={r.id} role="option" aria-selected={place?.id === r.id} onClick={() => pick(r)}>
                  <b>{r.name}</b>
                  <span>{r.context}</span>
                </button>
              ))}
            </>
          )}
          <div className="attr">{t.osmAttribution}</div>
        </div>
      )}
    </div>
  );
}

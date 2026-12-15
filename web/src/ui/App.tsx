import { useEffect, useMemo, useReducer, useState } from 'react';
import { NominatimGeocoder, type Place } from '../geo/geocoder';
import { geodesicKm } from '../geo/distance';
import { OsrmRouter, ROAD_MAX_AIR_KM, type RoadState } from '../geo/roadRoute';
import { loadData, type LoadedData } from '../data';
import { GlobeView } from '../globe/GlobeView';
import { dictionaries, type Lang } from '../i18n';
import {
  ALLOWED_ORIGINS,
  computeView,
  initialState,
  selectionReducer,
  type SelectionAction,
  type SelectionState,
} from '../network/selection';
import { connectionsToPlace, DEFAULT_MAX_LEGS } from '../network/routing';
import { InfoPanel } from './InfoPanel';
import { Legend } from './Legend';
import { SearchBox } from './SearchBox';

const geocoder = new NominatimGeocoder();
const roadRouter = new OsrmRouter();

export function App() {
  const [data, setData] = useState<LoadedData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lang: Lang = 'en';
  const t = dictionaries[lang];

  useEffect(() => {
    loadData().then(setData, (e: unknown) => setError(String(e)));
  }, []);

  if (error) return <div className="splash">{t.loadError}<br /><small>{error}</small></div>;
  if (!data) return <div className="splash">{t.loading}</div>;
  return <Explorer data={data} lang={lang} />;
}

function Explorer({ data, lang }: { data: LoadedData; lang: Lang }) {
  const { graph, meta, countries } = data;
  const t = dictionaries[lang];
  const [state, dispatchRaw] = useReducer(
    (s: SelectionState, a: SelectionAction) => selectionReducer(graph, s, a),
    undefined,
    () => initialState(),
  );
  const [recenterKey, setRecenterKey] = useState(0);
  // Pin je nezavisan od mreže: ostaje pri promeni linije, aerodroma i resetu mreže.
  const [place, setPlace] = useState<Place | null>(null);
  const [selectedConnection, setSelectedConnection] = useState(0);
  // Veze od izabranog polaznog aerodroma do najbližih aerodroma traženog mesta
  const placeConnections = useMemo(
    () => (place ? connectionsToPlace(graph, state.origin, place.lat, place.lon, DEFAULT_MAX_LEGS) : []),
    [graph, place, state.origin],
  );
  useEffect(() => setSelectedConnection(0), [placeConnections]);
  const view = useMemo(() => computeView(graph, state), [graph, state]);

  // Putna ruta od aerodroma (odredište izabrane linije ili najbliži aerodrom) do pina
  const roadAirport = place ? (view.activeDestination ?? placeConnections[selectedConnection]?.target.airport.id) : undefined;
  const [road, setRoad] = useState<RoadState>({ status: 'none' });
  useEffect(() => {
    const a = roadAirport ? graph.airport(roadAirport) : undefined;
    if (!place || !a) {
      setRoad({ status: 'none' });
      return;
    }
    if (geodesicKm(a.lat, a.lon, place.lat, place.lon) > ROAD_MAX_AIR_KM) {
      setRoad({ status: 'toofar', airport: a.id });
      return;
    }
    let alive = true;
    setRoad({ status: 'loading', airport: a.id });
    roadRouter.route(a.lat, a.lon, place.lat, place.lon).then(
      (r) => alive && setRoad(r.status === 'ok' ? { status: 'ok', airport: a.id, route: r.route } : { status: 'noroute', airport: a.id }),
      () => alive && setRoad({ status: 'error', airport: a.id }),
    );
    return () => {
      alive = false;
    };
  }, [graph, place, roadAirport]);

  const dispatch = (a: SelectionAction) => {
    dispatchRaw(a);
    if (a.type === 'reset') setRecenterKey((k) => k + 1);
  };

  // Esc = nazad
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dispatchRaw({ type: 'back' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app">
      <GlobeView
        graph={graph}
        view={view}
        origin={state.origin}
        countries={countries}
        t={t}
        lang={lang}
        recenterKey={recenterKey}
        place={place}
        placeConnections={placeConnections}
        selectedConnection={selectedConnection}
        road={road}
        onSelectRoute={(routeId) => dispatch({ type: 'selectRoute', routeId })}
      />

      <header className="topbar">
        <div className="brand">
          <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M6 20 Q16 2 26 14" fill="none" stroke="#ffd166" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="6" cy="20" r="2.4" fill="#ffffff" />
          </svg>
          <div>
            <h1>{t.appName}</h1>
            <p>{t.tagline}</p>
          </div>
        </div>

        <SearchBox geocoder={geocoder} lang={lang} t={t} place={place} onPick={setPlace} onClear={() => setPlace(null)} />

        <div className="controls">
          <div className="segmented" role="radiogroup" aria-label={t.origin}>
            {ALLOWED_ORIGINS.map((id) => {
              const a = graph.airport(id);
              if (!a) return null;
              return (
                <button
                  key={id}
                  role="radio"
                  aria-checked={state.origin === id}
                  className={state.origin === id ? 'on' : ''}
                  onClick={() => dispatch({ type: 'setOrigin', origin: id })}
                >
                  {a.label} <span className="code">{id}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <InfoPanel
        graph={graph}
        state={state}
        view={view}
        meta={meta}
        t={t}
        lang={lang}
        dispatch={dispatch}
        place={place}
        onRemovePlace={() => setPlace(null)}
        placeConnections={placeConnections}
        selectedConnection={selectedConnection}
        onSelectConnection={setSelectedConnection}
        road={road}
      />
      <Legend t={t} />
    </div>
  );
}

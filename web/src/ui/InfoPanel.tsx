import { useState } from 'react';
import { geodesicKm } from '../geo/distance';
import type { Place } from '../geo/geocoder';
import type { Dict, Lang } from '../i18n';
import { formatDate, formatDuration, formatKm } from '../i18n';
import { ROAD_MAX_AIR_KM, type RoadState } from '../geo/roadRoute';
import type { NetworkGraph } from '../network/graph';
import { level2Routes, type NetworkView, type SelectionAction, type SelectionState } from '../network/selection';
import { DEFAULT_MAX_LEGS, type PlaceConnection } from '../network/routing';
import type { Meta, Route } from '../network/types';

interface Props {
  graph: NetworkGraph;
  state: SelectionState;
  view: NetworkView;
  meta: Meta;
  t: Dict;
  lang: Lang;
  dispatch: (a: SelectionAction) => void;
  place: Place | null;
  onRemovePlace: () => void;
  placeConnections: PlaceConnection[];
  selectedConnection: number;
  onSelectConnection: (i: number) => void;
  road: RoadState;
}

export function InfoPanel({
  graph, state, view, meta, t, lang, dispatch, place, onRemovePlace, placeConnections, selectedConnection, onSelectConnection, road,
}: Props) {
  const [open, setOpen] = useState(() => window.innerWidth > 720);
  const origin = graph.airport(state.origin)!;
  const l1 = state.level1 ? graph.route(state.level1) : undefined;
  const list: readonly Route[] = l1 ? level2Routes(graph, state) : graph.outgoing(state.origin);
  const listTitle = l1 ? t.onwardFrom(graph.airport(l1.to)!.label) : t.directDestinations;
  const selectedInList = l1 ? state.level2 : state.level1;
  const name = (id: string) => graph.airport(id)?.label ?? id;

  return (
    <aside className={`panel ${open ? 'open' : 'closed'}`} aria-label={t.info}>
      <button className="panel-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? '▾' : '▴'} {t.info}
      </button>

      <div className="panel-body">
        <section>
          <div className="eyebrow">{t.origin}</div>
          <div className="airport-title">
            {origin.name} <span className="code">{origin.iata}{origin.icao ? ` / ${origin.icao}` : ''}</span>
          </div>
          <div className="muted">
            {origin.city}, {origin.country_name} · {view.level1Count} {t.directDestinations.toLowerCase()}
          </div>
        </section>

        {place && (
          <PlaceInfo
            place={place}
            view={view}
            graph={graph}
            t={t}
            lang={lang}
            onRemove={onRemovePlace}
            connections={placeConnections}
            selected={selectedConnection}
            onSelect={onSelectConnection}
            road={road}
          />
        )}

        <div className="actions">
          <button onClick={() => dispatch({ type: 'back' })} disabled={!state.level1}>
            ← {t.back}
          </button>
          <button onClick={() => dispatch({ type: 'reset' })}>⟲ {t.reset}</button>
        </div>

        <details className="dest-section">
          <summary className="eyebrow">
            {listTitle} <span className="count">{list.length}</span>
          </summary>
          <p className="hint">{l1 ? t.pickOnward : t.pickDirect}</p>
          <ul className="dest-list">
            {list.map((r) => (
              <li key={r.id}>
                <button
                  className={`${l1 ? 'lvl2' : 'lvl1'} ${selectedInList === r.id ? 'sel' : ''}`}
                  onClick={() => dispatch({ type: 'selectRoute', routeId: r.id })}
                  aria-pressed={selectedInList === r.id}
                >
                  <span>{name(r.to)}</span>
                  <span className="code">{r.to}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>

        {/* Napomene, izvori i atribucija su pod "Info". Kratka OSM atribucija ostaje uvek vidljiva:
            OSMF smernice traže da se atribucija vidi bez klika (https://osmfoundation.org/wiki/Attribution). */}
        <details className="about">
          <summary>{t.about}</summary>
          <p>{t.disclaimer}</p>
          <p>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{t.osmAttribution}</a>
            <br />
            <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">{t.roadAttribution}</a>
            {' · '}
            <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">{t.fixTheMap}</a>
          </p>
          <p>
            {t.dataAsOf}: <b>{meta.snapshot_date ? formatDate(meta.snapshot_date, lang) : '-'}</b> · {t.sources}:{' '}
            {t.wizzSnapshot}, <a href="https://ourairports.com/data/" target="_blank" rel="noreferrer">OurAirports</a>,{' '}
            <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>
          </p>
        </details>
        <div className="osm-credit">
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{t.osmCredit}</a>
        </div>
      </div>
    </aside>
  );
}

function PlaceInfo({
  place,
  view,
  graph,
  t,
  lang,
  onRemove,
  connections,
  selected,
  onSelect,
  road,
}: {
  place: Place;
  view: NetworkView;
  graph: NetworkGraph;
  t: Dict;
  lang: Lang;
  onRemove: () => void;
  connections: PlaceConnection[];
  selected: number;
  onSelect: (i: number) => void;
  road: RoadState;
}) {
  const dest = view.activeDestination ? graph.airport(view.activeDestination) : undefined;
  const name = (id: string) => graph.airport(id)?.label ?? id;
  return (
    <section className="place">
      <div className="eyebrow">{t.place}</div>
      <div className="place-row">
        <div>
          <div className="airport-title">{place.name}</div>
          <div className="muted">{place.context}</div>
        </div>
        <button className="link" onClick={onRemove}>
          {t.removePin}
        </button>
      </div>
      {dest ? (
        <div className="distance">
          <div className="muted">{t.distanceFrom(`${dest.label} (${dest.iata})`)}</div>
          <div className="big">
            {formatKm(geodesicKm(dest.lat, dest.lon, place.lat, place.lon), lang)} {t.km}
          </div>
          <div className="muted small">{t.airDistanceNote}</div>
          <RoadInfo road={road} graph={graph} t={t} lang={lang} />
        </div>
      ) : (
        <div className="conns">
          <div className="muted">{t.nearestTitle}</div>
          <ul>
            {connections.map((c, i) => (
              <li key={c.target.airport.id}>
                <button className={i === selected ? 'sel' : ''} aria-pressed={i === selected} onClick={() => onSelect(i)}>
                  <span className="conn-head">
                    <b>{c.target.airport.label}</b> <span className="code">{c.target.airport.iata}</span>
                    <span className="km">
                      {formatKm(c.target.km, lang)} {t.km} {t.toPlace}
                    </span>
                  </span>
                  <span className="conn-path">
                    {!c.found
                      ? t.noConnection(DEFAULT_MAX_LEGS)
                      : c.legs.length === 0
                        ? t.atOrigin
                        : `${[c.legs[0].from, ...c.legs.map((r) => r.to)].map(name).join(' → ')} · ${t.legs(c.legs.length)}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <RoadInfo road={road} graph={graph} t={t} lang={lang} />
          <p className="hint">{t.connectionsNote}</p>
        </div>
      )}
    </section>
  );
}

function RoadInfo({ road, graph, t, lang }: { road: RoadState; graph: NetworkGraph; t: Dict; lang: Lang }) {
  if (road.status === 'none') return null;
  if (road.status === 'ok') {
    const a = graph.airport(road.airport);
    return (
      <div className="road">
        <div className="muted">{t.roadFrom(a ? `${a.label} (${a.iata})` : road.airport)}</div>
        <div className="big">
          {formatKm(road.route.km, lang)} {t.km}
          <span className="road-time"> · {t.driveTime(formatDuration(road.route.minutes))}</span>
        </div>
        <div className="muted small">{t.roadNote}</div>
      </div>
    );
  }
  const text =
    road.status === 'loading'
      ? t.roadLoading
      : road.status === 'noroute'
        ? t.roadNoRoute
        : road.status === 'error'
          ? t.roadError
          : t.roadTooFar(formatKm(ROAD_MAX_AIR_KM, lang));
  return (
    <div className="road">
      <div className={`muted small ${road.status === 'loading' ? 'pulse' : ''}`}>{text}</div>
    </div>
  );
}

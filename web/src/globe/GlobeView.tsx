import Globe, { type GlobeInstance } from 'globe.gl';
import { useEffect, useRef } from 'react';
import { geodesicKm, geodesicPoints } from '../geo/distance';
import type { Place } from '../geo/geocoder';
import type { RoadState } from '../geo/roadRoute';
import { currentViewport, fitView } from './camera';
import type { Dict, Lang } from '../i18n';
import { formatKm } from '../i18n';
import type { NetworkGraph } from '../network/graph';
import type { PlaceConnection } from '../network/routing';
import type { AirportRole, NetworkView, RouteRole } from '../network/selection';
import type { AirportId, Route, RouteId } from '../network/types';
import { airportColor, palette, routeColor, routeStroke } from './style';

/** Uloga luka: nivoi istraživanja + veze do traženog mesta. */
export type ArcRole = RouteRole | 'path' | 'path-active';

interface ArcDatum {
  key: string;
  route: Route;
  role: ArcRole;
  level: 1 | 2;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
}

/** HTML elementi na globusu: nazivi aerodroma, pin i oznaka udaljenosti. */
interface AirportDatum {
  kind?: 'airport' | 'pin' | 'distance';
  id: AirportId;
  role: AirportRole | 'path';
  priority: number;
  lat: number;
  lng: number;
  label: string;
}

interface Props {
  graph: NetworkGraph;
  view: NetworkView;
  origin: AirportId;
  countries: GeoJSON.FeatureCollection;
  t: Dict;
  lang: Lang;
  onSelectRoute: (id: RouteId) => void;
  /** Promena vrednosti vraća kameru na polazni aerodrom (npr. posle reseta). */
  recenterKey: number;
  place: Place | null;
  /** Veze do traženog mesta (prikazuju se kada nije izabrana direktna linija). */
  placeConnections: PlaceConnection[];
  selectedConnection: number;
  /** Putna ruta od aerodroma do pina (ako je stigla sa servisa za rutiranje). */
  road: RoadState;
}

const isSmallScreen = () => window.innerWidth <= 720;
/** Ispod ove visine kamere prikazuju se i nazivi aerodroma drugog nivoa. */
const level2LabelAltitude = () => (isSmallScreen() ? 0.75 : 1.3);
const SIDES = ['right', 'left', 'above', 'below'] as const;
interface PathDatum {
  points: [number, number][];
  km: number;
  selected: boolean;
  road: boolean;
}
const dashCount = (km: number) => Math.min(60, Math.max(6, Math.round(km / 60)));

export function GlobeView({ graph, view, origin, countries, t, lang, onSelectRoute, recenterKey, place, placeConnections, selectedConnection, road }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const globe = useRef<GlobeInstance | null>(null);
  const arcCache = useRef(new Map<string, ArcDatum>());
  const labelCache = useRef(new Map<AirportId, HTMLElement>());
  const altitude = useRef(1.6);
  const declutterFrame = useRef(0);
  const placeMode = !!place && view.activePath.length === 0 && placeConnections.length > 0;
  const latest = useRef({ view, onSelectRoute, t, lang, graph, place, placeConnections, selectedConnection, placeMode, road });
  latest.current = { view, onSelectRoute, t, lang, graph, place, placeConnections, selectedConnection, placeMode, road };

  // --- jednokratna inicijalizacija globusa
  useEffect(() => {
    const el = host.current!;
    const g = new Globe(el, { animateIn: true })
      .backgroundColor(palette.background)
      .showAtmosphere(true)
      .atmosphereColor(palette.atmosphere)
      .atmosphereAltitude(0.18)
      .polygonsData(countries.features)
      .polygonCapColor(() => palette.land)
      .polygonSideColor(() => 'rgba(0,0,0,0)')
      .polygonStrokeColor(() => palette.landStroke)
      .polygonAltitude(0.004)
      .polygonsTransitionDuration(0)
      // lukovi
      .arcStartLat('startLat')
      .arcStartLng('startLng')
      .arcEndLat('endLat')
      .arcEndLng('endLng')
      .arcColor((d: object) => routeColor[(d as ArcDatum).role])
      .arcStroke((d) => routeStroke[(d as ArcDatum).role])
      .arcAltitudeAutoScale((d) => ((d as ArcDatum).level === 1 ? 0.32 : 0.45))
      .arcCircularResolution(5)
      .arcDashLength((d) => (isActive(d) ? 0.35 : 1))
      .arcDashGap((d) => (isActive(d) ? 0.12 : 0))
      .arcDashAnimateTime((d) => (isActive(d) ? 2200 : 0))
      .arcsTransitionDuration(900)
      .arcLabel((d: object) => arcTooltip(d as ArcDatum))
      .onArcClick((d) => latest.current.onSelectRoute((d as ArcDatum).route.id))
      .onArcHover((d) => {
        el.style.cursor = d ? 'pointer' : 'grab';
      })
      // aerodromi: tačke + HTML oznake (podržavaju sva slova, npr. š, ö)
      .pointLat('lat')
      .pointLng('lng')
      .pointColor((d) => airportColor[(d as AirportDatum).role])
      .pointAltitude(0.006)
      .pointRadius((d) => ((d as AirportDatum).role === 'origin' ? 0.45 : 0.22))
      .pointsTransitionDuration(0)
      .pointLabel((d) => (d as AirportDatum).label)
      .ringLat('lat')
      .ringLng('lng')
      .ringColor((): ((tt: number) => string) => (tt: number) => `rgba(255,255,255,${1 - tt})`)
      .ringMaxRadius(2.2)
      .ringPropagationSpeed(1.4)
      .ringRepeatPeriod(1600)
      .htmlLat('lat')
      .htmlLng('lng')
      .htmlAltitude(0.01)
      .htmlTransitionDuration(0)
      .htmlElement((d) => labelElement(d as AirportDatum))
      // isprekidana geodetska veza aerodrom → pin
      .pathPoints('points')
      .pathPointLat((p: [number, number]) => p[0])
      .pathPointLng((p: [number, number]) => p[1])
      .pathPointAlt(0.006)
      .pathColor((d: object) => ((d as PathDatum).selected ? palette.place : 'rgba(123, 241, 168, 0.45)'))
      .pathStroke((d: object) => ((d as PathDatum).road ? 3.5 : 2)) // fat line bez worldUnits: širina u pikselima
      // putna ruta je puna linija; vazdušna je isprekidana, a broj crtica zavisi od dužine,
      // da linija izgleda isto i za 50 i za 5.000 km
      .pathDashLength((d: object) => ((d as PathDatum).road ? 1 : 0.5 / dashCount((d as PathDatum).km)))
      .pathDashGap((d: object) => ((d as PathDatum).road ? 0 : 0.5 / dashCount((d as PathDatum).km)))
      .pathDashAnimateTime(0)
      .pathTransitionDuration(0)
      .htmlElementVisibilityModifier((elem, isVisible) => {
        elem.dataset.front = isVisible ? '1' : '0';
      })
      .onZoom((pov) => {
        const before = altitude.current >= level2LabelAltitude();
        altitude.current = pov.altitude;
        const after = altitude.current >= level2LabelAltitude();
        if (before !== after) renderLabels();
        else scheduleDeclutter();
      });

    const mat = g.globeMaterial() as unknown as { color: { set(c: string): void } };
    mat.color.set(palette.ocean);
    g.controls().autoRotate = false;
    g.controls().minDistance = 120;
    g.controls().maxDistance = 900;
    globe.current = g;
    if (import.meta.env.DEV) (window as unknown as { __globe: GlobeInstance }).__globe = g; // za testove

    const resize = () => g.width(el.clientWidth).height(el.clientHeight);
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    return () => {
      ro.disconnect();
      g._destructor();
      el.innerHTML = '';
      globe.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countries]);

  function isActive(d: object): boolean {
    const r = (d as ArcDatum).role;
    return r === 'level1-active' || r === 'level2-active' || r === 'path-active';
  }

  function arcTooltip(d: ArcDatum): string {
    const { graph: gr } = latest.current;
    const a = gr.airport(d.route.from)!;
    const b = gr.airport(d.route.to)!;
    return `<div class="tip"><b>${a.label} → ${b.label}</b></div>`;
  }

  function labelElement(d: AirportDatum): HTMLElement {
    // Spoljni div pozicionira globus (CSS2DRenderer), unutrašnji span nosi stil i pomeraj.
    let el = labelCache.current.get(d.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'apt-anchor';
      el.appendChild(document.createElement('span'));
      labelCache.current.set(d.id, el);
    }
    const span = el.firstElementChild as HTMLElement;
    if (d.kind === 'pin') {
      span.className = 'pin';
      span.innerHTML =
        '<svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 0C5.4 0 0 5.2 0 11.7 0 20.5 12 32 12 32s12-11.5 12-20.3C24 5.2 18.6 0 12 0z"/><circle cx="12" cy="11.5" r="4.5"/></svg>';
      const name = document.createElement('span');
      name.className = 'pin-name';
      name.textContent = d.label;
      span.appendChild(name);
      el.dataset.fixed = '1';
    } else if (d.kind === 'distance') {
      span.className = 'dist-label';
      span.textContent = d.label;
      el.dataset.fixed = '1'; // stoji odmah ispod pina (CSS), uvek vidljiva
    } else {
      span.className = `apt-label role-${d.role}`;
      span.textContent = d.label;
      delete el.dataset.fixed;
    }
    el.dataset.priority = String(d.priority);
    return el;
  }

  /**
   * Sprečava preklapanje naziva: redom po prioritetu (polazni aerodrom, aktivna putanja,
   * direktne destinacije, drugi nivo) prikazuje naziv samo ako se ne preklapa sa već prikazanim.
   */
  function declutter() {
    const els = [...labelCache.current.values()].filter((e) => e.isConnected);
    els.sort((a, b) => Number(a.dataset.priority) - Number(b.dataset.priority));
    const placed: DOMRect[] = [];
    for (const e of els) {
      const span = e.firstElementChild as HTMLElement;
      if (e.dataset.front === '0') {
        span.style.visibility = 'hidden';
        continue;
      }
      if (e.dataset.fixed === '1') {
        // pin i oznaka udaljenosti su uvek vidljivi i ne pomeraju se
        span.style.visibility = 'visible';
        placed.push(span.getBoundingClientRect());
        continue;
      }
      const collides = (r: DOMRect) =>
        placed.some(
          (p) => r.left < p.right + 4 && r.right + 4 > p.left && r.top < p.bottom + 2 && r.bottom + 2 > p.top,
        );
      // redom: desno, levo, iznad, ispod tačke
      let ok = false;
      for (const side of SIDES) {
        span.dataset.side = side;
        const r = span.getBoundingClientRect();
        if (!collides(r)) {
          placed.push(r);
          ok = true;
          break;
        }
      }
      const mustShow = Number(e.dataset.priority) <= 1; // polazni aerodrom i aktivna putanja
      if (!ok) {
        span.dataset.side = 'below';
        if (mustShow) placed.push(span.getBoundingClientRect());
      }
      span.style.visibility = ok || mustShow ? 'visible' : 'hidden';
    }
  }

  function scheduleDeclutter() {
    if (declutterFrame.current) return;
    declutterFrame.current = requestAnimationFrame(() => {
      declutterFrame.current = 0;
      declutter();
    });
  }

  function renderLabels() {
    const g = globe.current;
    if (!g) return;
    const { view: v, graph: gr, place: pl, lang: lg, t: tt, placeMode: pm, placeConnections: pcs, selectedConnection: sel, road: rd } =
      latest.current;
    const showLevel2 = altitude.current < level2LabelAltitude();
    const activeIds = new Set(v.activePath.flatMap((r) => [r.from, r.to]));
    const data: AirportDatum[] = [];
    for (const [id, role] of v.airportRoles) {
      const visible =
        role !== 'level2' || showLevel2 || activeIds.has(id);
      if (!visible) continue;
      const a = gr.airport(id)!;
      const priority =
        role === 'origin' ? 0 : activeIds.has(id) ? 1 : role === 'level2' ? 3 : v.activePath.length ? 4 : 2;
      data.push({ id, role, priority: pm ? 4 : priority, lat: a.lat, lng: a.lon, label: a.label });
    }
    if (pm) {
      // aerodromi na vezama do traženog mesta: uvek sa nazivom, izabrana veza ima prednost
      pcs.forEach((c, i) => {
        const ids = [...c.legs.map((r) => r.to), c.target.airport.id];
        for (const id of ids) {
          const a = gr.airport(id)!;
          const existing = data.findIndex((d) => d.id === id);
          const datum: AirportDatum = { id, role: 'path', priority: i === sel ? 1 : 2, lat: a.lat, lng: a.lon, label: a.label };
          if (existing >= 0) {
            if (data[existing].role !== 'origin') data[existing] = { ...datum, priority: Math.min(datum.priority, data[existing].priority) };
          } else data.push(datum);
        }
      });
    }
    if (pl) {
      data.push({ kind: 'pin', id: '__pin', role: 'origin', priority: -2, lat: pl.lat, lng: pl.lon, label: pl.name });
    }
    // isprekidane linije aerodrom → pin: u režimu mesta od svakog najbližeg aerodroma,
    // inače od odredišta aktivne linije
    const ends: { id: AirportId; selected: boolean }[] = [];
    if (pl && pm) pcs.forEach((c, i) => ends.push({ id: c.target.airport.id, selected: i === sel }));
    else if (pl && v.activeDestination) ends.push({ id: v.activeDestination, selected: true });
    const paths: PathDatum[] = [];
    ends.forEach((e, i) => {
      const a = gr.airport(e.id)!;
      // izabrana veza: putna ruta ako je stigla, inače vazdušna linija
      const roadRoute = e.selected && rd.status === 'ok' && rd.airport === e.id ? rd.route : null;
      const pts: [number, number][] = roadRoute
        ? [[a.lat, a.lon], ...roadRoute.points, [pl!.lat, pl!.lon]]
        : geodesicPoints(a.lat, a.lon, pl!.lat, pl!.lon, 96);
      const km = roadRoute ? roadRoute.km : geodesicKm(a.lat, a.lon, pl!.lat, pl!.lon);
      paths.push({ points: pts, km, selected: e.selected, road: !!roadRoute });
      // oznaka sa kilometrima samo za izabranu vezu (ostale su u panelu), da se ne preklapaju
      if (e.selected) data.push({
        kind: 'distance', id: `__distance${i}`, role: 'origin', priority: -1,
        lat: pl!.lat, lng: pl!.lon, label: `${formatKm(km, lg)} ${tt.km}${roadRoute ? ` ${tt.byRoad}` : ''}`,
      });
    });
    g.pathsData(paths);
    // odmah ažuriraj elemente (globus poziva htmlElement asinhrono)
    for (const d of data) labelElement(d);
    g.htmlElementsData(data);
    // dva frejma: globus prvo pozicionira elemente, zatim merimo preklapanja
    requestAnimationFrame(() => requestAnimationFrame(declutter));
  }

  // --- ažuriranje slojeva kad se promeni izbor
  useEffect(() => {
    const g = globe.current;
    if (!g) return;
    const next: ArcDatum[] = [];
    const seen = new Set<string>();
    const push = (route: Route, role: ArcRole, level: 1 | 2, prefix: string) => {
      const key = `${prefix}:${route.id}`;
      seen.add(key);
      let d = arcCache.current.get(key);
      if (!d) {
        const a = graph.airport(route.from)!;
        const b = graph.airport(route.to)!;
        d = { key, route, role, level, startLat: a.lat, startLng: a.lon, endLat: b.lat, endLng: b.lon };
        arcCache.current.set(key, d);
      }
      d.role = role; // isti objekat => globus ga ne crta iznova, samo menja stil
      next.push(d);
    };
    // letovi na vezama do traženog mesta (jedan luk po liniji; izabrana veza ima prednost)
    const pathRoles = new Map<RouteId, ArcRole>();
    if (placeMode) {
      placeConnections.forEach((c, i) => {
        for (const r of c.legs) {
          if (i === selectedConnection || !pathRoles.has(r.id)) pathRoles.set(r.id, i === selectedConnection ? 'path-active' : 'path');
        }
      });
    }
    for (const { route, role } of view.routes) {
      if (pathRoles.has(route.id)) continue;
      const level: 1 | 2 = role.startsWith('level1') ? 1 : 2;
      push(route, placeMode ? 'level1-muted' : role, level, String(level));
    }
    for (const [id, role] of pathRoles) push(graph.route(id)!, role, 1, 'p');
    for (const k of [...arcCache.current.keys()]) if (!seen.has(k)) arcCache.current.delete(k);
    g.arcsData(next);

    const pts: AirportDatum[] = [];
    for (const [id, role] of view.airportRoles) {
      const a = graph.airport(id)!;
      pts.push({ id, role, priority: 0, lat: a.lat, lng: a.lon, label: `${a.name} (${a.iata})` });
    }
    if (placeMode) {
      const have = new Set(pts.map((p) => p.id));
      for (const c of placeConnections) {
        for (const id of [...c.legs.map((r) => r.to), c.target.airport.id]) {
          if (have.has(id)) continue;
          have.add(id);
          const a = graph.airport(id)!;
          pts.push({ id, role: 'path', priority: 0, lat: a.lat, lng: a.lon, label: `${a.name} (${a.iata})` });
        }
      }
    }
    g.pointsData(pts);
    const o = graph.airport(origin)!;
    g.ringsData([{ lat: o.lat, lng: o.lon }]);
    renderLabels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, graph, origin, placeMode, placeConnections, selectedConnection]);

  // --- kamera: samo pri promeni polaznog aerodroma ili resetu (ne pri kliku na linije)
  useEffect(() => {
    const g = globe.current;
    const o = graph.airport(origin);
    if (!g || !o) return;
    // kadar obuhvata polazni aerodrom i sve direktne destinacije, levo od panela (dole od trake na telefonu)
    const pts: [number, number][] = [[o.lat, o.lon], ...graph.outgoing(origin).map((r) => {
      const a = graph.airport(r.to)!;
      return [a.lat, a.lon] as [number, number];
    })];
    const pov = fitView(pts, currentViewport(), { minAlt: 0.5, margin: isSmallScreen() ? 1.4 : 1.15 });
    g.pointOfView(pov, 1200);
    altitude.current = pov.altitude;
    // tokom animacije kamere onZoom se ne poziva, pa periodično ponovo rasporedi nazive
    const timers = [200, 500, 900, 1300].map((ms) => window.setTimeout(declutter, ms));
    return () => timers.forEach(clearTimeout);
  }, [origin, graph, recenterKey]);

  // --- pin: osveži sloj i pomeri kameru tako da se vide i pin i odredišni aerodrom
  useEffect(() => {
    renderLabels();
    const g = globe.current;
    if (!g || !place) return;
    // zumiraj na putanju: aerodromi na izabranoj vezi (ili aktivnoj liniji) i pin
    const ids = new Set<AirportId>();
    if (view.activePath.length) {
      view.activePath.forEach((r) => { ids.add(r.from); ids.add(r.to); });
    } else {
      const c = placeConnections[selectedConnection];
      ids.add(origin);
      c?.legs.forEach((r) => ids.add(r.to));
      if (c) ids.add(c.target.airport.id);
    }
    const pts: [number, number][] = [[place.lat, place.lon]];
    for (const id of ids) {
      const a = graph.airport(id);
      if (a) pts.push([a.lat, a.lon]);
    }
    const pov = fitView(pts, currentViewport(), { minAlt: 0.35, margin: isSmallScreen() ? 1.5 : 1.25 });
    g.pointOfView(pov, 1200);
    altitude.current = pov.altitude;
    const timers = [300, 700, 1300].map((ms) => window.setTimeout(declutter, ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place?.id]);

  // --- putna ruta stigla ili se promenila
  useEffect(() => {
    renderLabels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [road]);

  // --- osveži tooltip tekst pri promeni jezika
  useEffect(() => {
    globe.current?.arcLabel((d) => arcTooltip(d as ArcDatum));
    renderLabels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  return <div ref={host} className="globe" aria-label="3D globe with flight routes" />;
}

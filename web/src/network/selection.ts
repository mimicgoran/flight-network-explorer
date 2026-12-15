import type { NetworkGraph } from './graph';
import type { AirportId, Route, RouteId } from './types';

/**
 * Stanje istraživanja mreže. Postoji tačno jedna aktivna grana:
 * polazni aerodrom → (linija 1. nivoa) → (linija 2. nivoa).
 * Treći nivo ne postoji.
 */
export interface SelectionState {
  origin: AirportId;
  level1: RouteId | null;
  level2: RouteId | null;
}

export type SelectionAction =
  | { type: 'setOrigin'; origin: AirportId }
  | { type: 'selectRoute'; routeId: RouteId }
  | { type: 'back' }
  | { type: 'reset' };

export const DEFAULT_ORIGIN: AirportId = 'BEG';
export const ALLOWED_ORIGINS: readonly AirportId[] = ['BEG', 'INI'];

export function initialState(origin: AirportId = DEFAULT_ORIGIN): SelectionState {
  return { origin, level1: null, level2: null };
}

/** Linije prvog nivoa: sve direktne odlazne linije iz polaznog aerodroma. */
export function level1Routes(g: NetworkGraph, s: SelectionState): readonly Route[] {
  return g.outgoing(s.origin);
}

/**
 * Linije drugog nivoa: odlazne linije iz odredišta izabrane linije 1. nivoa,
 * bez povratne linije ka polaznom aerodromu.
 */
export function level2Routes(g: NetworkGraph, s: SelectionState): readonly Route[] {
  const l1 = s.level1 ? g.route(s.level1) : undefined;
  if (!l1) return [];
  return g.outgoing(l1.to).filter((r) => r.to !== s.origin);
}

export function selectionReducer(
  g: NetworkGraph,
  s: SelectionState,
  action: SelectionAction,
): SelectionState {
  switch (action.type) {
    case 'setOrigin': {
      if (!ALLOWED_ORIGINS.includes(action.origin) || !g.airport(action.origin)) return s;
      if (action.origin === s.origin) return s;
      return initialState(action.origin);
    }
    case 'reset':
      return initialState(s.origin);
    case 'back':
      if (s.level2) return { ...s, level2: null };
      if (s.level1) return { ...s, level1: null };
      return s;
    case 'selectRoute': {
      const r = g.route(action.routeId);
      if (!r) return s;
      // Linija 1. nivoa: zamenjuje celu granu.
      if (r.from === s.origin) {
        if (s.level1 === r.id) return s;
        return { ...s, level1: r.id, level2: null };
      }
      // Linija 2. nivoa: samo ako pripada trenutno prikazanom drugom nivou.
      if (level2Routes(g, s).some((x) => x.id === r.id)) {
        if (s.level2 === r.id) return s;
        return { ...s, level2: r.id };
      }
      // Sve ostalo (npr. linija iz odredišta 2. nivoa) se ignoriše: nema trećeg nivoa.
      return s;
    }
  }
}

export type RouteRole =
  | 'level1' // direktna linija, ništa nije izabrano
  | 'level1-active' // izabrana direktna linija
  | 'level1-muted' // direktna linija, a izabrana je neka druga
  | 'level2' // linija 2. nivoa, nijedna nije izabrana
  | 'level2-active' // izabrana linija 2. nivoa
  | 'level2-muted'; // linija 2. nivoa, a izabrana je neka druga

export type AirportRole = 'origin' | 'level1' | 'level2' | 'level1-and-level2';

export interface VisibleRoute {
  route: Route;
  role: RouteRole;
}

export interface NetworkView {
  routes: VisibleRoute[];
  airportRoles: Map<AirportId, AirportRole>;
  /** Aktivna putanja: [] | [l1] | [l1, l2] */
  activePath: Route[];
  /** Odredišni aerodrom aktivne linije (za udaljenost do pina). */
  activeDestination: AirportId | null;
  level1Count: number;
}

/** Izvodi sve što globus i panel treba da prikažu iz stanja. */
export function computeView(g: NetworkGraph, s: SelectionState): NetworkView {
  const l1 = level1Routes(g, s);
  const l2 = level2Routes(g, s);
  const active1 = s.level1 ? g.route(s.level1) : undefined;
  const active2 = s.level2 ? g.route(s.level2) : undefined;

  const routes: VisibleRoute[] = [];
  for (const r of l1) {
    const role: RouteRole = !s.level1 ? 'level1' : r.id === s.level1 ? 'level1-active' : 'level1-muted';
    routes.push({ route: r, role });
  }
  for (const r of l2) {
    const role: RouteRole = !s.level2 ? 'level2' : r.id === s.level2 ? 'level2-active' : 'level2-muted';
    routes.push({ route: r, role });
  }

  const airportRoles = new Map<AirportId, AirportRole>();
  airportRoles.set(s.origin, 'origin');
  for (const r of l1) if (r.to !== s.origin) airportRoles.set(r.to, 'level1');
  for (const r of l2) {
    const cur = airportRoles.get(r.to);
    if (cur === 'origin') continue;
    airportRoles.set(r.to, cur === 'level1' || cur === 'level1-and-level2' ? 'level1-and-level2' : 'level2');
  }

  const activePath = [active1, active2].filter((x): x is Route => !!x);
  const last = activePath[activePath.length - 1];
  return {
    routes,
    airportRoles,
    activePath,
    activeDestination: last ? last.to : null,
    level1Count: l1.length,
  };
}

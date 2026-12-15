import { geodesicKm } from '../geo/distance';
import type { NetworkGraph } from './graph';
import type { Airport, AirportId, Route } from './types';

export interface NearbyAirport {
  airport: Airport;
  /** vazdušna udaljenost aerodrom → traženo mesto */
  km: number;
}

export interface PlaceConnection {
  target: NearbyAirport;
  /** letovi redom od polaznog aerodroma; [] = traženo mesto je kod polaznog aerodroma */
  legs: Route[];
  /** false = nema veze u okviru dozvoljenog broja letova */
  found: boolean;
}

export const NEARBY_RADIUS_KM = 400;
export const NEARBY_MAX = 1;
export const DEFAULT_MAX_LEGS = 3;

/**
 * Najbliži aerodromi Wizz mreže traženom mestu (geodetski, WGS 84).
 * Vraća do `max` aerodroma u krugu `radiusKm`; ako u krugu nema nijednog, vraća samo najbliži.
 * Uzimaju se samo aerodromi u koje stiže bar jedna linija.
 */
export function nearestAirports(
  g: NetworkGraph,
  lat: number,
  lon: number,
  max = NEARBY_MAX,
  radiusKm = NEARBY_RADIUS_KM,
): NearbyAirport[] {
  const reachable = new Set<AirportId>();
  for (const r of g.routes.values()) reachable.add(r.to);
  const all: NearbyAirport[] = [];
  for (const a of g.airports.values()) {
    if (!reachable.has(a.id)) continue;
    all.push({ airport: a, km: geodesicKm(lat, lon, a.lat, a.lon) });
  }
  all.sort((x, y) => x.km - y.km);
  const inRadius = all.filter((x) => x.km <= radiusKm).slice(0, max);
  return inRadius.length ? inRadius : all.slice(0, 1);
}

/**
 * Veza sa najmanje letova od `origin` do `target` (pretraga u širinu po usmerenom grafu),
 * najviše `maxLegs` letova. Među vezama sa istim brojem letova bira onu sa najmanjim
 * zbirom dužina linija. Ne proverava redove letenja ni izvodljivost presedanja.
 */
export function findConnection(
  g: NetworkGraph,
  origin: AirportId,
  target: AirportId,
  maxLegs = DEFAULT_MAX_LEGS,
): Route[] | null {
  if (origin === target) return [];
  // best[a] = najbolja putanja do a sa trenutnim brojem letova
  let frontier = new Map<AirportId, { legs: Route[]; km: number }>([[origin, { legs: [], km: 0 }]]);
  const visited = new Set<AirportId>([origin]);
  for (let depth = 1; depth <= maxLegs; depth++) {
    const next = new Map<AirportId, { legs: Route[]; km: number }>();
    for (const [at, path] of frontier) {
      for (const r of g.outgoing(at)) {
        if (visited.has(r.to)) continue;
        const cand = { legs: [...path.legs, r], km: path.km + r.distance_km };
        const prev = next.get(r.to);
        if (!prev || cand.km < prev.km) next.set(r.to, cand);
      }
    }
    const hit = next.get(target);
    if (hit) return hit.legs;
    for (const a of next.keys()) visited.add(a);
    if (!next.size) break;
    frontier = next;
  }
  return null;
}

/** Za svaki od najbližih aerodroma pronađi vezu iz polaznog aerodroma. */
export function connectionsToPlace(
  g: NetworkGraph,
  origin: AirportId,
  lat: number,
  lon: number,
  maxLegs = DEFAULT_MAX_LEGS,
): PlaceConnection[] {
  return nearestAirports(g, lat, lon).map((target) => {
    const legs = findConnection(g, origin, target.airport.id, maxLegs);
    return { target, legs: legs ?? [], found: legs !== null };
  });
}

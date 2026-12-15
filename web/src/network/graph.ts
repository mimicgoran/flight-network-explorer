import type { Airport, AirportId, Route, RouteId } from './types';

/**
 * Usmereni graf: aerodromi su čvorovi, odlazne linije su veze.
 * Linija A→B NE podrazumeva B→A.
 */
export class NetworkGraph {
  readonly airports: ReadonlyMap<AirportId, Airport>;
  readonly routes: ReadonlyMap<RouteId, Route>;
  private readonly outIndex: ReadonlyMap<AirportId, readonly Route[]>;

  constructor(airports: Airport[], routes: Route[]) {
    const a = new Map<AirportId, Airport>();
    for (const ap of airports) {
      if (a.has(ap.id)) throw new Error(`Dupli aerodrom: ${ap.id}`);
      a.set(ap.id, ap);
    }
    const r = new Map<RouteId, Route>();
    const out = new Map<AirportId, Route[]>();
    const pairs = new Set<string>();
    for (const rt of routes) {
      if (!a.has(rt.from) || !a.has(rt.to)) {
        throw new Error(`Linija ${rt.id} pokazuje na nepoznat aerodrom`);
      }
      const pair = `${rt.from}>${rt.to}`;
      if (r.has(rt.id) || pairs.has(pair)) throw new Error(`Dupla linija: ${rt.id}`);
      pairs.add(pair);
      r.set(rt.id, rt);
      const list = out.get(rt.from);
      if (list) list.push(rt);
      else out.set(rt.from, [rt]);
    }
    for (const list of out.values()) list.sort((x, y) => x.to.localeCompare(y.to));
    this.airports = a;
    this.routes = r;
    this.outIndex = out;
  }

  airport(id: AirportId): Airport | undefined {
    return this.airports.get(id);
  }

  route(id: RouteId): Route | undefined {
    return this.routes.get(id);
  }

  /** Sve odlazne linije iz aerodroma (prazan niz ako ih nema). */
  outgoing(id: AirportId): readonly Route[] {
    return this.outIndex.get(id) ?? [];
  }
}

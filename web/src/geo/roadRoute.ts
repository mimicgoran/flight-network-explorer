// Putna ruta aerodrom → traženo mesto preko javnog OSRM servisa koji drži FOSSGIS
// (routing.openstreetmap.de, isti servis koji koristi openstreetmap.org).
// Pravila korišćenja (https://routing.openstreetmap.de/about.html):
//  - najviše 1 zahtev u sekundi, bez masovnog korišćenja
//  - atribucija © OpenStreetMap contributors i link "fix the map"
// Servis je demo bez garancije: svaka greška vraća 'error', a aplikacija tada
// prikazuje vazdušnu (geodetsku) liniju.

export interface RoadRoute {
  km: number;
  minutes: number;
  /** tačke rute kao [lat, lon] */
  points: [number, number][];
}

export type RoadResult = { status: 'ok'; route: RoadRoute } | { status: 'noroute' };

/** Stanje putne rute od aerodroma do traženog mesta. */
export type RoadState =
  | { status: 'none' }
  | { status: 'loading' | 'noroute' | 'error' | 'toofar'; airport: string }
  | { status: 'ok'; airport: string; route: RoadRoute };

export interface RoadRouter {
  route(fromLat: number, fromLon: number, toLat: number, toLon: number): Promise<RoadResult>;
}

const ENDPOINT = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/';
const CACHE_KEY = 'fne-road-cache-v1';
const CACHE_MAX = 50;
const MIN_INTERVAL_MS = 1100;
const TIMEOUT_MS = 12000;
/** Iznad ove vazdušne udaljenosti ne tražimo putnu rutu (štedimo javni servis). */
export const ROAD_MAX_AIR_KM = 1500;

interface OsrmResponse {
  code: string;
  routes?: { distance: number; duration: number; geometry?: { type: string; coordinates: [number, number][] } }[];
}

/** Pretvara OSRM odgovor u rezultat; baca grešku ako odgovor nije ispravan. */
export function parseOsrm(body: OsrmResponse): RoadResult {
  if (body.code === 'NoRoute' || body.code === 'NoSegment') return { status: 'noroute' };
  if (body.code !== 'Ok') throw new Error(`OSRM ${body.code}`);
  const r = body.routes?.[0];
  if (!r || !r.geometry || r.geometry.coordinates.length < 2) return { status: 'noroute' };
  return {
    status: 'ok',
    route: {
      km: r.distance / 1000,
      minutes: r.duration / 60,
      points: r.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
    },
  };
}

const round = (x: number) => x.toFixed(5);

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export class OsrmRouter implements RoadRouter {
  private last = Number.NEGATIVE_INFINITY;
  private queue: Promise<unknown> = Promise.resolve();
  private memory = new Map<string, RoadResult>();

  constructor(
    private readonly fetchFn: typeof fetch = (...a) => fetch(...a),
    private readonly store: Store | null = typeof localStorage !== 'undefined' ? localStorage : null,
    private readonly now: () => number = () => Date.now(),
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  async route(fromLat: number, fromLon: number, toLat: number, toLon: number): Promise<RoadResult> {
    const coords = `${round(fromLon)},${round(fromLat)};${round(toLon)},${round(toLat)}`;
    const cached = this.memory.get(coords) ?? this.readCache()[coords];
    if (cached) return cached;

    const run = this.queue.then(async () => {
      const wait = this.last + MIN_INTERVAL_MS - this.now();
      if (wait > 0) await this.sleep(wait);
      this.last = this.now();
      const url = `${ENDPOINT}${coords}?overview=simplified&geometries=geojson&steps=false&alternatives=false`;
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : undefined;
      try {
        const res = await this.fetchFn(url, { signal: ctrl?.signal });
        // OSRM vraća HTTP 400 i za "nema rute"; telo i dalje ima code
        const body = (await res.json().catch(() => ({ code: `HTTP${res.status}` }))) as OsrmResponse;
        return parseOsrm(body);
      } finally {
        if (timer) clearTimeout(timer);
      }
    });
    this.queue = run.catch(() => undefined);
    const result = await run;
    this.memory.set(coords, result);
    this.writeCache(coords, result);
    return result;
  }

  private readCache(): Record<string, RoadResult> {
    try {
      return JSON.parse(this.store?.getItem(CACHE_KEY) ?? '{}') as Record<string, RoadResult>;
    } catch {
      return {};
    }
  }

  private writeCache(key: string, result: RoadResult) {
    if (!this.store) return;
    const cache = this.readCache();
    cache[key] = result;
    const keys = Object.keys(cache);
    for (const k of keys.slice(0, Math.max(0, keys.length - CACHE_MAX))) delete cache[k];
    try {
      this.store.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
      /* pun localStorage: preskoči keš */
    }
  }
}

// Geokodiranje preko Nominatim (OpenStreetMap).
// Pravila: https://operations.osmfoundation.org/policies/nominatim/
//  - najviše 1 zahtev u sekundi
//  - bez autocomplete-a: pretraga samo na izričitu potvrdu (Enter / dugme)
//  - rezultati se keširaju
//  - atribucija: © OpenStreetMap contributors (ODbL)

export interface Place {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** grad/opština, oblast, država: za razlikovanje mesta istog naziva */
  context: string;
  country: string;
  type: string;
}

export interface Geocoder {
  search(query: string, lang: string): Promise<Place[]>;
}

const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const CACHE_KEY = 'fne-geocode-cache-v1';
const CACHE_MAX = 100;
const MIN_INTERVAL_MS = 1100;

interface NominatimItem {
  osm_type: string;
  osm_id: number;
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  type?: string;
  addresstype?: string;
  address?: Record<string, string>;
}

export function toPlace(item: NominatimItem): Place {
  const a = item.address ?? {};
  const name = item.name || item.display_name.split(',')[0].trim();
  const parts = [
    a.municipality ?? a.city ?? a.town ?? a.county,
    a.state ?? a.region ?? a.province,
    a.country,
  ].filter((x): x is string => !!x && x !== name);
  return {
    id: `${item.osm_type}/${item.osm_id}`,
    name,
    lat: Number(item.lat),
    lon: Number(item.lon),
    context: [...new Set(parts)].join(', '),
    country: a.country ?? '',
    type: item.addresstype ?? item.type ?? '',
  };
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export class NominatimGeocoder implements Geocoder {
  private last = Number.NEGATIVE_INFINITY;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly fetchFn: typeof fetch = (...a) => fetch(...a),
    private readonly store: Store | null = typeof localStorage !== 'undefined' ? localStorage : null,
    private readonly now: () => number = () => Date.now(),
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  async search(query: string, lang: string): Promise<Place[]> {
    const q = query.trim().replace(/\s+/g, ' ');
    if (q.length < 2) return [];
    const key = `${lang}|${q.toLowerCase()}`;
    const cache = this.readCache();
    if (cache[key]) return cache[key];

    // zahtevi idu jedan za drugim, najviše 1 u sekundi
    const run = this.queue.then(async () => {
      const wait = this.last + MIN_INTERVAL_MS - this.now();
      if (wait > 0) await this.sleep(wait);
      this.last = this.now();
      const url = new URL(ENDPOINT);
      url.searchParams.set('q', q);
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('addressdetails', '1');
      url.searchParams.set('limit', '8');
      url.searchParams.set('accept-language', lang === 'sr' ? 'sr-Latn,sr,en' : 'en');
      const res = await this.fetchFn(url.toString(), { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
      const items = (await res.json()) as NominatimItem[];
      return items.map(toPlace).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
    });
    this.queue = run.catch(() => undefined);
    const places = await run;
    this.writeCache(key, places);
    return places;
  }

  private readCache(): Record<string, Place[]> {
    try {
      return JSON.parse(this.store?.getItem(CACHE_KEY) ?? '{}') as Record<string, Place[]>;
    } catch {
      return {};
    }
  }

  private writeCache(key: string, places: Place[]) {
    if (!this.store) return;
    const cache = this.readCache();
    cache[key] = places;
    const keys = Object.keys(cache);
    for (const k of keys.slice(0, Math.max(0, keys.length - CACHE_MAX))) delete cache[k];
    try {
      this.store.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
      /* pun localStorage: preskoči keš */
    }
  }
}

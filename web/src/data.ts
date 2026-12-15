import { NetworkGraph } from './network/graph';
import type { Airport, Meta, Route } from './network/types';

export interface LoadedData {
  graph: NetworkGraph;
  meta: Meta;
  countries: GeoJSON.FeatureCollection;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${import.meta.env.BASE_URL}${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function loadData(): Promise<LoadedData> {
  const [airports, routes, meta, countries] = await Promise.all([
    getJson<Airport[]>('data/airports.json'),
    getJson<Route[]>('data/routes.json'),
    getJson<Meta>('data/meta.json'),
    getJson<GeoJSON.FeatureCollection>('geo/countries-110m.json'),
  ]);
  return { graph: new NetworkGraph(airports, routes), meta, countries };
}

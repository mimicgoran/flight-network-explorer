// Tipovi podataka iz data/curated (vidi docs/data-model.md).

export type AirportId = string;
export type RouteId = string;

export interface Airport {
  id: AirportId;
  iata: string;
  icao: string | null;
  name: string;
  label: string;
  city: string;
  country: string;
  country_name: string;
  lat: number;
  lon: number;
  timezone: string | null;
}

export type RouteStatus = 'scheduled' | 'new' | 'no_dates_on_sale';

export interface Route {
  id: RouteId;
  from: AirportId;
  to: AirportId;
  airline: string;
  operator: string | null;
  status: RouteStatus;
  next_departure: string | null;
  is_new: boolean;
  distance_km: number;
  days: string[] | null;
  duration_min: number | null;
  source: string;
  snapshot_date: string | null;
  verified_at: string | null;
}

export interface Meta {
  airline: string;
  snapshot_date: string | null;
  built_at: string;
  airport_count: number;
  route_count: number;
  origins: AirportId[];
  disclaimer: string;
}

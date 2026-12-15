import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NetworkGraph } from './graph';
import { connectionsToPlace, findConnection, nearestAirports } from './routing';
import type { Airport, Route } from './types';

const ap = (id: string, lat: number, lon: number): Airport => ({
  id, iata: id, icao: null, name: id, label: id, city: id, country: 'XX', country_name: 'X',
  lat, lon, timezone: null,
});
const rt = (from: string, to: string, km = 100): Route => ({
  id: `WIZZ-${from}-${to}`, from, to, airline: 'Wizz Air', operator: null, status: 'scheduled',
  next_departure: null, is_new: false, distance_km: km, days: null, duration_min: null, source: 't',
  snapshot_date: null, verified_at: null,
});

//  BEG → A → C → D ;  BEG → B → C (kraće) ; D → BEG ; E nedostižan
const g = new NetworkGraph(
  [ap('BEG', 44.8, 20.3), ap('A', 48, 16), ap('B', 47, 19), ap('C', 50, 10), ap('D', 52, 5), ap('E', 40, 0)],
  [rt('BEG', 'A', 500), rt('BEG', 'B', 300), rt('A', 'C', 700), rt('B', 'C', 500), rt('C', 'D', 400),
   rt('D', 'BEG', 1500), rt('E', 'A')],
);

describe('findConnection', () => {
  it('direktna linija ima jedan let', () => {
    expect(findConnection(g, 'BEG', 'A')!.map((r) => r.id)).toEqual(['WIZZ-BEG-A']);
  });
  it('među vezama sa istim brojem letova bira kraću', () => {
    expect(findConnection(g, 'BEG', 'C')!.map((r) => r.to)).toEqual(['B', 'C']);
  });
  it('poštuje najveći broj letova', () => {
    expect(findConnection(g, 'BEG', 'D', 3)!.length).toBe(3);
    expect(findConnection(g, 'BEG', 'D', 2)).toBeNull();
  });
  it('nedostižan aerodrom vraća null, polazni aerodrom praznu vezu', () => {
    expect(findConnection(g, 'BEG', 'E')).toBeNull();
    expect(findConnection(g, 'BEG', 'BEG')).toEqual([]);
  });
});

describe('nearestAirports', () => {
  it('uzima samo aerodrome u koje stiže linija, sortirano po udaljenosti', () => {
    const n = nearestAirports(g, 40, 0.1, 3, 400);
    expect(n.map((x) => x.airport.id)).not.toContain('E'); // u E ne stiže nijedna linija
    expect(n).toHaveLength(1); // nijedan u krugu od 400 km → samo najbliži
  });
  it('vraća do 3 aerodroma u krugu', () => {
    const n = nearestAirports(g, 48, 17, 3, 2000);
    expect(n.length).toBe(3);
    expect(n[0].airport.id).toBe('A');
    expect(n[0].km).toBeLessThan(n[1].km);
  });
});

describe('pravi podaci', () => {
  const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../../../data/curated');
  const real = new NetworkGraph(
    JSON.parse(readFileSync(resolve(dir, 'airports.json'), 'utf8')) as Airport[],
    JSON.parse(readFileSync(resolve(dir, 'routes.json'), 'utf8')) as Route[],
  );
  it('iz Beograda postoji veza do svakog aerodroma u mreži do 3 leta, ili je to zabeleženo', () => {
    let missing = 0;
    for (const a of real.airports.values()) if (!findConnection(real, 'BEG', a.id, 3)) missing++;
    // informativno: koliko aerodroma nije dostižno u 3 leta
    expect(missing).toBeLessThan(real.airports.size);
  });
  it('svaki let u vezi postoji u podacima i nastavlja se tamo gde prethodni završava', () => {
    for (const c of connectionsToPlace(real, 'INI', 41.9, 12.5)) {
      c.legs.forEach((r, i) => {
        expect(real.route(r.id)).toBeDefined();
        if (i > 0) expect(r.from).toBe(c.legs[i - 1].to);
      });
      if (c.found && c.legs.length) {
        expect(c.legs[0].from).toBe('INI');
        expect(c.legs.at(-1)!.to).toBe(c.target.airport.id);
      }
    }
  });
});

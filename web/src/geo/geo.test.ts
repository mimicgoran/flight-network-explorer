import { describe, expect, it } from 'vitest';
import { geodesicKm, geodesicPoints } from './distance';
import { NominatimGeocoder, toPlace } from './geocoder';

describe('geodetska udaljenost (WGS 84)', () => {
  it('Beograd–Dortmund se slaže sa Python geographiclib (1200,0 km)', () => {
    // isti koordinate kao u data/curated: BEG 44.818401,20.309099; DTM iz OurAirports
    const km = geodesicKm(44.818401, 20.309099, 51.518299, 7.61224);
    expect(km).toBeGreaterThan(1195);
    expect(km).toBeLessThan(1205);
  });
  it('isti položaj daje 0 km', () => {
    expect(geodesicKm(43.32, 21.9, 43.32, 21.9)).toBe(0);
  });
  it('ekvator, 1 stepen dužine ≈ 111,32 km', () => {
    expect(geodesicKm(0, 0, 0, 1)).toBeCloseTo(111.32, 1);
  });
  it('tačke linije počinju i završavaju se na krajevima', () => {
    const pts = geodesicPoints(44.8, 20.3, 48.1, 16.6, 10);
    expect(pts).toHaveLength(11);
    expect(pts[0][0]).toBeCloseTo(44.8, 6);
    expect(pts[10][1]).toBeCloseTo(16.6, 6);
  });
});

const item = (over: Partial<Record<string, unknown>> = {}) => ({
  osm_type: 'node', osm_id: 1, lat: '43.72', lon: '20.69', name: 'Kraljevo',
  display_name: 'Kraljevo, Raški okrug, Srbija', addresstype: 'city',
  address: { city: 'Kraljevo', state: 'Centralna Srbija', country: 'Srbija' }, ...over,
});

class MemStore {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

describe('Nominatim geokoder', () => {
  it('pravi naziv i kontekst (oblast, država) za razlikovanje istih naziva', () => {
    const p = toPlace(item());
    expect(p.name).toBe('Kraljevo');
    expect(p.context).toBe('Centralna Srbija, Srbija');
    expect(p.lat).toBeCloseTo(43.72);
  });

  it('kešira rezultate i ne šalje isti upit dvaput', async () => {
    let calls = 0;
    const f = (async () => { calls++; return new Response(JSON.stringify([item()])); }) as typeof fetch;
    const g = new NominatimGeocoder(f, new MemStore(), () => 0, async () => {});
    await g.search('Kraljevo', 'sr');
    await g.search('  kraljevo ', 'sr');
    expect(calls).toBe(1);
  });

  it('poštuje razmak od najmanje 1 s između zahteva', async () => {
    let t = 0;
    const waits: number[] = [];
    const f = (async () => new Response('[]')) as typeof fetch;
    const g = new NominatimGeocoder(f, null, () => t, async (ms) => { waits.push(ms); t += ms; });
    await Promise.all([g.search('Paris', 'en'), g.search('Rome', 'en')]);
    expect(waits.length).toBe(1);
    expect(waits[0]).toBeGreaterThanOrEqual(1000);
  });

  it('kratak upit ne šalje zahtev', async () => {
    let calls = 0;
    const f = (async () => { calls++; return new Response('[]'); }) as typeof fetch;
    const g = new NominatimGeocoder(f, null);
    expect(await g.search(' a ', 'sr')).toEqual([]);
    expect(calls).toBe(0);
  });

  it('greška servera se prijavljuje', async () => {
    const f = (async () => new Response('x', { status: 503 })) as typeof fetch;
    const g = new NominatimGeocoder(f, null, () => 0, async () => {});
    await expect(g.search('Niš', 'sr')).rejects.toThrow('503');
  });
});

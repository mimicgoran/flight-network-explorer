import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NetworkGraph } from './graph';
import {
  computeView,
  initialState,
  level2Routes,
  selectionReducer,
  type SelectionAction,
  type SelectionState,
} from './selection';
import type { Airport, Route } from './types';

const ap = (id: string): Airport => ({
  id, iata: id, icao: null, name: id, label: id, city: id, country: 'XX',
  country_name: 'X', lat: 0, lon: 0, timezone: null,
});
const rt = (from: string, to: string): Route => ({
  id: `WIZZ-${from}-${to}`, from, to, airline: 'Wizz Air', operator: null,
  status: 'scheduled', next_departure: null, is_new: false, distance_km: 1000,
  days: null, duration_min: null, source: 't', snapshot_date: null, verified_at: null,
});

// BEG → DTM, VIE ; DTM → VIE, BEG, LTN ; VIE → LTN ; INI → DTM ; LTN → BEG
const g = new NetworkGraph(
  ['BEG', 'INI', 'DTM', 'VIE', 'LTN'].map(ap),
  [rt('BEG', 'DTM'), rt('BEG', 'VIE'), rt('DTM', 'VIE'), rt('DTM', 'BEG'), rt('DTM', 'LTN'),
   rt('VIE', 'LTN'), rt('INI', 'DTM'), rt('LTN', 'BEG')],
);
const run = (s: SelectionState, ...actions: SelectionAction[]) =>
  actions.reduce((st, a) => selectionReducer(g, st, a), s);
const sel = (routeId: string): SelectionAction => ({ type: 'selectRoute', routeId });

describe('NetworkGraph', () => {
  it('je usmeren: VIE→DTM ne postoji iako DTM→VIE postoji', () => {
    expect(g.outgoing('DTM').map((r) => r.to)).toContain('VIE');
    expect(g.outgoing('VIE').map((r) => r.to)).not.toContain('DTM');
  });
  it('odbacuje linije ka nepoznatim aerodromima i duplikate', () => {
    expect(() => new NetworkGraph([ap('A')], [rt('A', 'B')])).toThrow();
    expect(() => new NetworkGraph([ap('A'), ap('B')], [rt('A', 'B'), rt('A', 'B')])).toThrow();
  });
  it('vraća prazan niz za aerodrom bez linija', () => {
    expect(g.outgoing('NOPE')).toEqual([]);
  });
});

describe('pravila dva nivoa', () => {
  it('početno stanje: Beograd, samo direktne linije', () => {
    const v = computeView(g, initialState());
    expect(v.routes.map((x) => [x.route.id, x.role])).toEqual([
      ['WIZZ-BEG-DTM', 'level1'],
      ['WIZZ-BEG-VIE', 'level1'],
    ]);
    expect(v.activePath).toEqual([]);
  });

  it('prvi klik prikazuje drugi nivo bez povratne linije ka polaznom aerodromu', () => {
    const s = run(initialState(), sel('WIZZ-BEG-DTM'));
    const v = computeView(g, s);
    const l2 = v.routes.filter((x) => x.role.startsWith('level2')).map((x) => x.route.id);
    expect(l2).toEqual(['WIZZ-DTM-LTN', 'WIZZ-DTM-VIE']);
    expect(l2).not.toContain('WIZZ-DTM-BEG');
    expect(v.routes.find((x) => x.route.id === 'WIZZ-BEG-DTM')!.role).toBe('level1-active');
    expect(v.routes.find((x) => x.route.id === 'WIZZ-BEG-VIE')!.role).toBe('level1-muted');
    expect(v.activeDestination).toBe('DTM');
  });

  it('drugi klik naglašava putanju i ne otvara treći nivo', () => {
    const s = run(initialState(), sel('WIZZ-BEG-DTM'), sel('WIZZ-DTM-VIE'));
    const v = computeView(g, s);
    expect(v.activePath.map((r) => r.id)).toEqual(['WIZZ-BEG-DTM', 'WIZZ-DTM-VIE']);
    expect(v.routes.some((x) => x.route.from === 'VIE')).toBe(false); // nema VIE→LTN
    expect(v.routes.find((x) => x.route.id === 'WIZZ-DTM-LTN')!.role).toBe('level2-muted');
    expect(v.activeDestination).toBe('VIE');
  });

  it('linija iz odredišta drugog nivoa se ignoriše', () => {
    const s1 = run(initialState(), sel('WIZZ-BEG-DTM'), sel('WIZZ-DTM-VIE'));
    expect(run(s1, sel('WIZZ-VIE-LTN'))).toEqual(s1);
  });

  it('izbor druge linije drugog nivoa menja samo drugi nivo', () => {
    const s = run(initialState(), sel('WIZZ-BEG-DTM'), sel('WIZZ-DTM-VIE'), sel('WIZZ-DTM-LTN'));
    expect(s).toEqual({ origin: 'BEG', level1: 'WIZZ-BEG-DTM', level2: 'WIZZ-DTM-LTN' });
  });

  it('promena direktne linije zamenjuje celu granu bez zaostalih linija', () => {
    const s = run(initialState(), sel('WIZZ-BEG-DTM'), sel('WIZZ-DTM-LTN'), sel('WIZZ-BEG-VIE'));
    expect(s).toEqual({ origin: 'BEG', level1: 'WIZZ-BEG-VIE', level2: null });
    const v = computeView(g, s);
    expect(v.routes.some((x) => x.route.from === 'DTM')).toBe(false);
    expect(v.routes.filter((x) => x.route.from === 'VIE').map((x) => x.route.id)).toEqual(['WIZZ-VIE-LTN']);
  });

  it('nazad, reset i promena polaznog aerodroma', () => {
    const s = run(initialState(), sel('WIZZ-BEG-DTM'), sel('WIZZ-DTM-VIE'));
    expect(run(s, { type: 'back' })).toEqual({ origin: 'BEG', level1: 'WIZZ-BEG-DTM', level2: null });
    expect(run(s, { type: 'back' }, { type: 'back' })).toEqual(initialState('BEG'));
    expect(run(s, { type: 'reset' })).toEqual(initialState('BEG'));
    expect(run(s, { type: 'setOrigin', origin: 'INI' })).toEqual(initialState('INI'));
  });

  it('dozvoljeni su samo Beograd i Niš kao polazni aerodromi', () => {
    expect(run(initialState(), { type: 'setOrigin', origin: 'DTM' })).toEqual(initialState());
  });

  it('linija drugog nivoa koja nije u aktivnoj grani ne može da se izabere', () => {
    const s = run(initialState(), sel('WIZZ-BEG-VIE'));
    expect(run(s, sel('WIZZ-DTM-LTN'))).toEqual(s);
  });

  it('aerodrom na oba nivoa dobija posebnu ulogu', () => {
    // VIE je direktna destinacija iz BEG i odredište DTM→VIE
    const v = computeView(g, run(initialState(), sel('WIZZ-BEG-DTM')));
    expect(v.airportRoles.get('VIE')).toBe('level1-and-level2');
    expect(v.airportRoles.get('LTN')).toBe('level2');
    expect(v.airportRoles.get('BEG')).toBe('origin');
  });
});

describe('pravi podaci (data/curated)', () => {
  const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../../../data/curated');
  const airports = JSON.parse(readFileSync(resolve(dir, 'airports.json'), 'utf8')) as Airport[];
  const routes = JSON.parse(readFileSync(resolve(dir, 'routes.json'), 'utf8')) as Route[];
  const real = new NetworkGraph(airports, routes);

  it.each(['BEG', 'INI'])('%s: svaka direktna destinacija ima drugi nivo', (origin) => {
    const l1 = real.outgoing(origin);
    expect(l1.length).toBeGreaterThan(0);
    for (const r of l1) {
      const l2 = level2Routes(real, { origin, level1: r.id, level2: null });
      expect(l2.length, `${r.id}`).toBeGreaterThan(0);
      expect(l2.every((x) => x.to !== origin)).toBe(true);
    }
  });

  it('nijedna grana ne ostavlja linije prethodne grane', () => {
    let s = initialState('BEG');
    for (const r of real.outgoing('BEG')) {
      s = selectionReducer(real, s, { type: 'selectRoute', routeId: r.id });
      const v = computeView(real, s);
      const froms = new Set(v.routes.map((x) => x.route.from));
      expect([...froms].every((f) => f === 'BEG' || f === r.to)).toBe(true);
    }
  });
});

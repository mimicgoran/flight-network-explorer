import { describe, expect, it } from 'vitest';
import fixture from './fixtures/osrm-route.json';
import { OsrmRouter, parseOsrm } from './roadRoute';

// fixture: stvaran odgovor routing.openstreetmap.de (15. dec 2026), Memmingen (FMM) → Tirol
describe('parseOsrm', () => {
  it('čita km, minute i tačke kao [lat, lon]', () => {
    const r = parseOsrm(fixture as unknown as Parameters<typeof parseOsrm>[0]);
    expect(r.status).toBe('ok');
    if (r.status !== 'ok') return;
    expect(r.route.km).toBeCloseTo(128.272, 3);
    expect(r.route.minutes).toBeCloseTo(5664.2 / 60, 3);
    expect(r.route.points[0][0]).toBeCloseTo(47.987763, 5);
    expect(r.route.points[0][1]).toBeCloseTo(10.239917, 5);
  });
  it('NoRoute → noroute, ostale greške bacaju', () => {
    expect(parseOsrm({ code: 'NoRoute' }).status).toBe('noroute');
    expect(() => parseOsrm({ code: 'TooBig' })).toThrow();
  });
});

describe('OsrmRouter', () => {
  const okResponse = () => new Response(JSON.stringify(fixture), { status: 200 });

  it('šalje lon,lat redosled i kešira rezultat', async () => {
    const urls: string[] = [];
    const router = new OsrmRouter(
      async (u) => { urls.push(String(u)); return okResponse(); },
      null, () => 0, async () => {},
    );
    await router.route(47.9888, 10.239, 47.3, 10.6);
    await router.route(47.9888, 10.239, 47.3, 10.6);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('/routed-car/route/v1/driving/10.23900,47.98880;10.60000,47.30000?');
  });

  it('poštuje razmak od najmanje 1,1 s između zahteva', async () => {
    let t = 0;
    const waits: number[] = [];
    const router = new OsrmRouter(
      async () => okResponse(), null, () => t, async (ms) => { waits.push(ms); t += ms; },
    );
    await router.route(1, 1, 2, 2);
    await router.route(3, 3, 4, 4);
    expect(waits).toEqual([1100]);
  });

  it('HTTP 400 sa NoRoute daje noroute, mrežna greška se prosleđuje', async () => {
    const r1 = new OsrmRouter(async () => new Response('{"code":"NoRoute"}', { status: 400 }), null, () => 0, async () => {});
    expect((await r1.route(1, 1, 2, 2)).status).toBe('noroute');
    const r2 = new OsrmRouter(async () => { throw new Error('offline'); }, null, () => 0, async () => {});
    await expect(r2.route(1, 1, 2, 2)).rejects.toThrow('offline');
  });
});

import { describe, expect, it } from 'vitest';
import { fitView } from './camera';

const full = { width: 1000, height: 800, free: { left: 0, right: 1000, top: 0, bottom: 800 } };

describe('fitView', () => {
  it('centrira na sredinu tačaka kad je ceo ekran slobodan', () => {
    const p = fitView([[40, 10], [50, 20]], full);
    expect(p.lat).toBeCloseTo(45, 6);
    expect(p.lng).toBeCloseTo(15, 6);
  });
  it('veći raspon traži veću visinu kamere', () => {
    const a = fitView([[44, 18], [46, 22]], full, { minAlt: 0 });
    const b = fitView([[35, 0], [58, 34]], full, { minAlt: 0 });
    expect(b.altitude).toBeGreaterThan(a.altitude);
  });
  it('panel desno pomera kameru na istok, da tačke budu levo od panela', () => {
    const p = fitView([[40, 10], [50, 20]], { ...full, free: { ...full.free, right: 650 } });
    expect(p.lng).toBeGreaterThan(15);
  });
  it('poštuje minimalnu visinu', () => {
    expect(fitView([[45, 20], [45.01, 20.01]], full, { minAlt: 0.35 }).altitude).toBe(0.35);
  });
});

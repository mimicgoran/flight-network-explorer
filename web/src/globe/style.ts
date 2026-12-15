import type { AirportRole } from '../network/selection';
import type { ArcRole } from './GlobeView';

// Jedno mesto za sve boje. Konačna paleta se bira posle poređenja prototipova (Faza 6).
export const palette = {
  background: '#070b16',
  ocean: '#0d1628',
  land: '#1a2740',
  landStroke: '#2d4066',
  atmosphere: '#3a6ea5',
  origin: '#ffffff',
  level1: '#4cc9f0',
  level2: '#f78fb3',
  active: '#ffd166',
  place: '#7bf1a8',
  /** pin traženog mesta */
  pin: '#ff3b4e',
};

export const routeColor: Record<ArcRole, string> = {
  level1: 'rgba(76, 201, 240, 0.85)',
  'level1-active': palette.active,
  'level1-muted': 'rgba(76, 201, 240, 0.16)',
  level2: 'rgba(247, 143, 179, 0.85)',
  'level2-active': palette.active,
  'level2-muted': 'rgba(247, 143, 179, 0.14)',
  path: 'rgba(123, 241, 168, 0.6)',
  'path-active': palette.active,
};

// Debljina luka u ugaonim stepenima; deblji lukovi se lakše biraju klikom i dodirom.
export const routeStroke: Record<ArcRole, number> = {
  level1: 0.32,
  'level1-active': 0.55,
  'level1-muted': 0.22,
  level2: 0.26,
  'level2-active': 0.55,
  'level2-muted': 0.18,
  path: 0.32,
  'path-active': 0.55,
};

export const airportColor: Record<AirportRole | 'path', string> = {
  origin: palette.origin,
  level1: palette.level1,
  level2: palette.level2,
  'level1-and-level2': palette.level1,
  path: palette.place,
};

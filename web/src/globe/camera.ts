// Kadar kamere koji obuhvata zadate tačke, uzimajući u obzir deo ekrana koji pokrivaju paneli.
// Globe.gl kamera: PerspectiveCamera (vertikalni ugao 50°), udaljena od centra Zemlje (1 + altitude) poluprečnika.

export interface Viewport {
  width: number;
  height: number;
  /** slobodan deo ekrana (bez gornje trake i panela), u pikselima */
  free: { left: number; right: number; top: number; bottom: number };
}

export interface Pov {
  lat: number;
  lng: number;
  altitude: number;
}

const HALF_FOV_V = (50 / 2) * (Math.PI / 180);
const RAD = Math.PI / 180;

/**
 * Visina kamere iznad površine (u poluprečnicima) pri kojoj se tačka udaljena `theta` radijana
 * od centra kadra vidi pod uglom `phi` od ose kamere: tan(phi) = sin(theta) / (1 + h - cos(theta)).
 */
function altitudeFor(theta: number, tanPhi: number): number {
  return Math.sin(theta) / tanPhi + Math.cos(theta) - 1;
}

export function fitView(
  points: readonly [number, number][],
  vp: Viewport,
  { margin = 1.15, minAlt = 0.3, maxAlt = 2.5 } = {},
): Pov {
  const lats = points.map((p) => p[0]);
  const lons = points.map((p) => p[1]);
  const lat0 = (Math.min(...lats) + Math.max(...lats)) / 2;
  const lon0 = (Math.min(...lons) + Math.max(...lons)) / 2;
  const halfLat = ((Math.max(...lats) - Math.min(...lats)) / 2) * RAD * margin;
  const halfLon = ((Math.max(...lons) - Math.min(...lons)) / 2) * RAD * Math.cos(lat0 * RAD) * margin;

  const tanV = Math.tan(HALF_FOV_V);
  const tanH = tanV * (vp.width / vp.height);
  const fw = Math.max(0.2, (vp.free.right - vp.free.left) / vp.width);
  const fh = Math.max(0.2, (vp.free.bottom - vp.free.top) / vp.height);

  const h = Math.min(
    maxAlt,
    Math.max(minAlt, altitudeFor(halfLat, tanV * fh), altitudeFor(halfLon, tanH * fw)),
  );

  // pomeri kameru tako da tačke budu u sredini slobodnog dela ekrana
  const dx = ((vp.free.left + vp.free.right) / 2 - vp.width / 2) / (vp.width / 2); // -1..1, + je desno
  const dy = ((vp.free.top + vp.free.bottom) / 2 - vp.height / 2) / (vp.height / 2); // + je dole
  const shiftLon = Math.atan(dx * tanH * h) / RAD / Math.cos(lat0 * RAD);
  const shiftLat = Math.atan(dy * tanV * h) / RAD;
  return { lat: lat0 + shiftLat, lng: lon0 - shiftLon, altitude: h };
}

/** Slobodan deo ekrana na osnovu stvarnih panela na stranici. */
export function currentViewport(): Viewport {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const small = width <= 720;
  const header = document.querySelector('.topbar')?.getBoundingClientRect();
  const panel = document.querySelector('.panel')?.getBoundingClientRect();
  const top = header ? header.bottom + 8 : 0;
  let right = width;
  let bottom = height;
  if (panel) {
    if (small) bottom = Math.max(top + 100, panel.top - 8);
    else right = Math.max(width * 0.4, panel.left - 8);
  }
  return { width, height, free: { left: 0, right, top, bottom } };
}

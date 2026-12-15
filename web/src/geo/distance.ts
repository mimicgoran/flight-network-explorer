import { Geodesic } from 'geographiclib-geodesic';

/**
 * Geodetska (vazdušna) udaljenost na elipsoidu WGS 84, Karney-jev algoritam.
 * Ovo NIJE dužina vizuelnog luka na globusu, niti drumska udaljenost.
 */
export function geodesicKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = Geodesic.WGS84.Inverse(lat1, lon1, lat2, lon2, Geodesic.DISTANCE);
  return (r.s12 ?? 0) / 1000;
}

/** Tačke duž geodetske linije (za crtanje isprekidane veze na globusu). */
export function geodesicPoints(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  segments = 64,
): [number, number][] {
  const line = Geodesic.WGS84.InverseLine(
    lat1,
    lon1,
    lat2,
    lon2,
    Geodesic.LATITUDE | Geodesic.LONGITUDE | Geodesic.DISTANCE_IN,
  );
  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const p = line.Position((line.s13 * i) / segments, Geodesic.LATITUDE | Geodesic.LONGITUDE);
    pts.push([p.lat2!, p.lon2!]);
  }
  return pts;
}

// Tekstovi interfejsa. Aplikacija je samo na engleskom (odluka 15. 12. 2026).
export type Lang = 'en';

const en = {
  appName: 'FlightNetwork Explorer',
  tagline: 'Wizz Air network from Serbia',
  origin: 'Departure airport',
  back: 'Back',
  reset: 'Start view',
  directDestinations: 'Direct destinations',
  onwardFrom: (city: string) => `Onward from: ${city}`,
  pickDirect: 'Pick a direct route on the globe or from the list.',
  pickOnward: 'Pick a second-level route to see the full path.',
  routes: 'routes',
  legend: 'Legend',
  legendOrigin: 'Departure airport',
  legendLevel1: 'Direct route',
  legendLevel2: 'Second-level route',
  legendActive: 'Selected path',
  legendPlace: 'Searched place',
  dataAsOf: 'Data as of',
  sources: 'Sources',
  disclaimer:
    'Shows route connectivity only, not whether a connection is feasible (times, tickets, transit). Arcs are not actual flight paths and distances are great-circle, except the marked road route to the searched place. Data may be incomplete or outdated.',
  loading: 'Loading data…',
  loadError: 'Could not load data.',
  km: 'km',
  close: 'Close',
  info: 'Details',
  about: 'Info',
  osmCredit: '© OpenStreetMap contributors',
  wizzSnapshot: 'Wizz Air (network snapshot)',
  searchPlaceholder: 'Search a place',
  search: 'Search',
  searching: 'Searching…',
  noResults: 'No results. Try another name.',
  searchError: 'Search is unavailable right now. Please try again shortly.',
  pickResult: 'Pick the exact place:',
  osmAttribution: 'Search: © OpenStreetMap contributors (Nominatim)',
  place: 'Searched place',
  removePin: 'Remove pin',
  distanceFrom: (airport: string) => `Great-circle distance from ${airport}`,
  pickRouteForDistance: 'Pick a route to see the great-circle distance from its destination airport to this place.',
  airDistanceNote: 'Geodesic distance (WGS 84), not by road.',
  nearestTitle: 'Nearest Wizz airport and how to get there:',
  toPlace: 'straight-line',
  byRoad: 'by road',
  roadFrom: (airport: string) => `By road from ${airport}`,
  driveTime: (d: string) => `about ${d} driving`,
  roadNote: 'Car route on the OSM road network (OSRM). Time is an estimate without traffic or breaks.',
  roadLoading: 'Calculating road route…',
  roadNoRoute: 'No road route found (e.g. an island or no road). Showing the straight line.',
  roadError: 'The road routing service is unavailable right now. Showing the straight line.',
  roadTooFar: (km: string) => `The place is more than ${km} km from the airport, so no road route is calculated.`,
  roadAttribution: 'Road routes: © OpenStreetMap contributors, FOSSGIS OSRM',
  fixTheMap: 'Report a map error',
  atOrigin: 'The place is at the departure airport.',
  noConnection: (n: number) => `No connection with at most ${n} flights.`,
  legs: (n: number) => (n === 1 ? 'direct flight' : `${n} flights, ${n - 1} ${n - 1 === 1 ? 'stop' : 'stops'}`),
  connectionsNote: 'Shows the connection with the fewest flights. Connection feasibility (times, tickets) is not checked.',
};

export const dictionaries = { en };
export type Dict = typeof en;

export function formatKm(km: number, _lang: Lang): string {
  return new Intl.NumberFormat('en-GB', {
    maximumFractionDigits: 0,
  }).format(km);
}

export function formatDate(iso: string, _lang: Lang): string {
  const d = new Date(`${iso}T00:00:00`);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDuration(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  const h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} min` : `${m} min`;
}

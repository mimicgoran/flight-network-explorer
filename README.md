# FlightNetwork Explorer

**An interactive 3D web GIS application for exploring the Wizz Air route network from Serbia.**

FlightNetwork Explorer visualises every direct Wizz Air route from Belgrade (BEG) and Niš (INI) on a 3D globe. Users can follow the network one step further, search for any place in the world, and see how to reach it from Serbia: which flights lead to the nearest airport and how far the final stretch is by road.

![FlightNetwork Explorer: direct Wizz Air routes from Belgrade](docs/images/start-view.jpg)

> **Status:** working prototype, tested locally. Public deployment on GitHub Pages is in preparation.

---

## Features

- **Two departure airports.** Switch between Belgrade (default) and Niš. The camera frames itself so that every direct route is visible.
- **Two-level network exploration.**
  1. All direct routes from the selected airport are drawn as arcs on the globe.
  2. Clicking a direct route reveals the onward routes from its destination (the return flight is hidden).
  3. Clicking a second-level route highlights the full two-flight path. Exploration intentionally stops at two levels to keep the view readable.
- **Place search.** Search for any city, village or landmark (OpenStreetMap Nominatim). The place is marked with a pin and the camera zooms to the route.
- **"How do I get there?"** For a searched place, the app finds the nearest Wizz Air airport and the connection from the selected departure airport with the fewest flights (at most three).
- **Road distance to the destination.** The last stretch from the arrival airport to the searched place is calculated on the OpenStreetMap road network (OSRM), with distance and an estimated driving time. If routing is unavailable, the app falls back to the geodesic (straight-line) distance on the WGS 84 ellipsoid.
- **Responsive interface.** Works on desktop and mobile, with a collapsible information panel, legend and destination list.

## What the application does *not* do

FlightNetwork Explorer shows **network connectivity only**. It does not check schedules, connection times, ticket availability or prices. Two connected routes do not mean that a transfer is possible on a given day. Arcs are visual links, not actual flight paths.

## Tech stack

| Area | Technology |
| --- | --- |
| Front end | React 19, TypeScript, Vite |
| 3D globe | [Globe.gl](https://globe.gl/) (Three.js) |
| Geodesy | [geographiclib-geodesic](https://geographiclib.sourceforge.io/) (Karney's algorithms, WGS 84) |
| Geocoding | [Nominatim](https://nominatim.org/) (OpenStreetMap) |
| Road routing | [OSRM](https://project-osrm.org/) public server operated by [FOSSGIS](https://routing.openstreetmap.de/about.html) |
| Data pipeline | Python, pandas, airportsdata, geographiclib |
| Testing | Vitest (web), pytest (pipeline) |

The application is fully static: no backend, no database and no API keys.

## How it works

```
Wizz Air network snapshot ─┐
OurAirports (coordinates) ─┼─► Python pipeline ─► validated JSON ─► static web app (React + Globe.gl)
Manual overrides ──────────┘   clean · merge · validate                │
                                                                       ├─► Nominatim (place search)
                                                                       └─► OSRM (road route)
```

1. **Data pipeline** (`pipeline/build_dataset.py`) cleans the raw network snapshot, enriches airports with OurAirports coordinates, ICAO codes and time zones, applies documented manual overrides (for example, confirmed cancellations), and validates coordinates, codes, duplicates and referential integrity. Output is written **only if validation passes**, together with a validation report.
2. **Network model** (`web/src/network`) loads the curated data into a directed graph and implements the two-level exploration rules and a breadth-first search for the connection with the fewest flights (ties broken by the shortest total distance).
3. **Globe view** (`web/src/globe`) renders arcs, airports, labels (with collision avoidance), the search pin and the road or geodesic line to the searched place.
4. **External services** are called only on explicit user action, rate-limited to one request per second and cached in the browser, in line with the usage policies of Nominatim and the FOSSGIS routing server.

## Data

| | Snapshot of 14 Dec 2026 |
| --- | --- |
| Airports | 191 |
| Directed routes | 2,598 |
| Direct routes from Belgrade | 30 |
| Direct routes from Niš | 3 |

- **Routes:** a snapshot of the Wizz Air route map taken at a single point in time. Seasonal and announced routes are included; routes confirmed as cancelled are excluded through documented overrides. The raw snapshot is **not** published in this repository; only the curated dataset is.
- **Airports:** [OurAirports](https://ourairports.com/data/) (public domain); time zones from [airportsdata](https://pypi.org/project/airportsdata/) (MIT).
- **Country borders:** [Natural Earth](https://www.naturalearthdata.com/) (public domain).
- **Search and road routing:** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL.

Data may be incomplete or outdated. Always check the airline's official website before travelling.

## Getting started

### Web application

Requires Node.js 22.12 or newer.

```bash
cd web
npm install
npm run dev      # http://localhost:5173/flight-network-explorer/
npm test         # unit tests
npm run build    # production build in web/dist
```

### Rebuilding the dataset (optional)

Requires Python 3 (tested with 3.13) and a local copy of the network snapshot, which is not included in the repository.

```bash
python -m venv .venv
.venv\Scripts\activate          # Windows (macOS/Linux: source .venv/bin/activate)
pip install -r pipeline/requirements.txt
python pipeline/build_dataset.py --wizz ../wizzair_network.json
python -m pytest pipeline/tests
```

See [docs/data-update.md](docs/data-update.md) for the full update procedure.

## Project structure

```
data/
  curated/        validated dataset used by the app (airports, routes, metadata, validation report)
  manual/         documented manual overrides, each with a source
pipeline/         Python data pipeline and tests
web/
  src/network/    directed graph, exploration rules, connection search
  src/globe/      Globe.gl view, camera framing, colours
  src/geo/        geocoding, road routing, geodesic distance
  src/ui/         application shell, info panel, legend, search
docs/             research notes, data model and update procedure
```

> The documents in `docs/` are currently written in Serbian.

## Disclaimer

This is an independent portfolio project. It is **not affiliated with, endorsed by or sponsored by Wizz Air**. All trademarks belong to their respective owners.

## License

The source code is released under the [MIT License](LICENSE). Route data is not covered by this license; third-party data remains subject to the terms of its respective sources listed above.

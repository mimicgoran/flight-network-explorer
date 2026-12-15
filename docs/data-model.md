# Model podataka

Koordinatni sistem: WGS 84 (EPSG:4326). Udaljenosti u kilometrima, geodetski (Karney).

## airports.json

| Polje | Tip | Opis |
|---|---|---|
| `id` | string | jedinstveni identifikator (IATA kod iz Wizz snimka) |
| `iata` | string | IATA kod |
| `icao` | string/null | ICAO kod (OurAirports) |
| `name` | string | pun naziv aerodroma (OurAirports) |
| `label` | string | kratak naziv za prikaz (Wizz) |
| `city` | string | grad (OurAirports `municipality`) |
| `country` | string | ISO 3166-1 alpha-2 |
| `country_name` | string | naziv države |
| `lat`, `lon` | number | koordinate (prednost OurAirports) |
| `timezone` | string/null | IANA vremenska zona |

## routes.json

Usmerena veza: `from` → `to`. Linija u suprotnom smeru je **zaseban zapis** i ne podrazumeva se.

| Polje | Tip | Opis |
|---|---|---|
| `id` | string | `WIZZ-{from}-{to}` |
| `from`, `to` | string | `airports.id` |
| `airline` | string | `Wizz Air` |
| `operator` | string/null | W6/W9/W4 kada je poznato |
| `status` | string | `scheduled`, `new`, `no_dates_on_sale` |
| `next_departure` | date/null | sledeći datum leta u snimku |
| `is_new` | bool | Wizz oznaka nove linije |
| `distance_km` | number | geodetska dužina linije |
| `days`, `duration_min` | null | nisu dostupni u izvoru |
| `source`, `snapshot_date` | string | poreklo zapisa |
| `verified_at` | date/null | datum ručne provere |

## meta.json

Datum snimka i izgradnje, broj zapisa, izvori, značenje statusa i upozorenje za prikaz u aplikaciji.

## Pravila dva nivoa (za Fazu 3)

- Nivo 1: `routes` gde je `from` = izabrani polazni aerodrom.
- Nivo 2: `routes` gde je `from` = odredište izabrane linije nivoa 1, bez linije nazad ka polaznom aerodromu.
- Klik na nivo 2 nikada ne učitava nove linije.

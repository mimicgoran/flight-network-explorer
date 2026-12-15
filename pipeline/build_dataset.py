"""Priprema podataka za FlightNetwork Explorer.

Ulaz:
  - snimak Wizz Air mreže (wizzair_network.json, format: metadata/airports/routes)
  - OurAirports airports.csv (javni domen) za ICAO, pun naziv i grad
  - airportsdata (MIT) za vremensku zonu
  - data/manual/overrides.json za ručne, dokumentovane odluke

Izlaz (data/curated/):
  - airports.json, routes.json, meta.json
  - validation_report.md

Ako validacija ne prođe, postojeći fajlovi u data/curated/ ostaju netaknuti
(zadržava se poslednja ispravna verzija).

Primer:
  python pipeline/build_dataset.py --wizz ../wizzair_network.json \
      --ourairports data/raw/airports.csv
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import tempfile
import urllib.request
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from pathlib import Path

import pandas as pd
from geographiclib.geodesic import Geodesic

OURAIRPORTS_URL = (
    "https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv"
)
AIRLINE = "Wizz Air"
ORIGINS = ("BEG", "INI")
NO_DATE_SENTINEL = "1900-01-01"
IATA_RE = re.compile(r"^[A-Z0-9]{3}$")

STATUS_SCHEDULED = "scheduled"  # postoji sledeći datum leta u prodaji
STATUS_NEW = "new"  # Wizz označava liniju kao novu
STATUS_NO_DATES = "no_dates_on_sale"  # u snimku nema datuma (1900-01-01)


@dataclass
class Report:
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errors


# ---------------------------------------------------------------- čišćenje


def clean_text(value: str | None) -> str | None:
    """Uklanja nove redove i višestruke razmake iz naziva."""
    if value is None:
        return None
    return re.sub(r"\s+", " ", value).strip()


def canonical(code: str, aliases: dict[str, str]) -> str:
    return aliases.get(code, code)


def route_status(start: str, is_new: bool) -> str:
    if start.startswith(NO_DATE_SENTINEL):
        return STATUS_NO_DATES
    if is_new:
        return STATUS_NEW
    return STATUS_SCHEDULED


def geodesic_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Geodetska udaljenost na WGS 84 elipsoidu (Karney), u kilometrima."""
    return Geodesic.WGS84.Inverse(lat1, lon1, lat2, lon2)["s12"] / 1000.0


# ---------------------------------------------------------------- učitavanje


def load_ourairports(path: Path) -> dict[str, dict]:
    df = pd.read_csv(path, keep_default_na=False, dtype=str)
    df = df[df["iata_code"].str.len() == 3]
    # Kad više zapisa deli IATA kod, prednost imaju aerodromi sa redovnim saobraćajem.
    df = df.assign(_rank=(df["scheduled_service"] != "yes").astype(int))
    df = df.sort_values(["iata_code", "_rank"]).drop_duplicates("iata_code")
    return {
        r.iata_code: {
            "icao": r.icao_code or r.gps_code or None,
            "name": r.name,
            "city": r.municipality or None,
            "country": r.iso_country,
            "lat": float(r.latitude_deg),
            "lon": float(r.longitude_deg),
        }
        for r in df.itertuples()
    }


def load_timezones() -> dict[str, str]:
    try:
        import airportsdata
    except ImportError:
        return {}
    return {k: v["tz"] for k, v in airportsdata.load("IATA").items() if v.get("tz")}


def ensure_ourairports(path: Path) -> Path:
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(OURAIRPORTS_URL, path)
    return path


# ---------------------------------------------------------------- izgradnja


def build(
    wizz: dict,
    ourairports: dict[str, dict],
    timezones: dict[str, str],
    overrides: dict,
    checked_at: str,
) -> tuple[list[dict], list[dict], dict, Report]:
    rep = Report()
    meta_in = wizz.get("metadata", {})
    aliases: dict[str, str] = meta_in.get("physicalAirportAliases", {}) or {}
    snapshot = meta_in.get("snapshotDate")

    # ručno: Wizz kod -> IATA kod pod kojim je isti aerodrom u OurAirports
    enrich_alias: dict[str, str] = {}
    for item in overrides.get("airports", []):
        if not item.get("source_url"):
            rep.errors.append(f"Ručna odluka bez izvora: {item}")
            continue
        enrich_alias[item["code"]] = item["ourairports_iata"]

    # --- aerodromi
    airports: dict[str, dict] = {}
    for a in wizz["airports"]:
        code = canonical(a["iata"], aliases)
        if code in airports:
            continue  # alias istog fizičkog aerodroma
        if not IATA_RE.match(code):
            rep.errors.append(f"Neispravan IATA kod: {code!r}")
            continue
        lat, lon = a.get("latitude"), a.get("longitude")
        if lat is None or lon is None or not (-90 <= lat <= 90 and -180 <= lon <= 180):
            rep.errors.append(f"{code}: neispravne koordinate ({lat}, {lon})")
            continue
        if lat == 0 and lon == 0:
            rep.errors.append(f"{code}: koordinate 0,0")
            continue
        lookup = [code] + [k for k, v in aliases.items() if v == code]
        if code in enrich_alias:
            lookup.insert(0, enrich_alias[code])
        oa = next((ourairports[c] for c in lookup if c in ourairports), {})
        if not oa:
            rep.warnings.append(f"{code}: nije pronađen u OurAirports (nema ICAO ni punog naziva)")
        elif oa["country"] and oa["country"] != a.get("countryCode"):
            rep.warnings.append(
                f"{code}: država se razlikuje (Wizz {a.get('countryCode')}, OurAirports {oa['country']})"
            )
        if oa:
            # OurAirports ima precizan položaj aerodroma; Wizz ponekad daje koordinate grada.
            d = geodesic_km(lat, lon, oa["lat"], oa["lon"])
            if d > 10:
                rep.notes.append(
                    f"{code}: Wizz koordinate odstupaju {d:.1f} km, korišćene su OurAirports"
                )
            lat, lon = oa["lat"], oa["lon"]
        airports[code] = {
            "id": code,
            "iata": code,
            "icao": oa.get("icao"),
            "name": oa.get("name") or clean_text(a.get("shortName")),
            "label": clean_text(a.get("shortName")),
            "city": oa.get("city") or clean_text(a.get("shortName")),
            "country": a.get("countryCode"),
            "country_name": clean_text(a.get("countryName")),
            "lat": round(lat, 6),
            "lon": round(lon, 6),
            "timezone": timezones.get(code),
        }
    if aliases:
        rep.notes.append(
            "Spojeni kodovi istog fizičkog aerodroma: "
            + ", ".join(f"{k}→{v}" for k, v in aliases.items())
        )

    # --- ručne odluke
    excluded: dict[tuple[str, str], dict] = {}
    for o in overrides.get("routes", []):
        if not o.get("source_url"):
            rep.errors.append(f"Ručna odluka bez izvora: {o}")
            continue
        if o.get("action") == "exclude":
            excluded[(o["origin"], o["destination"])] = o
            if o.get("both_directions"):
                excluded[(o["destination"], o["origin"])] = o

    # --- linije
    routes: dict[tuple[str, str], dict] = {}
    for r in wizz["routes"]:
        if not r.get("isDirectFlight", True):
            continue
        o = canonical(r["origin"], aliases)
        d = canonical(r["destination"], aliases)
        if o == d:
            rep.warnings.append(f"Linija sama na sebe odbačena: {o}")
            continue
        if o not in airports or d not in airports:
            rep.errors.append(f"Linija {o}→{d} pokazuje na nepoznat aerodrom")
            continue
        key = (o, d)
        if key in excluded:
            continue
        start = (r.get("operationStartDate") or NO_DATE_SENTINEL)[:10]
        rec = {
            "id": f"WIZZ-{o}-{d}",
            "from": o,
            "to": d,
            "airline": AIRLINE,
            "operator": None,  # W6/W9/W4 nije dostupno u snimku
            "status": route_status(start, bool(r.get("isNew"))),
            "next_departure": None if start == NO_DATE_SENTINEL else start,
            "is_new": bool(r.get("isNew")),
            "distance_km": round(
                geodesic_km(
                    airports[o]["lat"], airports[o]["lon"], airports[d]["lat"], airports[d]["lon"]
                ),
                1,
            ),
            "days": None,
            "duration_min": None,
            "source": "wizz_snapshot",
            "snapshot_date": snapshot,
            "verified_at": None,
        }
        prev = routes.get(key)
        if prev is None:
            routes[key] = rec
        else:
            # duplikat nastao spajanjem aliasa: zadrži najraniji poznati datum
            dates = [x for x in (prev["next_departure"], rec["next_departure"]) if x]
            prev["next_departure"] = min(dates) if dates else None
            prev["is_new"] = prev["is_new"] or rec["is_new"]
            prev["status"] = route_status(prev["next_departure"] or NO_DATE_SENTINEL, prev["is_new"])

    for (o, d), info in excluded.items():
        rep.notes.append(f"Izostavljeno ručno: {o}→{d} ({info.get('reason', '')})")

    # --- samo aerodromi koji učestvuju u mreži
    used = {c for k in routes for c in k}
    unused = sorted(set(airports) - used)
    if unused:
        rep.notes.append(f"Aerodromi bez linija, izostavljeni: {', '.join(unused)}")
    airports = {k: v for k, v in airports.items() if k in used}

    validate_network(airports, routes, rep)

    meta = {
        "airline": AIRLINE,
        "snapshot_date": snapshot,
        "built_at": checked_at,
        "airport_count": len(airports),
        "route_count": len(routes),
        "origins": list(ORIGINS),
        "sources": [
            {
                "name": "Wizz Air mapa mreže (snimak)",
                "url": meta_in.get("sourceUrl"),
                "note": "Snimak u jednom trenutku, nije proveren red letenja.",
            },
            {
                "name": "OurAirports",
                "url": "https://ourairports.com/data/",
                "license": "Public Domain",
            },
            {
                "name": "airportsdata",
                "url": "https://pypi.org/project/airportsdata/",
                "license": "MIT",
            },
        ],
        "status_values": {
            STATUS_SCHEDULED: "Ima sledeći datum leta u snimku",
            STATUS_NEW: "Wizz Air je označio liniju kao novu",
            STATUS_NO_DATES: "U snimku nema datuma u prodaji (npr. sezonska linija van sezone)",
        },
        "disclaimer": (
            "Linije prikazuju topološku povezanost, ne stvarne putanje aviona niti "
            "izvodljivost presedanja. Podaci mogu biti nepotpuni ili zastareli."
        ),
    }
    out_routes = sorted(routes.values(), key=lambda x: (x["from"], x["to"]))
    out_airports = sorted(airports.values(), key=lambda x: x["id"])
    return out_airports, out_routes, meta, rep


def validate_network(airports: dict, routes: dict, rep: Report) -> None:
    out: dict[str, set[str]] = {}
    for o, d in routes:
        out.setdefault(o, set()).add(d)
    for origin in ORIGINS:
        if origin not in airports:
            rep.errors.append(f"Polazni aerodrom {origin} ne postoji u podacima")
            continue
        level1 = out.get(origin, set())
        if not level1:
            rep.errors.append(f"{origin}: nema nijedne direktne linije")
            continue
        for dest in sorted(level1):
            if not out.get(dest):
                rep.warnings.append(f"{origin}→{dest}: odredište nema odlaznih linija (drugi nivo prazan)")
    for (o, d), r in routes.items():
        if r["distance_km"] < 50:
            rep.warnings.append(f"{o}→{d}: sumnjivo kratka linija ({r['distance_km']} km)")
    one_way = sorted((o, d) for o, d in routes if (d, o) not in routes)
    if one_way:
        rep.notes.append(
            f"Linije samo u jednom smeru: {len(one_way)} (graf je usmeren, to je dozvoljeno)"
        )


# ---------------------------------------------------------------- izveštaj


def render_report(airports: list[dict], routes: list[dict], meta: dict, rep: Report) -> str:
    by_from: dict[str, list[dict]] = {}
    for r in routes:
        by_from.setdefault(r["from"], []).append(r)
    names = {a["id"]: a["label"] for a in airports}
    lines = [
        "# Izveštaj o validaciji podataka",
        "",
        f"- Snimak: {meta['snapshot_date']}",
        f"- Izgrađeno: {meta['built_at']}",
        f"- Aerodroma: {meta['airport_count']}, linija: {meta['route_count']}",
        f"- Rezultat: {'PROŠLO' if rep.ok else 'NIJE PROŠLO'}",
        "",
    ]
    for origin in ORIGINS:
        lvl1 = by_from.get(origin, [])
        lvl2 = {
            (r2["from"], r2["to"])
            for r in lvl1
            for r2 in by_from.get(r["to"], [])
            if r2["to"] != origin
        }
        lines += [
            f"## {origin}: {len(lvl1)} direktnih linija, {len(lvl2)} linija drugog nivoa",
            "",
            "| Odredište | Naziv | Status | Sledeći let | km | Odlaznih iz odredišta |",
            "|---|---|---|---|---|---|",
        ]
        for r in lvl1:
            lines.append(
                f"| {r['to']} | {names.get(r['to'], '')} | {r['status']} | "
                f"{r['next_departure'] or '-'} | {r['distance_km']:.0f} | {len(by_from.get(r['to'], []))} |"
            )
        lines.append("")
    for title, items in (("Greške", rep.errors), ("Upozorenja", rep.warnings), ("Napomene", rep.notes)):
        lines += [f"## {title} ({len(items)})", ""]
        lines += [f"- {x}" for x in items] or ["- nema"]
        lines.append("")
    return "\n".join(lines)


# ---------------------------------------------------------------- main


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--wizz", type=Path, required=True)
    p.add_argument("--ourairports", type=Path, default=Path("data/raw/airports.csv"))
    p.add_argument("--overrides", type=Path, default=Path("data/manual/overrides.json"))
    p.add_argument("--out", type=Path, default=Path("data/curated"))
    args = p.parse_args(argv)

    wizz = json.loads(args.wizz.read_text(encoding="utf-8"))
    ourairports = load_ourairports(ensure_ourairports(args.ourairports))
    overrides = (
        json.loads(args.overrides.read_text(encoding="utf-8")) if args.overrides.exists() else {}
    )
    checked_at = datetime.now(timezone.utc).date().isoformat()

    airports, routes, meta, rep = build(wizz, ourairports, load_timezones(), overrides, checked_at)
    report = render_report(airports, routes, meta, rep)

    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "validation_report.md").write_text(report, encoding="utf-8")
    if not rep.ok:
        print(report)
        print("\nValidacija NIJE prošla. Zadržana je prethodna verzija podataka.", file=sys.stderr)
        return 1

    # atomično: prvo u privremeni folder, pa zamena
    with tempfile.TemporaryDirectory(dir=args.out.parent) as tmp:
        tmp_dir = Path(tmp)
        for name, obj in (("airports.json", airports), ("routes.json", routes), ("meta.json", meta)):
            (tmp_dir / name).write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
        for name in ("airports.json", "routes.json", "meta.json"):
            shutil.move(str(tmp_dir / name), args.out / name)
    print(f"OK: {meta['airport_count']} aerodroma, {meta['route_count']} linija → {args.out}")
    print(f"Upozorenja: {len(rep.warnings)}. Detalji: {args.out / 'validation_report.md'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

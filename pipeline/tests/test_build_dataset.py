import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from build_dataset import (  # noqa: E402
    STATUS_NEW,
    STATUS_NO_DATES,
    STATUS_SCHEDULED,
    build,
    clean_text,
    geodesic_km,
)


def airport(iata, lat, lon, country="RS", name=None):
    return {
        "iata": iata,
        "latitude": lat,
        "longitude": lon,
        "shortName": name or iata,
        "countryCode": country,
        "countryName": country,
    }


def route(o, d, start="2026-12-20T10:00:00", new=False, direct=True):
    return {
        "origin": o,
        "destination": d,
        "operationStartDate": start,
        "isNew": new,
        "isDirectFlight": direct,
    }


def make(routes, airports=None, aliases=None, overrides=None):
    airports = airports or [
        airport("BEG", 44.8184, 20.3091),
        airport("INI", 43.3373, 21.8537),
        airport("DTM", 51.5183, 7.6122, "DE"),
        airport("VIE", 48.1103, 16.5697, "AT"),
    ]
    wizz = {
        "metadata": {"snapshotDate": "2026-12-14", "physicalAirportAliases": aliases or {}},
        "airports": airports,
        "routes": routes,
    }
    return build(wizz, {}, {}, overrides or {}, "2026-12-14")


BASE = [route("BEG", "DTM"), route("DTM", "BEG"), route("INI", "DTM"), route("DTM", "VIE")]


def test_clean_text_removes_newlines():
    assert clean_text("Berlin Brandenburg\n  ") == "Berlin Brandenburg"


def test_geodesic_beg_dtm_reasonable():
    # BEG–DTM je oko 1.200 km
    assert 1150 < geodesic_km(44.8184, 20.3091, 51.5183, 7.6122) < 1250


def test_directed_graph_no_implicit_return():
    _, routes, _, rep = make(BASE)
    pairs = {(r["from"], r["to"]) for r in routes}
    assert ("DTM", "VIE") in pairs
    assert ("VIE", "DTM") not in pairs
    assert rep.ok


def test_statuses():
    _, routes, _, _ = make(
        BASE
        + [route("BEG", "VIE", start="1900-01-01T00:00:00"), route("VIE", "BEG", new=True)]
    )
    st = {(r["from"], r["to"]): r["status"] for r in routes}
    assert st[("BEG", "VIE")] == STATUS_NO_DATES
    assert st[("VIE", "BEG")] == STATUS_NEW
    assert st[("BEG", "DTM")] == STATUS_SCHEDULED


def test_alias_merge_dedupes_routes():
    airports = [
        airport("BEG", 44.8184, 20.3091),
        airport("INI", 43.3373, 21.8537),
        airport("BSL", 47.60, 7.52, "FR"),
        airport("MLH", 47.60, 7.53, "FR"),
    ]
    routes = [
        route("BEG", "BSL", start="2026-12-20"),
        route("BEG", "MLH", start="2026-12-18"),
        route("MLH", "BEG"),
        route("INI", "MLH"),
    ]
    ap, rs, _, rep = make(routes, airports, aliases={"BSL": "MLH"})
    assert {a["id"] for a in ap} == {"BEG", "INI", "MLH"}
    beg_mlh = [r for r in rs if r["from"] == "BEG" and r["to"] == "MLH"]
    assert len(beg_mlh) == 1
    assert beg_mlh[0]["next_departure"] == "2026-12-18"
    assert rep.ok


def test_override_excludes_both_directions():
    ov = {
        "routes": [
            {
                "origin": "BEG",
                "destination": "DTM",
                "action": "exclude",
                "both_directions": True,
                "source_url": "https://example.org",
            }
        ]
    }
    _, routes, _, rep = make(BASE + [route("BEG", "VIE")], overrides=ov)
    pairs = {(r["from"], r["to"]) for r in routes}
    assert ("BEG", "DTM") not in pairs and ("DTM", "BEG") not in pairs
    assert rep.ok


def test_override_without_source_is_error():
    ov = {"routes": [{"origin": "BEG", "destination": "DTM", "action": "exclude"}]}
    _, _, _, rep = make(BASE, overrides=ov)
    assert not rep.ok


def test_bad_coordinates_fail():
    airports = [airport("BEG", 44.8, 20.3), airport("INI", 43.3, 21.8), airport("DTM", 0, 0)]
    _, _, _, rep = make([route("BEG", "DTM"), route("INI", "DTM")], airports)
    assert not rep.ok


def test_unknown_airport_fails():
    _, _, _, rep = make(BASE + [route("BEG", "XXX")])
    assert not rep.ok


def test_missing_origin_fails():
    _, _, _, rep = make([route("BEG", "DTM"), route("DTM", "VIE")])
    assert not rep.ok  # INI nema linija


def test_non_direct_skipped():
    _, routes, _, _ = make(BASE + [route("BEG", "VIE", direct=False)])
    assert ("BEG", "VIE") not in {(r["from"], r["to"]) for r in routes}

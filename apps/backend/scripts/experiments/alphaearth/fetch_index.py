"""Query the public Source Cooperative AlphaEarth Foundations V1 GeoParquet index
for all COG tiles intersecting Central Java (all 35 regencies) and the Semarang-Demak grid.

Run with: uv run --no-project --with duckdb python apps/backend/scripts/experiments/alphaearth/fetch_index.py
"""

from __future__ import annotations

import json
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[5]
OUT = ROOT / "realdata" / "alphaearth"
OUT.mkdir(parents=True, exist_ok=True)
INDEX_URL = "https://data.source.coop/tge-labs/aef/v1/annual/aef_index.parquet"

# Central Java ADM2 bbox (from apps/backend/data/regions.geojson, padded 0.05 deg)
JATENG_BBOX = (108.50, -8.26, 111.75, -5.68)
# Semarang-Demak Module B grid bbox (UTM 49S 415000..465000 E, 9215000..9245000 N -> WGS84)
SEMARANG_BBOX = (110.22, -7.12, 110.72, -6.80)


def main() -> None:
    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs;")

    years = con.execute(
        f"SELECT year, COUNT(*) AS n FROM read_parquet('{INDEX_URL}') GROUP BY year ORDER BY year"
    ).fetchall()
    print("Available years:", years, flush=True)

    w, s, e, n = JATENG_BBOX
    q = f"""
        SELECT fid, crs, path, year, utm_zone,
               utm_west, utm_south, utm_east, utm_north,
               wgs84_west, wgs84_south, wgs84_east, wgs84_north,
               location
        FROM read_parquet('{INDEX_URL}')
        WHERE wgs84_east >= {w} AND wgs84_west <= {e}
          AND wgs84_north >= {s} AND wgs84_south <= {n}
        ORDER BY year, path
    """
    res = con.execute(q)
    out_cols = [d[0] for d in res.description]
    rows = [dict(zip(out_cols, r)) for r in res.fetchall()]
    print(f"Total Central Java intersecting tiles (all years): {len(rows)}", flush=True)
    if rows:
        print("Sample row:", rows[0], flush=True)

    sw, ss, se, sn = SEMARANG_BBOX
    smg = [
        r for r in rows
        if r["wgs84_east"] >= sw and r["wgs84_west"] <= se
        and r["wgs84_north"] >= ss and r["wgs84_south"] <= sn
    ]
    print(f"Semarang-Demak intersecting tiles (all years): {len(smg)}", flush=True)
    by_year: dict[int, list[dict]] = {}
    for r in smg:
        by_year.setdefault(int(r["year"]), []).append(r)
    for yr in sorted(by_year):
        print(f"  Semarang {yr}: {len(by_year[yr])} tile(s) -> {[x['utm_zone'] for x in by_year[yr]]}")

    jateng_by_year: dict[int, list[dict]] = {}
    for r in rows:
        jateng_by_year.setdefault(int(r["year"]), []).append(r)
    for yr in sorted(jateng_by_year):
        print(f"  Jateng {yr}: {len(jateng_by_year[yr])} tile(s)")

    payload = {
        "index_url": INDEX_URL,
        "available_years": [{"year": int(y), "tiles": int(c)} for y, c in years],
        "jateng_bbox": JATENG_BBOX,
        "semarang_bbox": SEMARANG_BBOX,
        "jateng_tiles": rows,
        "semarang_tiles": smg,
    }
    out_path = OUT / "jateng_tiles.json"
    out_path.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
    print("Wrote", out_path)


if __name__ == "__main__":
    main()

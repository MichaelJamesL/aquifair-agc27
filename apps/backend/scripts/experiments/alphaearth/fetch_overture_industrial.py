"""Fetch OpenStreetMap-derived industrial land-use polygons across Central Java from
Overture Maps (release 2026-11-18.0, theme=base/type=land_use, subtype='industrial')
directly from S3 via DuckDB -- zero Overpass rate limits, identical OSM lineage.

Run with: uv run --no-project --with duckdb python apps/backend/scripts/experiments/alphaearth/fetch_overture_industrial.py
"""

from __future__ import annotations

import json
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[5]
OUT = ROOT / "realdata" / "alphaearth" / "gt" / "overture_jateng_industrial.geojson"
OUT.parent.mkdir(parents=True, exist_ok=True)

RELEASE = "2026-11-18.0"
BBOX = (108.50, -8.25, 111.75, -6.35)
PARQUET = f"s3://overturemaps-us-west-2/release/{RELEASE}/theme=base/type=land_use/*"


def main() -> None:
    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2';")
    x0, y0, x1, y1 = BBOX
    rows = con.execute(f"""
        SELECT id, subtype, class, names.primary, ST_AsGeoJSON(geometry::GEOMETRY)
        FROM read_parquet('{PARQUET}', hive_partitioning=1)
        WHERE bbox.xmax >= {x0} AND bbox.xmin <= {x1}
          AND bbox.ymax >= {y0} AND bbox.ymin <= {y1}
          AND (subtype = 'industrial' OR class = 'industrial')
    """).fetchall()
    features = [
        {
            "type": "Feature",
            "properties": {"id": rid, "subtype": sub, "class": cls, "name": name},
            "geometry": json.loads(geom),
        }
        for rid, sub, cls, name, geom in rows
        if geom
    ]
    collection = {"type": "FeatureCollection", "release": RELEASE, "features": features}
    OUT.write_text(json.dumps(collection), encoding="utf-8")
    print(f"Wrote {len(features)} industrial land_use polygons -> {OUT} ({OUT.stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    main()

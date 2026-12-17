"""Fetch public ground-truth datasets for AlphaEarth Spikes 1 & 2 into realdata/alphaearth/gt/.

1. OSM Semarang buildings & classes (factory, warehouse, hotel, mall, hospital, residential) + non-built polygons.
2. OSM Central Java industrial polygons (same Overpass query as build_regency_estimates.py, plus building=industrial).
3. Impact Observatory 10 m LULC (2017-2023) over the Semarang Module B grid via Planetary Computer STAC (anonymous SAS).
"""

from __future__ import annotations

import json
import os
import time
from pathlib import Path

import numpy as np
import rasterio
import requests
from rasterio.enums import Resampling
from rasterio.windows import from_bounds

os.environ.setdefault("GDAL_HTTP_TIMEOUT", "60")
os.environ.setdefault("GDAL_HTTP_MAX_RETRY", "5")
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")

ROOT = Path(__file__).resolve().parents[5]
OUT = ROOT / "realdata" / "alphaearth" / "gt"
OUT.mkdir(parents=True, exist_ok=True)

UA = {"User-Agent": "aquifair-alphaearth-exp/0.1"}
OVERPASS_URLS = [
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
]

# Semarang Module B grid (build_leads.py exact bounds & shape)
BOUNDS = (415000, 9215000, 465000, 9245000)
SHAPE = (3000, 5000)
SMG_BBOX_STR = "-7.09,110.22,-6.79,110.72"  # south,west,north,east


def overpass_query(body: str, dest: Path) -> None:
    if dest.exists() and dest.stat().st_size > 1000:
        print("Cached:", dest, f"({dest.stat().st_size / 1e6:.2f} MB)", flush=True)
        return
    last_err: Exception | None = None
    for url in OVERPASS_URLS:
        for attempt in range(3):
            try:
                t0 = time.time()
                r = requests.post(url, data={"data": body}, headers=UA, timeout=300)
                r.raise_for_status()
                dest.write_text(r.text, encoding="utf-8")
                data = r.json()
                print(
                    f"Fetched {dest.name} from {url} in {time.time() - t0:.1f}s "
                    f"({len(data.get('elements', []))} elements, {dest.stat().st_size / 1e6:.2f} MB)",
                    flush=True,
                )
                return
            except Exception as exc:
                last_err = exc
                print(f"  Retry {attempt + 1} on {url} failed: {exc}", flush=True)
                time.sleep(5)
    raise RuntimeError(f"Overpass query failed for {dest.name}: {last_err}")


def fetch_osm_semarang() -> None:
    # 1. Tagged buildings and water-using classes in Semarang-Demak
    body_cls = f"""
    [out:json][timeout:180];
    (
      way["building"~"^(industrial|factory|manufacture|warehouse|hotel|retail|mall|supermarket|hospital|commercial|apartments|house|residential)$"]({SMG_BBOX_STR});
      relation["building"~"^(industrial|factory|manufacture|warehouse|hotel|retail|mall|supermarket|hospital|commercial)$"]({SMG_BBOX_STR});
      way["industrial"]({SMG_BBOX_STR});
      way["man_made"="works"]({SMG_BBOX_STR});
      way["tourism"~"^(hotel|resort)$"]({SMG_BBOX_STR});
      way["shop"~"^(mall|department_store|supermarket)$"]({SMG_BBOX_STR});
      way["amenity"="hospital"]({SMG_BBOX_STR});
      way["landuse"~"^(industrial|retail|commercial|residential)$"]({SMG_BBOX_STR});
      relation["landuse"="industrial"]({SMG_BBOX_STR});
    );
    out tags geom;
    """
    overpass_query(body_cls, OUT / "osm_semarang_classes.json")


def fetch_osm_jateng_industrial() -> None:
    # Fast bbox query covering Central Java (filtered to exact ADM2 polygons during rasterization)
    body_ind = """
    [out:json][timeout:180];
    (
      way["landuse"="industrial"](-8.25,108.52,-6.40,111.72);
      relation["landuse"="industrial"](-8.25,108.52,-6.40,111.72);
    );
    out tags geom;
    """
    overpass_query(body_ind, OUT / "osm_jateng_industrial.json")


def fetch_io_lulc_semarang() -> None:
    dest = OUT / "io_lulc_semarang_2017_2023.npz"
    if dest.exists() and dest.stat().st_size > 100_000:
        print("Cached:", dest, f"({dest.stat().st_size / 1e6:.2f} MB)", flush=True)
        return
    stac = "https://planetarycomputer.microsoft.com/api/stac/v1/search"
    token = requests.get(
        "https://planetarycomputer.microsoft.com/api/sas/v1/token/io-lulc-annual-v02", timeout=60
    ).json()["token"]
    body = {
        "collections": ["io-lulc-annual-v02"],
        "bbox": [110.27, -7.08, 110.72, -6.80],
        "datetime": "2017-01-01/2023-12-31",
        "limit": 50,
    }
    items = requests.post(stac, json=body, timeout=60).json()["features"]
    by_year: dict[int, dict] = {}
    for it in items:
        yr = int(it["properties"]["start_datetime"][:4])
        # Pick UTM 49S tile (49M) covering Semarang
        if "49M" in it["id"] or yr not in by_year:
            by_year[yr] = it
    out: dict[str, np.ndarray] = {}
    for yr in sorted(by_year):
        href = by_year[yr]["assets"]["data"]["href"]
        with rasterio.open(f"{href}?{token}") as ds:
            assert ds.crs.to_epsg() == 32749, ds.crs
            win = from_bounds(*BOUNDS, transform=ds.transform)
            arr = ds.read(1, window=win, out_shape=SHAPE, resampling=Resampling.nearest).astype(np.uint8)
            out[f"y{yr}"] = arr
            print(f"  IO LULC {yr}: shape={arr.shape}, built_share={(arr == 7).mean():.3f}", flush=True)
    np.savez_compressed(dest, **out)
    print("Wrote", dest, f"({dest.stat().st_size / 1e6:.2f} MB)", flush=True)


def main() -> None:
    fetch_io_lulc_semarang()
    fetch_osm_semarang()
    fetch_osm_jateng_industrial()


if __name__ == "__main__":
    main()

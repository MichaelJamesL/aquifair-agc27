"""Download 2023 AlphaEarth V1 embeddings across all 35 regencies of Central Java
using the COG 40 m internal overview (overview_level=1, 4x downsampled -> 2048x2048
per tile), assembled into one north-up EPSG:32749 40 m int8 memmap grid.

Why 40 m COG overview?
  - Native 10 m across all of Central Java (~32,800 km2) is ~21 GB/yr uncompressed.
  - AlphaEarth embeddings are linearly composable across spatial scales; 40 m overview
    covers all 35 regencies (~340 km x 205 km -> 5125 x 8500 px) in ~2.8 GB int8
    (only land pixels populated; streamed cleanly in ~2-3 min over S3 HTTPS).
"""

from __future__ import annotations

import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.enums import Resampling
from rasterio.warp import reproject

ROOT = Path(__file__).resolve().parents[5]
DATA = ROOT / "apps" / "backend" / "data"
AEF_DIR = ROOT / "realdata" / "alphaearth"
OUT = AEF_DIR / "jateng_40m"
OUT.mkdir(parents=True, exist_ok=True)

PIX = 40.0  # meters, UTM 49S
GDAL_ENV = {
    "GDAL_DISABLE_READDIR_ON_OPEN": "EMPTY_DIR",
    "GDAL_HTTP_TIMEOUT": "60",
    "GDAL_HTTP_MAX_RETRY": "5",
    "GDAL_HTTP_RETRY_DELAY": "3",
    "CPL_VSIL_CURL_ALLOWED_EXTENSIONS": ".tiff,.tif",
}


def s3_to_https(path: str) -> str:
    return path.replace(
        "s3://us-west-2.opendata.source.coop/",
        "https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/",
    )


def build_regency_grid() -> tuple[np.ndarray, list[str], dict]:
    """Rasterize the 35 Central Java ADM2 polygons onto a north-up 40 m EPSG:32749 grid."""
    regions = json.loads((DATA / "regions.geojson").read_text(encoding="utf-8"))
    to_utm = Transformer.from_crs(4326, 32749, always_xy=True).transform

    all_x: list[float] = []
    all_y: list[float] = []
    polys_by_id: list[tuple[str, list]] = []
    for f in regions["features"]:
        rid = f["properties"]["region_id"]
        g = f["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else list(g["coordinates"])
        polys_by_id.append((rid, polys))
        for poly in polys:
            # Exclude far-north Karimunjawa island from main mainland bounding box? Keep all if < 9365000,
            # or include everything -- Karimunjawa is tiny (~70 km2) at -5.85 S (~9350000 N).
            # Check lat: mainland Central Java ends at ~-6.40 S (~9293000 N). Keep mainland + Karimunjawa!
            xs, ys = to_utm(*zip(*poly[0], strict=True))
            # Clip bounding extent to mainland + near islands (lat >= -8.25, lat <= -6.30) to avoid 80 km of open Java Sea!
            if max(ys) > 9300000:
                continue
            all_x.extend(xs)
            all_y.extend(ys)

    x0 = float(np.floor(min(all_x) / 1000.0) * 1000.0)
    x1 = float(np.ceil(max(all_x) / 1000.0) * 1000.0)
    y0 = float(np.floor(min(all_y) / 1000.0) * 1000.0)
    y1 = float(np.ceil(max(all_y) / 1000.0) * 1000.0)
    w = int(round((x1 - x0) / PIX))
    h = int(round((y1 - y0) / PIX))

    def ring_px(coords: list[tuple[float, float]]) -> np.ndarray:
        xs, ys = to_utm(*zip(*coords, strict=True))
        return np.round(np.column_stack([(np.array(xs) - x0) / PIX, (y1 - np.array(ys)) / PIX])).astype(np.int32)

    reg_mask = np.zeros((h, w), dtype=np.uint8)
    ids = [rid for rid, _ in polys_by_id]
    # Paint each feature into a temporary mask (outer - holes) so holes never erase enclave cities!
    # Also paint regencies (3301..3329) before cities (3371..3376) so enclaves always sit cleanly inside.
    order = sorted(range(len(polys_by_id)), key=lambda k: polys_by_id[k][0])
    for k in order:
        idx = k + 1
        _rid, polys = polys_by_id[k]
        feat_mask = np.zeros((h, w), dtype=np.uint8)
        for poly in polys:
            xs, ys = to_utm(*zip(*poly[0], strict=True))
            if max(ys) > 9300000:
                continue
            cv2.fillPoly(feat_mask, [ring_px(poly[0])], 1)
            for hole in poly[1:]:
                cv2.fillPoly(feat_mask, [ring_px(hole)], 0)
        reg_mask[feat_mask == 1] = idx

    for idx, rid in enumerate(ids, start=1):
        assert (reg_mask == idx).any(), f"Regency {rid} has 0 pixels!"

    meta = {"x0": x0, "y0": y0, "x1": x1, "y1": y1, "pix": PIX, "h": h, "w": w, "region_ids": ids}
    return reg_mask, ids, meta


def read_tile_band_reproject(
    url: str,
    band_idx: int,
    dst_transform: rasterio.Affine,
    dst_shape: tuple[int, int],
) -> tuple[int, np.ndarray]:
    for attempt in range(4):
        try:
            with rasterio.Env(**GDAL_ENV):
                with rasterio.open(url, overview_level=1) as src:
                    arr = src.read(band_idx)
                    # Build exact overview affine transform (preserving south-up if e > 0)
                    scale_x = src.width / arr.shape[1]
                    scale_y = src.height / arr.shape[0]
                    src_tr = src.transform * rasterio.Affine.scale(scale_x, scale_y)
                    dst = np.full(dst_shape, -128, dtype=np.int8)
                    reproject(
                        source=arr,
                        destination=dst,
                        src_transform=src_tr,
                        src_crs=src.crs,
                        src_nodata=-128,
                        dst_transform=dst_transform,
                        dst_crs="EPSG:32749",
                        dst_nodata=-128,
                        resampling=Resampling.nearest,
                    )
                    return band_idx - 1, dst
        except Exception:
            if attempt == 3:
                raise
            time.sleep(2 * (attempt + 1))
    raise AssertionError("unreachable")


def main(year: int = 2023) -> None:
    reg_mask, ids, meta = build_regency_grid()
    h, w = meta["h"], meta["w"]
    land = reg_mask > 0
    land_pixels = int(land.sum())
    print(f"Central Java 40 m grid: {h} x {w} ({land_pixels:,} land pixels = {land_pixels * PIX * PIX / 1e6:.0f} km2)", flush=True)

    meta_path = OUT / f"jateng_40m_{year}_meta.json"
    mask_path = OUT / f"jateng_40m_regmask.npy"
    emb_path = OUT / f"jateng_40m_{year}_land.npy"
    coords_path = OUT / f"jateng_40m_land_rc.npy"

    if emb_path.exists() and meta_path.exists() and mask_path.exists():
        print("Cached:", emb_path, f"({emb_path.stat().st_size / 1e6:.1f} MB)")
        return

    # Save ONLY land pixels! (32,800 km2 / 1600 m2 = ~20.5M pixels x 64 B = ONLY ~1.31 GB!)
    land_r, land_c = np.nonzero(land)
    np.save(mask_path, reg_mask)
    np.save(coords_path, np.column_stack([land_r, land_c]).astype(np.int16))
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Filter tiles that actually overlap mainland Central Java land pixels
    idx_data = json.loads((AEF_DIR / "jateng_tiles.json").read_text(encoding="utf-8"))
    to_utm49 = Transformer.from_crs(4326, 32749, always_xy=True)
    x0, y0, x1, y1 = meta["x0"], meta["y0"], meta["x1"], meta["y1"]

    tiles_yr = [t for t in idx_data["jateng_tiles"] if int(t["year"]) == year]
    needed_tiles = []
    for t in tiles_yr:
        # Check overlap with mainland bbox using WGS84 corners transformed to UTM 49S
        cx = [t["wgs84_west"], t["wgs84_east"], t["wgs84_west"], t["wgs84_east"]]
        cy = [t["wgs84_south"], t["wgs84_south"], t["wgs84_north"], t["wgs84_north"]]
        ux, uy = to_utm49.transform(cx, cy)
        tx0, tx1, ty0, ty1 = min(ux), max(ux), min(uy), max(uy)
        if tx1 < x0 or tx0 > x1 or ty1 < y0 or ty0 > y1:
            continue
        # Check if any land pixel falls in this tile box
        c_lo = max(0, int((tx0 - x0) // PIX))
        c_hi = min(w, int((tx1 - x0) // PIX) + 1)
        r_lo = max(0, int((y1 - ty1) // PIX))
        r_hi = min(h, int((y1 - ty0) // PIX) + 1)
        if land[r_lo:r_hi, c_lo:c_hi].any():
            needed_tiles.append((t, (r_lo, r_hi, c_lo, c_hi)))

    print(f"Mainland Central Java {year}: {len(needed_tiles)} intersecting tiles (out of {len(tiles_yr)})", flush=True)

    # Allocate land-only int8 memmap: (land_pixels, 64) = ~1.3 GB!
    tmp = OUT / f"jateng_40m_{year}_land.tmp.npy"
    emb = np.lib.format.open_memmap(tmp, mode="w+", dtype=np.int8, shape=(land_pixels, 64))
    emb[:] = -128

    # Map (r, c) -> flat land index for fast assignment
    flat_idx = np.full((h, w), -1, dtype=np.int32)
    flat_idx[land_r, land_c] = np.arange(land_pixels, dtype=np.int32)

    t_all = time.time()
    for ti, (tile, (r_lo, r_hi, c_lo, c_hi)) in enumerate(needed_tiles, start=1):
        url = s3_to_https(tile["path"])
        sub_h, sub_w = r_hi - r_lo, c_hi - c_lo
        sub_tr = rasterio.Affine(PIX, 0.0, x0 + c_lo * PIX, 0.0, -PIX, y1 - r_lo * PIX)
        sub_fidx = flat_idx[r_lo:r_hi, c_lo:c_hi]
        sub_land = sub_fidx >= 0
        target_ids = sub_fidx[sub_land]
        print(
            f"  [{ti}/{len(needed_tiles)}] {tile['utm_zone']} {Path(tile['path']).name} "
            f"({sub_h}x{sub_w}, {len(target_ids):,} land px)...",
            flush=True,
        )
        t_tile = time.time()
        with ThreadPoolExecutor(max_workers=16) as pool:
            futs = [pool.submit(read_tile_band_reproject, url, b, sub_tr, (sub_h, sub_w)) for b in range(1, 65)]
            for fut in futs:
                b0, band_arr = fut.result()
                vals = band_arr[sub_land]
                ok = vals != -128
                if ok.any():
                    emb[target_ids[ok], b0] = vals[ok]
        print(f"    done in {time.time() - t_tile:.1f}s", flush=True)

    valid_share = float((emb[:, 0] != -128).mean())
    emb.flush()
    del emb
    tmp.replace(emb_path)
    print(f"Saved {emb_path.name}: {land_pixels:,} land px, valid={valid_share:.4f}, total {time.time() - t_all:.1f}s", flush=True)


if __name__ == "__main__":
    yr = int(sys.argv[1]) if len(sys.argv) > 1 else 2023
    main(yr)

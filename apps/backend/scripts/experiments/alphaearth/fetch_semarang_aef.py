"""Download the exact Semarang-Demak Module B grid (UTM 49S, 415000..465000 E,
9215000..9245000 N, 3000 x 5000 px at 10 m, NORTH-UP row 0 = 9245000 N) from
Source Cooperative AlphaEarth V1 COGs for years 2022-2025.

Critical COG details discovered via inspection:
  - Interleave is BAND (64 bands, zstd-compressed 1024x1024 blocks) -> parallelize across bands!
  - Transform has positive Y pixel step (+10.0, SOUTH-UP) -> flip vertically to NORTH-UP!
Saves channel-last int8 .npy files (3000, 5000, 64) = 960 MB/year for memmap access.
"""

from __future__ import annotations

import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import Window

ROOT = Path(__file__).resolve().parents[5]
AEF_DIR = ROOT / "realdata" / "alphaearth"
OUT = AEF_DIR / "semarang_10m"
OUT.mkdir(parents=True, exist_ok=True)

# Exact build_leads.py grid (EPSG:32749, 10 m, NORTH-UP: row 0 = Y1 = 9245000 N)
X0, Y0, X1, Y1 = 415000.0, 9215000.0, 465000.0, 9245000.0
H, W = 3000, 5000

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


def compute_window(src: rasterio.DatasetReader, ix0: float, iy0: float, ix1: float, iy1: float) -> tuple[Window, bool]:
    """Compute exact integer pixel window for [ix0..ix1, iy0..iy1] regardless of north-up or south-up transform."""
    tr = src.transform
    south_up = tr.e > 0
    c0 = int(round((ix0 - tr.c) / tr.a))
    c1 = int(round((ix1 - tr.c) / tr.a))
    if south_up:
        # y = tr.f + row * tr.e (tr.e = +10)
        r0 = int(round((iy0 - tr.f) / tr.e))
        r1 = int(round((iy1 - tr.f) / tr.e))
    else:
        # y = tr.f + row * tr.e (tr.e = -10)
        r0 = int(round((iy1 - tr.f) / tr.e))
        r1 = int(round((iy0 - tr.f) / tr.e))
    return Window(c0, r0, c1 - c0, r1 - r0), south_up


def read_one_band(url: str, band_idx: int, win: Window, south_up: bool) -> tuple[int, np.ndarray]:
    for attempt in range(4):
        try:
            with rasterio.Env(**GDAL_ENV):
                with rasterio.open(url) as src:
                    arr = src.read(band_idx, window=win)
                    if south_up:
                        arr = arr[::-1, :]  # flip to NORTH-UP
                    return band_idx - 1, arr
        except Exception as exc:
            if attempt == 3:
                raise
            time.sleep(2 * (attempt + 1))
    raise AssertionError("unreachable")


def fetch_year(year: int, tiles: list[dict]) -> Path:
    dest = OUT / f"aef_semarang_{year}.npy"
    if dest.exists() and dest.stat().st_size == H * W * 64 + 128:
        print(f"Cached: {dest.name} ({dest.stat().st_size / 1e6:.1f} MB)", flush=True)
        return dest

    t0 = time.time()
    print(f"Fetching Semarang 10 m AlphaEarth {year} from {len(tiles)} tile(s)...", flush=True)
    tmp = OUT / f"aef_semarang_{year}.tmp.npy"
    out = np.lib.format.open_memmap(tmp, mode="w+", dtype=np.int8, shape=(H, W, 64))
    out[:] = -128

    for tile in tiles:
        url = s3_to_https(tile["path"])
        ix0 = max(X0, float(tile["utm_west"]))
        ix1 = min(X1, float(tile["utm_east"]))
        iy0 = max(Y0, float(tile["utm_south"]))
        iy1 = min(Y1, float(tile["utm_north"]))
        if ix1 <= ix0 or iy1 <= iy0:
            continue
        with rasterio.Env(**GDAL_ENV):
            with rasterio.open(url) as src:
                assert src.crs.to_epsg() == 32749, src.crs
                win, south_up = compute_window(src, ix0, iy0, ix1, iy1)
                # Sanity check geographic alignment of top-left (north-west) pixel
                nw_row = int(win.row_off + win.height - 1) if south_up else int(win.row_off)
                nw_x, nw_y = src.xy(nw_row, int(win.col_off))
                assert abs(nw_x - (ix0 + 5.0)) < 1.0, (nw_x, ix0)
                assert abs(nw_y - (iy1 - 5.0)) < 1.0, (nw_y, iy1)

        dst_c0 = int(round((ix0 - X0) / 10.0))
        dst_r0 = int(round((Y1 - iy1) / 10.0))
        rh, cw = int(win.height), int(win.width)
        print(
            f"  Tile {int(ix0)}..{int(ix1)} E ({rh}x{cw} px, south_up={south_up}) -> dst[{dst_r0}:{dst_r0+rh}, {dst_c0}:{dst_c0+cw}]",
            flush=True,
        )
        t_tile = time.time()
        done = 0
        with ThreadPoolExecutor(max_workers=16) as pool:
            futs = [pool.submit(read_one_band, url, b, win, south_up) for b in range(1, 65)]
            for fut in futs:
                b0, band_arr = fut.result()
                out[dst_r0 : dst_r0 + rh, dst_c0 : dst_c0 + cw, b0] = band_arr
                done += 1
                if done % 16 == 0:
                    print(f"    bands {done}/64 ({time.time() - t_tile:.1f}s)", flush=True)

    valid_share = float((out[:, :, 0] != -128).mean())
    out.flush()
    del out
    tmp.replace(dest)
    print(f"  Saved {dest.name}: valid={valid_share:.4f} in {time.time() - t0:.1f}s", flush=True)
    return dest


def main(years: list[int]) -> None:
    idx = json.loads((AEF_DIR / "jateng_tiles.json").read_text(encoding="utf-8"))
    for yr in years:
        tiles = [t for t in idx["semarang_tiles"] if int(t["year"]) == yr]
        assert tiles, f"No tiles found for {yr}"
        fetch_year(yr, tiles)


if __name__ == "__main__":
    yrs = [int(a) for a in sys.argv[1:]] or [2022, 2023, 2024, 2025]
    main(yrs)

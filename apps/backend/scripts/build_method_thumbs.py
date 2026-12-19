"""Cut the small pictures used in the diagrams on the Methods page. All of it is real project data.

The module B window is chosen by rule: the 2.4 km square with the most new roofs among those that hold no lead and no
site check, so the public page never shows a place on the inspectors' list.
Writes apps/web/public/methods/*.webp.
Usage: uv run --no-project --with numpy --with opencv-python-headless --with pyproj --with pillow \
         python scripts/build_method_thumbs.py <realdata/semarang folder> <aef_semarang_2025.npy>
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from pyproj import Transformer

DATA = Path(__file__).resolve().parents[1] / "data"
OUT = Path(__file__).resolve().parents[2] / "web" / "public" / "methods"
REAL, AEF = Path(sys.argv[1]), Path(sys.argv[2])
LEADS = REAL / "leads"
X0, Y0, PIX, SHAPE = 415_000, 9_245_000, 10, (3000, 5000)  # same grid as fetch_s2_composites.py
SIDE = 240  # window, pixels
NON_BUILT = [1, 2, 4, 5, 8, 11]  # same classes as build_leads.py
TO_UTM = Transformer.from_crs("EPSG:4326", "EPSG:32749", always_xy=True)

BLUES = ["#e9f1fb", "#aecbec", "#5f97d8", "#2b70c4", "#1450a0"]
PLUMS = ["#f3e4ec", "#d48db8", "#b35a93", "#8a3570", "#561747"]
TAUPES = ["#efe9e3", "#c3b2a1", "#9d8873", "#75604e", "#4b3a2e"]
NO_DATA, SEA, NAVY = "#d6d6d6", "#cfe0f0", "#0b1f4b"


def rgb(colour: str) -> np.ndarray:
    return np.array([int(colour[i : i + 2], 16) for i in (1, 3, 5)], float)


def ramp(values: np.ndarray, low: float, high: float, colours: list[str]) -> np.ndarray:
    t = np.clip((np.nan_to_num(values, nan=low) - low) / (high - low), 0, 1) * (len(colours) - 1)
    stops = np.array([rgb(c) for c in colours])
    k = np.minimum(t.astype(int), len(colours) - 2)
    return stops[k] + (stops[k + 1] - stops[k]) * (t - k)[..., None]


def save(name: str, image: np.ndarray, size: tuple[int, int], smooth: bool = True) -> None:
    mode = Image.Resampling.LANCZOS if smooth else Image.Resampling.NEAREST
    Image.fromarray(np.clip(image, 0, 255).astype(np.uint8)).resize(size, mode).save(
        OUT / f"{name}.webp", quality=84, method=6
    )


def to_px(lon_lat: np.ndarray) -> np.ndarray:
    x, y = TO_UTM.transform(lon_lat[:, 0], lon_lat[:, 1])
    return np.c_[(np.asarray(x) - X0) / PIX, (Y0 - np.asarray(y)) / PIX]


def stretch(*bands: np.ndarray) -> np.ndarray:
    return np.dstack([(b - np.percentile(b, 1)) / (np.percentile(b, 99) - np.percentile(b, 1)) * 255 for b in bands])


def true_colour(s2: dict[str, np.ndarray], at: tuple[slice, slice]) -> np.ndarray:
    """Same stretch as the chips in build_leads.py, so the years can be compared."""
    image = np.dstack([s2[k][at] for k in ("B04", "B03", "B02")]).astype(float)
    return np.clip((image / 10000 / 0.3) ** (1 / 1.8), 0, 1) * 255


def pick_window() -> tuple[slice, slice]:
    items = json.loads((DATA / "leads.json").read_text(encoding="utf-8"))["items"]
    at = to_px(np.array([[i["lon"], i["lat"]] for i in items])).astype(int)
    listed = np.array(
        [
            bool(i["filters"]["3"]) and i["use_class"] in ("unknown", "factory", "hotel", "mall", "hospital")
            for i in items
        ]
    )
    best = (-1, 0, 0)
    for r in range(0, SHAPE[0] - SIDE, 40):
        for c in range(0, SHAPE[1] - SIDE, 40):
            inside = (at[:, 1] >= r) & (at[:, 1] < r + SIDE) & (at[:, 0] >= c) & (at[:, 0] < c + SIDE)
            if not (inside & listed).any():
                best = max(best, (int(inside.sum()), r, c))
    print(f"window with {best[0]} new roofs, row {best[1]}, column {best[2]}")
    return slice(best[1], best[1] + SIDE), slice(best[2], best[2] + SIDE)


def module_b() -> None:
    window = pick_window()
    for year in (2021, 2023, 2026):
        s2 = np.load(LEADS / f"s2_{year}.npz")
        bands = {k: s2[k][window].astype(float) for k in ("B02", "B03", "B04", "B08", "B11", "B12")}
        save(f"s2-{year}", true_colour(s2, window), (240, 240))
    for name, band in bands.items():  # 2026, the last year read
        save(name.lower(), stretch(band).repeat(3, 2), (120, 120))
    for name, a, b in (("ndvi", "B08", "B04"), ("ndbi", "B11", "B08"), ("mndwi", "B03", "B11")):
        index = (bands[a] - bands[b]) / (bands[a] + bands[b])
        save(name, ramp(index, *np.percentile(index, [2, 98]), BLUES), (120, 120))

    roofs = np.load(LEADS / "roof_p.npz")
    p = {year: roofs[f"y{year}"][window].astype(float) for year in range(2021, 2027)}
    for year, value in p.items():
        save(f"p-{year}", ramp(value, 0, 1, BLUES), (120, 120))
    before = (p[2021] < 0.35) & (p[2022] < 0.35)
    since = [np.all([p[y] >= 0.5 for y in range(start, 2027)], axis=0) for start in range(2023, 2026)]
    mask = cv2.morphologyEx(
        (before & np.any(since, axis=0)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)
    )
    save("candidates", np.where(mask[..., None] == 1, 255.0, rgb(NAVY)), (240, 240))

    prints = np.zeros(SHAPE, np.uint8)
    rings = [to_px(np.array(json.loads(g))) for g in np.load(LEADS / "ms_footprints_500.npz")["geom"]]
    cv2.fillPoly(prints, [np.round(r).astype(np.int32) for r in rings], 1)
    save("roof-labels", np.where(prints[window][..., None] == 1, 255.0, rgb(NAVY)), (240, 240))
    cover = np.load(LEADS / "io_lulc_2017_2023.npz")
    stable = np.all([np.isin(cover[f"y{y}"][window], NON_BUILT) for y in range(2017, 2024)], axis=0)
    save("not-roof-labels", np.where(stable[..., None], 255.0, rgb(NAVY)), (240, 240))

    for year in (2022, 2026):
        vv = np.load(LEADS / f"s1_{year}.npz")["vv_db"][window].astype(float)
        save(f"vv-{year}", stretch(np.clip(vv, *np.percentile(vv, [2, 98]))).repeat(3, 2), (240, 240))

    s2 = np.load(LEADS / "s2_2026.npz")
    save("area", true_colour(s2, (slice(None, None, 8), slice(None, None, 8))), (440, 264))

    aef = np.load(AEF, mmap_mode="r")
    part = np.asarray(aef[window] if aef.shape[-1] == 64 else np.moveaxis(aef[(slice(None), *window)], 0, -1), float)
    flat = part.reshape(-1, 64) - part.reshape(-1, 64).mean(0)
    axes = np.linalg.svd(flat[::7], full_matrices=False)[2][:3]
    save("alphaearth", stretch(*np.moveaxis((flat @ axes.T).reshape(SIDE, SIDE, 3), -1, 0)), (240, 240))

    zones = np.full((*SHAPE, 3), rgb(SEA), np.uint8)
    tint = {
        "safe": "#b0d1f4",
        "vulnerable": "#fbf6ce",
        "critical": "#fad8d8",
        "damaged": "#f2abad",
        "recharge": "#d5f2c6",
    }
    for f in json.loads((DATA / "zones.geojson").read_text(encoding="utf-8"))["features"]:
        for poly in f["geometry"]["coordinates"]:
            shape = np.round(to_px(np.array(poly[0])[:, :2])).astype(np.int32)
            cv2.fillPoly(zones, [shape], rgb(tint[f["properties"]["zone"]]).tolist())
    save("zones", zones[600:2400, 600:4800].astype(float), (280, 120))


def modules_a_and_c() -> None:
    ground = json.loads((DATA / "ground.json").read_text(encoding="utf-8"))
    shape = (ground["ny"], ground["nx"])
    at_sea = np.array([h is None for h in ground["height_m"]]).reshape(shape)

    def grid(values: list[float | None], high: float, colours: list[str]) -> np.ndarray:
        v = np.array([np.nan if x is None else x for x in values], float).reshape(shape)
        image = np.where(np.isnan(v)[..., None], rgb(NO_DATA), ramp(v, 0, high, colours))
        return np.where(at_sea[..., None], rgb(SEA), image)[::-1]  # row 0 is south

    for period in ground["periods"]:
        save(f"sink-{period['key'].replace('_', '-')}", grid(period["mm_yr"], 120, PLUMS), (360, 240), smooth=False)

    built = np.load(LEADS / "io_lulc_2017_2023.npz")["y2023"]
    sea = built == 1
    cells = lambda m: m.reshape(60, 50, 100, 50).mean((1, 3))  # 500 m  # noqa: E731
    share = np.where(cells(sea)[..., None] > 0.5, rgb(SEA), ramp(cells(built == 7), 0, 1, BLUES))
    save("built", share, (400, 240), smooth=False)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    module_b()
    modules_a_and_c()

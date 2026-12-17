"""Build the ground grid behind the Sinking block and Cut the city screens: 120 x 80 cells of 200 m (EPSG:32749).

Layers per cell, row 0 = south. Nothing is smoothed, filled or clamped; a cell without data is null.
  1. sinking rate per period, mm/yr, + = sinking (MEASURED): Sentinel-1 track 76 descending, one viewing direction,
     turned vertical by assuming no sideways motion - realdata/semarang/sx/bundle.npz (D_d1517, D_d1822, D_d2326);
  2. ground height, m: the elevation model delivered with the LiCSAR frame - realdata/semarang/t076/stack.npz (hgt);
  3. soft-clay thickness, m (CALCULATED): the formula of docs/groundwater-audit-latex-v2/code/xs_clay.py, interpolated
     from the six boreholes below and thinned out from 5 to 25 m of ground height. Not measured away from the boreholes;
  4. conservation zone: data/zones.geojson. Rerun this script after digitise_zones.py or fit_coastline.py.
Height and clay are not taken from the bundle: it holds height 0 in every cell without a 2018-22 reading, which puts
full clay under hills.
Sea is ESA WorldCover water (> 50 % of the cell) joined to the open sea. Islets cut off from the mainland count as sea.
Writes data/ground.json and its two entries in data/sources.json.
Usage: uv run --no-project --with numpy --with scipy --with pyproj --with matplotlib python scripts/build_ground.py
       [realdata/semarang folder]
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
from matplotlib.path import Path as MplPath
from pyproj import Transformer
from scipy import ndimage

DATA = Path(__file__).resolve().parents[1] / "data"
REAL = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[3] / "realdata" / "semarang"
EPSG = 32749
TO_UTM = Transformer.from_crs("EPSG:4326", f"EPSG:{EPSG}", always_xy=True)
TO_LL = Transformer.from_crs(f"EPSG:{EPSG}", "EPSG:4326", always_xy=True)

# first and last image of each period
PERIODS = [
    ("2014_17", "2014-2017", "D_d1517", "2014-11-15", "2017-12-29"),
    ("2018_22", "2018-2022", "D_d1822", "2018-01-10", "2022-12-27"),
    ("2023_26", "2023-2026", "D_d2326", "2023-01-08", "2026-10-14"),
]
# lon, lat, cumulative clay (m): Sarah et al. 2020, section A-A', read off the figure (+-1 km). Same list as xs_clay.py.
BOREHOLES = [
    (110.380, -6.965, 45),
    (110.417, -6.987, 40),
    (110.445, -6.975, 75),
    (110.473, -6.960, 100),
    (110.500, -6.940, 105),
    (110.538, -6.945, 115),
]
SOURCES = [
    {
        "id": "SARAH-2020",
        "name": "Sarah et al. 2020: natural compaction of the Semarang-Demak alluvial plain",
        "publisher": "Indonesian Journal on Geoscience 7(3), 273-289",
        "url": "https://doi.org/10.17014/ijog.7.3.273-289",
        "label": "WEAK",
        "accessed": None,
        "note": "Clay thickness at six boreholes on one west-east section, read off a figure: positions are good to "
        "about 1 km. The clay grid between and away from them is interpolated.",
    },
    {
        "id": "ESA-WORLDCOVER",
        "name": "ESA WorldCover 10 m 2021 v200",
        "publisher": "European Space Agency",
        "url": "https://esa-worldcover.org/",
        "label": "MEASURED",
        "accessed": None,
        "note": "CC BY 4.0. Water class: tells sea from land on the 200 m ground grid.",
    },
]


def sea_mask(water: np.ndarray) -> np.ndarray:
    """Water joined to the north edge, minus one-cell channels; land that is cut off from the mainland joins it."""
    labels, _ = ndimage.label(water > 0.5)
    open_sea = np.isin(labels, np.unique(labels[-1][labels[-1] > 0]))
    land, _ = ndimage.label(~ndimage.binary_opening(open_sea))
    return land != np.argmax(np.bincount(land.ravel())[1:]) + 1


def ground_height(stack: Any, e0: float, n0: float, pix: float, shape: tuple[int, int]) -> np.ndarray:
    """Mean of the elevation pixels whose centre is in each cell."""
    a, _, c, _, e, f = stack["transform"]
    rows, cols = np.indices(stack["hgt"].shape)
    east, north = TO_UTM.transform(a * (cols + 0.5) + c, e * (rows + 0.5) + f)
    x, y = ((east - e0) // pix).astype(int), ((north - n0) // pix).astype(int)
    inside = (x >= 0) & (x < shape[1]) & (y >= 0) & (y < shape[0])
    cell = (y * shape[1] + x)[inside]
    count = np.bincount(cell, minlength=shape[0] * shape[1])
    assert count.all(), "a cell has no elevation pixel"
    return (np.bincount(cell, stack["hgt"][inside], len(count)) / count).reshape(shape)


def clay_estimate(lon: np.ndarray, lat: np.ndarray, height: np.ndarray) -> np.ndarray:
    """xs_clay.py: inverse square distance to the boreholes, tapered to nothing between 5 and 25 m of height."""
    holes = np.array(BOREHOLES)
    distance = np.hypot((lon[..., None] - holes[:, 0]) * 110.6, (lat[..., None] - holes[:, 1]) * 110.6)
    weight = 1 / np.maximum(distance, 0.5) ** 2
    return (weight * holes[:, 2]).sum(-1) / weight.sum(-1) * np.clip((25 - height) / 20, 0, 1)


def cells_in(geometry: dict[str, Any], points: np.ndarray, shape: tuple[int, int]) -> np.ndarray:
    """Cells whose centre is inside a polygon, holes left out."""
    out = np.zeros(len(points), bool)
    multi = geometry["type"] == "MultiPolygon"
    for polygon in geometry["coordinates"] if multi else [geometry["coordinates"]]:
        rings = [MplPath(np.c_[TO_UTM.transform(*np.array(r)[:, :2].T)]).contains_points(points) for r in polygon]
        out |= rings[0] & ~np.any(rings[1:], axis=0) if len(rings) > 1 else rings[0]
    return out.reshape(shape)


def cells(values: np.ndarray, digits: int) -> list[float | None]:
    return [None if not np.isfinite(v) else round(float(v), digits) for v in values.ravel()]


def main() -> None:
    b = np.load(REAL / "sx/bundle.npz")
    e0, n0, pix = float(b["E0"]), float(b["N0"]), float(b["PIX"])
    assert int(b["epsg"]) == EPSG
    ny, nx = b["wc_water"].shape
    xx, yy = np.meshgrid(e0 + (np.arange(nx) + 0.5) * pix, n0 + (np.arange(ny) + 0.5) * pix)
    points = np.c_[xx.ravel(), yy.ravel()]
    sea = sea_mask(b["wc_water"])
    height = ground_height(np.load(REAL / "t076/stack.npz"), e0, n0, pix, (ny, nx))
    lon, lat = TO_LL.transform(xx, yy)
    assert np.allclose(clay_estimate(lon, lat, b["H"]), b["clay_m"], atol=0.01), "not the formula of xs_clay.py"
    clay = clay_estimate(lon, lat, height)
    known = b["H"] != 0
    assert np.median(np.abs(height - b["H"])[known]) < 0.5, "heights do not line up with the bundle"

    periods = []
    for key, label, name, start, end in PERIODS:
        rate = np.where(sea, np.nan, b[name])
        hills = rate[(height > 60) & np.isfinite(rate)]
        spread = 1.4826 * np.median(np.abs(hills - np.median(hills)))
        periods.append(
            {
                "key": key,
                "label": label,
                "start": start,
                "end": end,
                "missing_share": round(1 - np.isfinite(rate).sum() / (~sea).sum(), 4),
                "hill_spread_mm_yr": round(float(spread), 1),
                "mm_yr": cells(rate, 1),
            }
        )

    zone = np.full(sea.shape, None, dtype=object)
    for feature in json.loads((DATA / "zones.geojson").read_text(encoding="utf-8"))["features"]:
        zone[cells_in(feature["geometry"], points, sea.shape) & ~sea] = feature["properties"]["zone"]

    boreholes = []
    for n, (hole_lon, hole_lat, thickness) in enumerate(BOREHOLES, 1):
        e, north = TO_UTM.transform(hole_lon, hole_lat)
        x, y = (e - e0) / pix - 0.5, (north - n0) / pix - 0.5
        boreholes.append(
            {
                "id": f"B{n}",
                "lon": hole_lon,
                "lat": hole_lat,
                "x": round(x, 2),
                "y": round(y, 2),
                "clay_m": thickness,
            }
        )

    corners = [(e0, n0), (e0 + nx * pix, n0), (e0, n0 + ny * pix), (e0 + nx * pix, n0 + ny * pix)]
    out = {
        "nx": nx,
        "ny": ny,
        "cell_m": pix,
        "epsg": EPSG,
        "corners": [[round(v, 6) for v in TO_LL.transform(*c)] for c in corners],
        "layers": {
            "sinking": {
                "label": "MEASURED",
                "source_ids": ["LICSAR"],
                "note": "Sentinel-1 track 76, seen from one direction and turned vertical by assuming the ground does "
                "not move sideways. Rates are relative to hills above 60 m, taken as not moving.",
            },
            "height": {
                "label": "MEASURED",
                "source_ids": ["LICSAR"],
                "note": "Elevation model delivered with the radar data. Its survey year is not on record here, so "
                "heights near the coast may already be too high.",
            },
            "clay": {
                "label": "CALCULATED",
                "source_ids": ["SARAH-2020"],
                "note": "An estimate. Interpolated from six boreholes on one west-east section, then thinned out "
                "where the ground rises from 5 to 25 m.",
            },
            "zone": {"label": "OFFICIAL", "source_ids": ["ZONE-2022", "OSM-COAST"], "note": None},
            "sea": {"label": "MEASURED", "source_ids": ["ESA-WORLDCOVER"], "note": None},
        },
        "periods": periods,
        "height_m": cells(np.where(sea, np.nan, height), 1),
        "clay_m": cells(np.where(sea, np.nan, clay), 1),
        "zone": zone.ravel().tolist(),
        "boreholes": boreholes,
    }
    (DATA / "ground.json").write_text(json.dumps(out, separators=(",", ":")) + "\n", encoding="utf-8")
    ids = {s["id"] for s in SOURCES}
    known = [s for s in json.loads((DATA / "sources.json").read_text(encoding="utf-8")) if s["id"] not in ids]
    (DATA / "sources.json").write_text(
        json.dumps([*known, *SOURCES], indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print("land cells", int((~sea).sum()), [(p["key"], p["missing_share"], p["hill_spread_mm_yr"]) for p in periods])


if __name__ == "__main__":
    main()

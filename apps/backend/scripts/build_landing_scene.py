"""Build the files behind the 3D landing page: apps/web/public/landing/{ground.bin,scene.json}.

ground.bin holds one byte per cell and layer on a 240 x 160 grid of 100 m cells (EPSG:32749, row 0 = south), in the
order of LAYERS. The page reads no API, so everything it draws is here.
  height  ground height, 0-255 -> 0-HEIGHT_MAX m: elevation model delivered with the LiCSAR frame
  drop1-3 metres lower than in Nov 2014 at the end of each radar period (Jan 2018, Jan 2023, Oct 2026), 0-255 ->
          0-DROP_MAX: the rates of data/ground.json times their length. Uplift is 0. Gaps take the nearest reading for
          the SHAPE only, see `seen`
  seen    255 where all three periods have a radar reading, else 0: the page paints those cells grey
  land    share of the cell that is not open sea, ESA WorldCover 2021
  built   share of the cell that is built up, ESA WorldCover 2021: one light per LIGHT_HA hectares
  zone    0 none, 1 safe, 2 vulnerable, 3 critical, 4 damaged, 5 recharge
  clay    estimated soft-clay thickness of data/ground.json, 0-255 -> 0-CLAY_MAX m
scene.json holds the 35 region outlines with their declared volume, the 22 pipe blocks, the public lead counts per
district (never lead positions, risk R7) and the figures quoted on the page.
Usage: uv run --no-project --with numpy --with scipy --with pyproj --with shapely python scripts/build_landing_scene.py
       <realdata/semarang folder>
"""

import json
import sys
from collections import Counter
from datetime import date
from itertools import pairwise
from pathlib import Path

import numpy as np
from pyproj import Transformer
from scipy import ndimage
from shapely import contains_xy
from shapely.geometry import shape

DATA = Path(__file__).resolve().parents[1] / "data"
OUT = Path(__file__).resolve().parents[2] / "web" / "public" / "landing"
REAL = Path(sys.argv[1])
NX, NY, PIX = 240, 160, 100.0
E0, N0 = 428000.0, 9220000.0
HEIGHT_MAX, DROP_MAX, CLAY_MAX, LIGHT_HA = 270.0, 1.7, 120.0, 1.0
LAYERS = ["height", "seen", "land", "built", "drop1", "drop2", "drop3", "zone", "clay"]
ZONES = {"safe": 1, "vulnerable": 2, "critical": 3, "damaged": 4, "recharge": 5}


def load(name: str):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def grid_of(values) -> np.ndarray:
    return np.array([np.nan if v is None else v for v in values], float).reshape(80, 120)


def bridged(a: np.ndarray) -> np.ndarray:
    """Cells without a value take the nearest one, then the filled part is softened."""
    empty = np.isnan(a)
    near = ndimage.distance_transform_edt(empty, return_distances=False, return_indices=True)
    full = a[tuple(near)]
    return np.where(empty, ndimage.gaussian_filter(full, 2), full)


def fine(a: np.ndarray, order: int) -> np.ndarray:
    """200 m cells to 100 m cells."""
    rows, cols = np.indices((NY, NX))
    return ndimage.map_coordinates(a, [(rows - 0.5) / 2, (cols - 0.5) / 2], order=order, mode="nearest")


ground = load("ground.json")
east, north = np.meshgrid(E0 + (np.arange(NX) + 0.5) * PIX, N0 + (np.arange(NY) + 0.5) * PIX)
lon, lat = Transformer.from_crs(32749, 4326, always_xy=True).transform(east, north)

stack = np.load(REAL / "t076/stack.npz")
a, _, c, _, e, f = stack["transform"]
height = ndimage.map_coordinates(stack["hgt"], [(lat - f) / e - 0.5, (lon - c) / a - 0.5], order=1, mode="nearest")

cover = np.load(REAL / "registry_wells/worldcover10m_window.npz")
a, _, c, _, e, f = cover["transform"]


def share(code: int) -> np.ndarray:
    total = np.zeros((NY, NX))
    for dy in range(10):
        for dx in range(10):
            row = ((lat + (dy - 4.5) * 10 / 110_600 - f) / e).astype(int)
            col = ((lon + (dx - 4.5) * 10 / 109_800 - c) / a).astype(int)
            total += cover["wc"][row, col] == code
    return total / 100


built, water = share(50), share(80)
coarse_sea = np.isnan(grid_of(ground["height_m"]))
land = np.where(fine(coarse_sea.astype(float), 1) > 0.35, 1 - water, 1.0)
land = np.where(fine(coarse_sea.astype(float), 0) > 0.5, 0.0, land)

days = [date.fromisoformat(p["start"]) for p in ground["periods"]] + [date.fromisoformat(ground["periods"][-1]["end"])]
years = [(b - a).days / 365.25 for a, b in pairwise(days)]
rates = [grid_of(p["mm_yr"]) for p in ground["periods"]]
drops = np.cumsum([rate * t / 1000 for rate, t in zip(rates, years, strict=True)], axis=0)
drop = drops[-1]
seen = np.isfinite(drop)
zone = np.array([ZONES.get(z, 0) for z in ground["zone"]], float).reshape(80, 120)
clay = np.nan_to_num(grid_of(ground["clay_m"]))

byte = lambda x, top: np.clip(np.rint(np.asarray(x) / top * 255), 0, 255).astype(np.uint8)  # noqa: E731
layers = {
    "height": byte(np.where(land < 0.5, 0, height), HEIGHT_MAX),
    **{f"drop{k + 1}": byte(fine(bridged(d), 1), DROP_MAX) for k, d in enumerate(drops)},
    "seen": byte(fine(seen.astype(float), 0), 1),
    "land": byte(land, 1),
    "built": byte(built, 1),
    "zone": fine(zone, 0).astype(np.uint8),
    "clay": byte(fine(clay, 1), CLAY_MAX),
}
OUT.mkdir(parents=True, exist_ok=True)
(OUT / "ground.bin").write_bytes(b"".join(layers[name].tobytes() for name in LAYERS))

declared = {a["region_id"]: a["declared_m3"] / 1e6 for a in load("accounts.json") if a["year"] == 2023}
names = {region["id"]: region["name"].replace("Kab. ", "").replace("Kota ", "") for region in load("regions.json")}
regions = []
for feature in load("regions.geojson")["features"]:
    outline = shape(feature["geometry"]).simplify(0.006)
    parts = [
        p for p in getattr(outline, "geoms", [outline]) if p.area > outline.area / 10
    ]  # small islands would float beside it
    key = feature["properties"]["region_id"]
    rings = [[[round(x, 4), round(y, 4)] for x, y in part.exterior.coords[:-1]] for part in parts]
    middle = outline.representative_point()
    regions.append(
        {
            "id": key,
            "name": names[key],
            "at": [round(middle.x, 3), round(middle.y, 3)],
            "mm3": round(declared[key], 2),
            "rings": rings,
        }
    )
assert len(regions) == 35 and all(r["rings"] for r in regions)

blocks = []
for cell in load("pipe_cells.json")["items"]:
    x, y = (int(part[1:]) * 1000 for part in cell["id"].split("-"))
    blocks.append({"x": (x - E0) / PIX, "y": (y - N0) / PIX, "mm3": round(cell["demand_m3_yr"] / 1e6, 2)})

leads = load("leads.json")
in_lead = [
    i["district"] for i in leads["items"] if i["filters"]["2"] and i["filters"]["3"] and i["filters"]["4"] is not False
]
tested = next(
    e for e in load("estimates.json") if e["region_id"] == "3374" and e["year"] == 2023 and e["label"] == "TESTED"
)
counts = Counter(in_lead)
squash = lambda name: name.replace(" ", "").lower()  # noqa: E731
districts = []
for feature in json.loads((REAL / "admin/gadm41_adm3_semarang_demak.geojson").read_text(encoding="utf-8"))["features"]:
    name = next((n for n in counts if squash(n) == squash(feature["properties"]["NAME_3"])), None)
    if name is None:
        continue
    inside = contains_xy(shape(feature["geometry"]), lon, lat) & (land > 0.5)
    y, x = np.argwhere(inside).mean(axis=0)
    districts.append({"name": name, "leads": counts[name], "x": round(float(x)), "y": round(float(y))})
assert sum(d["leads"] for d in districts) == len(in_lead)
facts = {
    "declared": round(declared["3374"], 2),
    "low": tested["low_m3"] / 1e6,
    "high": tested["high_m3"] / 1e6,
    "km2_lower_by_1m": round(float((drop[seen] >= 1).sum()) * 0.04),
    "deepest_m": round(float(drop[seen].max()), 2),
    "measured_share": round(float(seen.sum() / np.isfinite(grid_of(ground["height_m"])).sum()), 3),
    "funnel": [step["count"] for step in leads["funnel"]][:4],
}
assert facts["funnel"][-1] == len(in_lead)
scene = {
    "nx": NX,
    "ny": NY,
    "layers": LAYERS,
    "heightMax": HEIGHT_MAX,
    "dropMax": DROP_MAX,
    "clayMax": CLAY_MAX,
    "lightHa": LIGHT_HA,
    "days": [d.isoformat() for d in days],
    "facts": facts,
    "districts": districts,
    "blocks": blocks,
    "regions": regions,
}
(OUT / "scene.json").write_text(json.dumps(scene, separators=(",", ":")), encoding="utf-8")
print(facts, districts, "built ha", round(float(built.sum())), {n: layers[n].mean().round(1) for n in LAYERS})
print((OUT / "ground.bin").stat().st_size, (OUT / "scene.json").stat().st_size)

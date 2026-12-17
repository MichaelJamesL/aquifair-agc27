"""PROTOTYPE: pack the real Semarang layers into src/data.json for the UI idea board.
Usage: uv run --no-project --with numpy --with scipy --with pyproj --with matplotlib python build_data.py <realdata/semarang dir>
"""
import json, sys
from collections import Counter
from pathlib import Path
import numpy as np
from matplotlib.path import Path as MplPath
from pyproj import Transformer
from scipy import ndimage as nd

HERE = Path(__file__).resolve().parent
SEED = HERE.parents[2] / "backend" / "data"
REAL = Path(sys.argv[1])
b = np.load(REAL / "sx/bundle.npz")
E0, N0, PIX = float(b["E0"]), float(b["N0"]), float(b["PIX"])
NY, NX = b["clay_m"].shape
to_utm = Transformer.from_crs(4326, 32749, always_xy=True)
xx, yy = np.meshgrid(E0 + (np.arange(NX) + .5) * PIX, N0 + (np.arange(NY) + .5) * PIX)
pts = np.c_[xx.ravel(), yy.ravel()]


def raster(geom):
    """Cells whose centre is inside a (Multi)Polygon, holes removed."""
    out = np.zeros(NY * NX, bool)
    for poly in geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]:
        inside = np.zeros_like(out)
        for i, ring in enumerate(poly):
            x, y = to_utm.transform(*np.array(ring)[:, :2].T)
            hit = MplPath(np.c_[x, y]).contains_points(pts)
            inside = hit if i == 0 else inside & ~hit
        out |= inside
    return out.reshape(NY, NX)


def fill(a, sigma=1.0):
    """Light smoothing that also bridges cells without a radar reading; those stay flagged in `ok`."""
    ok = np.isfinite(a)
    z = np.where(ok, a, 0)
    out = np.full(a.shape, np.nan)
    for s in (sigma, 2, 4, 8, 16, 32):
        w = nd.gaussian_filter(ok.astype(float), s)
        v = nd.gaussian_filter(z, s) / np.maximum(w, 1e-9)
        out = np.where(np.isnan(out) & (w > .15), v, out)
    return np.nan_to_num(out)


# sea = open water connected to the north edge
water = b["wc_water"] > .5
lab, _ = nd.label(water)
north = set(lab[-1][lab[-1] > 0])
sea = nd.binary_opening(np.isin(lab, list(north)), iterations=1)
land, _ = nd.label(~sea)  # fishpond islets read as holes in a 3D sea, so keep the mainland only
sea = land != np.argmax(np.bincount(land.ravel())[1:]) + 1

rates = {}
for k, key in (("r1", "D_d1517"), ("r2", "D_d1822"), ("r3", "D_d2326")):
    raw = nd.generic_filter(b[key].astype(float), np.nanmedian, 3)
    rates[k] = np.where(np.isfinite(b[key]), raw, np.nan)
ok = np.isfinite(rates["r3"]) & np.isfinite(rates["r2"]) & ~sea

dist = np.full((NY, NX), -1)
names = []
gadm = json.loads((REAL / "admin/gadm41_adm3_semarang_demak.geojson").read_text())
split = lambda s: "".join(" " + c if c.isupper() and i else c for i, c in enumerate(s))
for f in gadm["features"]:
    m = raster(f["geometry"])
    if not m.any():
        continue
    dist[m] = len(names)
    cy, cx = nd.center_of_mass(m & ~sea) if (m & ~sea).any() else (0, 0)
    stat = lambda a: (round(float(np.nanmedian(a[m])), 1) if np.isfinite(a[m]).sum() >= 40 else None)
    names.append(dict(name=split(f["properties"]["NAME_3"]), x=round(cx, 1), y=round(cy, 1), n=int(m.sum()),
                      r=[stat(rates[k]) for k in rates], clay=round(float(b["clay_m"][m].mean()), 1)))

zone = np.zeros((NY, NX), int)
for f in json.loads((SEED / "zones.geojson").read_text(encoding="utf8"))["features"]:
    code = {"safe": 1, "vulnerable": 2, "critical": 3, "damaged": 4, "recharge": 5}[f["properties"]["zone"]]
    zone[raster(f["geometry"])] = code

leads = json.loads((SEED / "leads.json").read_text(encoding="utf8"))["items"]
roofs = []
for i in leads:  # no coordinates and no district: addresses are for inspectors only
    f = i["filters"]
    stop = next((n for n in (2, 3, 4) if f[str(n)] is False), 5)
    roofs.append([stop, i["use_class"], i["footprint_m2"], i["built_year"], int(f["3"] is True)])
left = [sum(r[0] > n for r in roofs) for n in (1, 2, 3, 4)]
assert left == [507, 79, 22, 20], left  # must match the funnel the app shows

# per district: piped coverage, residents (city) or families (Demak), lead counts, share of mapped land per permit zone
DEMAK = {"Sayung", "Mranggen", "Karang Tengah", "Guntur", "Karangawen"}
key = lambda t: t.replace(" ", "").lower()
by_name = {key(n["name"]): n for n in names}
for c in json.loads((SEED / "pdam_coverage.json").read_text(encoding="utf8"))["items"]:
    n = by_name.get(key(c["kecamatan"]))
    if n and (c["regency"] == "Kota Semarang") == (n["name"] not in DEMAK):
        n.update(cov=c["coverage"], city=c["regency"] == "Kota Semarang", people=c.get("population") or c.get("families"))
is_lead = lambda i: i["filters"]["2"] and i["filters"]["3"] and i["filters"]["4"] is not False
n_lead = Counter(key(i["district"]) for i in leads if is_lead(i))
n_unk = Counter(key(i["district"]) for i in leads if i["use_class"] == "unknown" and i["filters"]["3"])
assert sum(n_lead.values()) == 20 and sum(n_unk.values()) == 65
for k, n in enumerate(names):
    land = (dist == k) & ~sea
    n.update(leads=n_lead[key(n["name"])], unknown=n_unk[key(n["name"])],
             noperm=round(float(np.isin(zone[land], (3, 4)).mean()), 2), x=float(n["x"]), y=float(n["y"]))

cells = []
for c in json.loads((SEED / "pipe_cells.json").read_text(encoding="utf8"))["items"]:
    e, n = (int(p[1:]) * 1000 for p in c["id"].split("-"))
    cells.append(dict(x=(e - E0) / PIX, y=(n - N0) / PIX, d=c["demand_m3_yr"], lo=c["demand_low_m3_yr"],
                      hi=c["demand_high_m3_yr"], clay=c["clay_m"], sink=c["sinking_mm_yr"], sup=c["supply_m3_yr"],
                      names=c["districts"]))

ints = lambda a, s=1: np.rint(np.asarray(a, float) * s).astype(int).ravel().tolist()
H = nd.gaussian_filter(b["H"], .6)
out = dict(nx=NX, ny=NY, pix=PIX, h=ints(np.where(sea, 0, np.clip(H, 0, None)), 10), clay=ints(b["clay_m"]),
           sea=ints(sea), ok=ints(ok), built=ints(b["wc_built"], 100), zone=ints(zone), dist=ints(dist),
           r1=ints(fill(np.where(sea, np.nan, rates["r1"]))), r2=ints(fill(np.where(sea, np.nan, rates["r2"]))),
           r3=ints(fill(np.where(sea, np.nan, rates["r3"]))), names=names, roofs=roofs, cells=cells)
(HERE / "src/data.json").write_text(json.dumps(out, separators=(",", ":")))
print((HERE / "src/data.json").stat().st_size, "sea", sea.mean(), "no reading on land", (~ok & ~sea).sum() / (~sea).sum())
for n in sorted(names, key=lambda n: -(n["r"][2] or -99)):
    print(n)
for k in ("r1", "r2", "r3"):
    print(k, np.percentile(np.array(out[k])[~sea.ravel()], [1, 50, 90, 99]))
print(Counter(r[1] for r in roofs), Counter(zone.ravel().tolist()))

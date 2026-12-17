"""Execute pre-registered Spike 1 (Priority 1): AlphaEarth V1 benchmark for Module B
roof detection, temporal stability, building-use typology, and 65 unknown roof triage.

See PREREGISTRATION.md for fixed splits and pass/fail marks.
Writes: apps/backend/scripts/experiments/alphaearth/results_spike1.json
"""

from __future__ import annotations

import json
import time
from collections import Counter
from pathlib import Path

import cv2
import numpy as np
from pyproj import Transformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
    roc_auc_score,
)
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[5]
DATA = ROOT / "apps" / "backend" / "data"
AEF_DIR = ROOT / "realdata" / "alphaearth" / "semarang_10m"
GT_DIR = ROOT / "realdata" / "alphaearth" / "gt"
OUT_JSON = Path(__file__).resolve().parent / "results_spike1.json"

X0, Y1, PIX, SHAPE = 415000.0, 9245000.0, 10.0, (3000, 5000)  # row 0 = north (9245000 N)
SEED = 20261217
NON_BUILT_IO = [1, 2, 4, 5, 8, 11]
TO_UTM = Transformer.from_crs("EPSG:4326", "EPSG:32749", always_xy=True)


def dequantize(arr_i8: np.ndarray) -> np.ndarray:
    """AlphaEarth V1 signed int8 -> unit-sphere float32."""
    v = arr_i8.astype(np.float32)
    return ((v / 127.5) ** 2) * np.sign(v)


def to_px(lons: np.ndarray, lats: np.ndarray) -> np.ndarray:
    x, y = TO_UTM.transform(lons, lats)
    return np.column_stack([(np.asarray(x) - X0) / PIX, (Y1 - np.asarray(y)) / PIX])


def osm_element_polygons(e: dict) -> list[np.ndarray]:
    rings: list[np.ndarray] = []
    if e["type"] == "way" and "geometry" in e and len(e["geometry"]) >= 4:
        pts = to_px(np.array([g["lon"] for g in e["geometry"]]), np.array([g["lat"] for g in e["geometry"]]))
        rings.append(np.round(pts).astype(np.int32))
    elif e["type"] == "relation":
        for m in e.get("members", []):
            if m.get("role") == "outer" and "geometry" in m and len(m["geometry"]) >= 4:
                geo = m["geometry"]
                pts = to_px(np.array([g["lon"] for g in geo]), np.array([g["lat"] for g in geo]))
                rings.append(np.round(pts).astype(np.int32))
    return rings


def classify_osm_building(tags: dict[str, str]) -> str | None:
    """Map specific OSM building tags into clean typology classes (excludes generic landuse)."""
    b = tags.get("building", "")
    ind = tags.get("industrial", "")
    if not b and not ind and tags.get("man_made") != "works":
        return None
    if b == "warehouse" or ind in ("warehouse", "storage", "port"):
        return "warehouse"
    if b in ("industrial", "factory", "manufacture") or tags.get("man_made") == "works" or ind:
        return "factory"
    if tags.get("tourism") in ("hotel", "resort") or b == "hotel":
        return "hotel_mall_hospital"
    if tags.get("shop") in ("mall", "department_store", "supermarket") or b in ("mall", "retail", "supermarket"):
        return "hotel_mall_hospital"
    if tags.get("amenity") == "hospital" or b == "hospital" or tags.get("healthcare") == "hospital":
        return "hotel_mall_hospital"
    if b in ("house", "residential", "apartments", "detached", "semidetached_house"):
        return "residential"
    return None


def build_osm_masks() -> tuple[np.ndarray, list[dict]]:
    """Return (any_osm_building_mask, list of individual labeled building polygons)."""
    elements = json.loads((GT_DIR / "osm_semarang_classes.json").read_text(encoding="utf-8"))["elements"]
    bldg_mask = np.zeros(SHAPE, dtype=np.uint8)
    labeled_buildings: list[dict] = []

    for e in elements:
        tags = e.get("tags", {})
        rings = osm_element_polygons(e)
        if not rings:
            continue
        is_building = bool(tags.get("building")) or tags.get("man_made") == "works"
        if is_building:
            cv2.fillPoly(bldg_mask, rings, 1)

        cls = classify_osm_building(tags)
        if cls is None:
            continue
        # Measure polygon area & bbox in pixels
        ring = rings[0]
        x, y, w, h = cv2.boundingRect(ring)
        if x < 4 or y < 4 or x + w >= SHAPE[1] - 4 or y + h >= SHAPE[0] - 4:
            continue
        area_px = cv2.contourArea(ring)
        area_m2 = float(area_px * PIX * PIX)
        if area_m2 < 250.0 or area_m2 > 250_000.0:
            continue
        cx_px, cy_px = float(x + w / 2.0), float(y + h / 2.0)
        labeled_buildings.append({
            "osm_id": e["id"],
            "cls": cls,
            "water_using": int(cls in ("factory", "hotel_mall_hospital")),
            "area_m2": round(area_m2, 1),
            "bbox": (int(x), int(y), int(w), int(h)),
            "ring": ring,
            "easting": X0 + cx_px * PIX,
            "northing": Y1 - cy_px * PIX,
        })

    return bldg_mask, labeled_buildings


def run_part_1a(aef: dict[int, np.ndarray], bldg_mask: np.ndarray) -> tuple[HistGradientBoostingClassifier, dict]:
    """1A: West/East spatial hold-out roof detector (col < 2500 train, col >= 2500 test)."""
    t0 = time.time()
    io = np.load(GT_DIR / "io_lulc_semarang_2017_2023.npz")
    stack = np.stack([io[f"y{y}"] for y in range(2017, 2024)])
    stable_non_built = np.isin(stack, NON_BUILT_IO).all(0) & (stack == stack[0]).all(0)
    near_bldg = cv2.dilate(bldg_mask, np.ones((7, 7), np.uint8)) > 0
    # Erode slightly for interior roof purity; fall back to full mask where roofs are small
    roof_interior = (cv2.erode(bldg_mask, np.ones((3, 3), np.uint8)) > 0) | (bldg_mask > 0)

    rng = np.random.default_rng(SEED)
    years = sorted(aef.keys())
    xs, ys, cols = [], [], []
    n_pos_per_yr = 80_000 // len(years)
    n_neg_per_yr = 120_000 // len(years)

    for yr in years:
        arr = aef[yr]
        valid = arr[:, :, 0] != -128
        for label, mask, n in ((1, roof_interior & valid, n_pos_per_yr), (0, stable_non_built & ~near_bldg & valid, n_neg_per_yr)):
            r, c = np.nonzero(mask)
            pick = rng.choice(len(r), size=min(n, len(r)), replace=False)
            xs.append(dequantize(arr[r[pick], c[pick]]))
            ys.append(np.full(len(pick), label, dtype=np.uint8))
            cols.append(c[pick])

    X = np.concatenate(xs, axis=0)
    y = np.concatenate(ys, axis=0)
    col = np.concatenate(cols, axis=0)
    west = col < 2500  # exact build_leads.py spatial hold-out boundary (440,000 E)

    print(
        f"[1A] Sampled {len(y):,} px (train west={int(west.sum()):,}, test east={int((~west).sum()):,}, "
        f"east pos={int((y[~west] == 1).sum()):,}, east neg={int((y[~west] == 0).sum()):,})",
        flush=True,
    )

    # Model 1: Linear probe (LogisticRegression)
    lr = LogisticRegression(C=1.0, max_iter=300, random_state=SEED)
    lr.fit(X[west], y[west])
    lr_prob = lr.predict_proba(X[~west])[:, 1]
    lr_pred = (lr_prob >= 0.5).astype(np.uint8)

    # Model 2: HistGradientBoostingClassifier (same architecture as build_leads.py)
    hgb_held = HistGradientBoostingClassifier(max_iter=200, random_state=SEED)
    hgb_held.fit(X[west], y[west])
    hgb_prob = hgb_held.predict_proba(X[~west])[:, 1]
    hgb_pred = (hgb_prob >= 0.5).astype(np.uint8)

    def metrics(yt: np.ndarray, yp: np.ndarray, yprob: np.ndarray) -> dict:
        return {
            "accuracy": round(float(accuracy_score(yt, yp)), 4),
            "roof_recall": round(float((yp[yt == 1] == 1).mean()), 4),
            "non_roof_specificity": round(float((yp[yt == 0] == 0).mean()), 4),
            "roc_auc": round(float(roc_auc_score(yt, yprob)), 4),
            "pr_auc": round(float(average_precision_score(yt, yprob)), 4),
        }

    m_lr = metrics(y[~west], lr_pred, lr_prob)
    m_hgb = metrics(y[~west], hgb_pred, hgb_prob)
    print(f"[1A] Linear probe (east holdout): {m_lr}", flush=True)
    print(f"[1A] HGB (east holdout):          {m_hgb}", flush=True)

    # Fit full model on all samples for Part 1B temporal scoring
    hgb_full = HistGradientBoostingClassifier(max_iter=200, random_state=SEED).fit(X, y)

    res = {
        "holdout": "trained west of 440,000 E (col < 2500), tested east of it (col >= 2500)",
        "samples_total": int(len(y)),
        "train_west": int(west.sum()),
        "test_east": int((~west).sum()),
        "baseline_s2_9band": {"accuracy": 0.945, "roof_recall": 0.989, "non_roof_specificity": 0.926},
        "alphaearth_linear_probe": m_lr,
        "alphaearth_hgb": m_hgb,
        "pass_mark_accuracy": 0.945,
        "passed_1a": bool(m_hgb["accuracy"] > 0.945 or m_lr["accuracy"] > 0.945),
        "runtime_sec": round(time.time() - t0, 1),
    }
    return hgb_full, res


def patch_mean_embedding(arr: np.ndarray, poly_px: np.ndarray) -> tuple[np.ndarray | None, int]:
    """Mean dequantized 64-dim vector inside polygon (returns None if no valid pixels)."""
    x, y, w, h = cv2.boundingRect(poly_px)
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(SHAPE[1], x + w), min(SHAPE[0], y + h)
    if x1 <= x0 or y1 <= y0:
        return None, 0
    mask = np.zeros((y1 - y0, x1 - x0), dtype=np.uint8)
    cv2.fillPoly(mask, [poly_px - np.array([x0, y0])], 1)
    sub = arr[y0:y1, x0:x1]
    ok = (mask == 1) & (sub[:, :, 0] != -128)
    n = int(ok.sum())
    if n == 0:
        return None, 0
    vec = dequantize(sub[ok]).mean(axis=0)
    return vec, n


def patch_ring_embedding(arr: np.ndarray, poly_px: np.ndarray, pad: int = 3) -> np.ndarray | None:
    """Mean dequantized 64-dim vector in a 30 m (3 px) context ring outside the polygon."""
    x, y, w, h = cv2.boundingRect(poly_px)
    x0, y0 = max(0, x - pad), max(0, y - pad)
    x1, y1 = min(SHAPE[1], x + w + pad), min(SHAPE[0], y + h + pad)
    if x1 <= x0 or y1 <= y0:
        return None
    inner = np.zeros((y1 - y0, x1 - x0), dtype=np.uint8)
    cv2.fillPoly(inner, [poly_px - np.array([x0, y0])], 1)
    dil = cv2.dilate(inner, np.ones((2 * pad + 1, 2 * pad + 1), np.uint8))
    ring = (dil == 1) & (inner == 0)
    sub = arr[y0:y1, x0:x1]
    ok = ring & (sub[:, :, 0] != -128)
    if not ok.any():
        return None
    return dequantize(sub[ok]).mean(axis=0)


def run_part_1b(aef: dict[int, np.ndarray], roof_model: HistGradientBoostingClassifier, bldg_mask: np.ndarray) -> dict:
    """1B: Temporal change & false-positive stability on 2022 vs 2025."""
    t0 = time.time()
    leads_data = json.loads((DATA / "leads.json").read_text(encoding="utf-8"))
    leads = leads_data["items"]

    # Score all 507 verified new roofs from leads.json (2022 -> 2025)
    cos_new, dp_new, p22_new, p25_new = [], [], [], []
    by_year_cos: dict[int, list[float]] = {2023: [], 2024: [], 2025: []}
    for item in leads:
        pts = np.array(item["polygon"])
        poly_px = np.round(to_px(pts[:, 0], pts[:, 1])).astype(np.int32)
        v22, n22 = patch_mean_embedding(aef[2022], poly_px)
        v25, n25 = patch_mean_embedding(aef[2025], poly_px)
        if v22 is None or v25 is None:
            continue
        # Normalize mean vectors for cosine distance
        u22 = v22 / (np.linalg.norm(v22) + 1e-8)
        u25 = v25 / (np.linalg.norm(v25) + 1e-8)
        cd = float(1.0 - np.dot(u22, u25))
        p22 = float(roof_model.predict_proba(v22[None, :])[0, 1])
        p25 = float(roof_model.predict_proba(v25[None, :])[0, 1])
        cos_new.append(cd)
        p22_new.append(p22)
        p25_new.append(p25)
        dp_new.append(p25 - p22)
        if item["built_year"] in by_year_cos:
            by_year_cos[item["built_year"]].append(cd)

    # Full-grid chunked roof-change inference (2022 vs 2025) to count raw candidate patches vs S2's 1,942
    io = np.load(GT_DIR / "io_lulc_semarang_2017_2023.npz")
    stack = np.stack([io[f"y{y}"] for y in range(2017, 2024)])
    stable_non_built = np.isin(stack, NON_BUILT_IO).all(0) & (stack == stack[0]).all(0)
    near_bldg = cv2.dilate(bldg_mask, np.ones((7, 7), np.uint8)) > 0

    # Sample 50,000 existing pre-2022 OSM building pixels and 50,000 stable non-built pixels for control distributions
    rng = np.random.default_rng(SEED)
    v_both = (aef[2022][:, :, 0] != -128) & (aef[2025][:, :, 0] != -128)
    eroded_bldg = (cv2.erode(bldg_mask, np.ones((3, 3), np.uint8)) > 0) & v_both
    ctrl_nonbuilt = stable_non_built & ~near_bldg & v_both

    def eval_ctrl(mask: np.ndarray, n: int = 20_000) -> dict:
        r, c = np.nonzero(mask)
        pick = rng.choice(len(r), size=min(n, len(r)), replace=False)
        e22 = dequantize(aef[2022][r[pick], c[pick]])
        e25 = dequantize(aef[2025][r[pick], c[pick]])
        cd = 1.0 - np.sum(e22 * e25, axis=1)
        p22 = roof_model.predict_proba(e22)[:, 1]
        p25 = roof_model.predict_proba(e25)[:, 1]
        false_new = (p22 < 0.35) & (p25 >= 0.50)
        return {
            "n_px": int(len(pick)),
            "median_cosine_dist": round(float(np.median(cd)), 4),
            "p90_cosine_dist": round(float(np.percentile(cd, 90)), 4),
            "mean_p22": round(float(p22.mean()), 4),
            "mean_p25": round(float(p25.mean()), 4),
            "false_new_rate": round(float(false_new.mean()), 5),
        }

    ctrl_existing = eval_ctrl(eroded_bldg)
    ctrl_non = eval_ctrl(ctrl_nonbuilt)

    # Full-grid chunked new-roof patch count using identical build_leads.py thresholds (p22 < 0.35, p25 >= 0.50, area 1000m2..25ha)
    new_px = np.zeros(SHAPE, dtype=np.uint8)
    strip = 250
    for r0 in range(0, SHAPE[0], strip):
        r1 = min(SHAPE[0], r0 + strip)
        a22 = aef[2022][r0:r1]
        a25 = aef[2025][r0:r1]
        ok = (a22[:, :, 0] != -128) & (a25[:, :, 0] != -128)
        rr, cc = np.nonzero(ok)
        if not len(rr):
            continue
        e22 = dequantize(a22[rr, cc])
        e25 = dequantize(a25[rr, cc])
        # Cosine change gate + probability transition
        p22 = roof_model.predict_proba(e22)[:, 1]
        p25 = roof_model.predict_proba(e25)[:, 1]
        hit = (p22 < 0.35) & (p25 >= 0.50)
        if hit.any():
            new_px[r0 + rr[hit], cc[hit]] = 1

    n_cc, _lab, cc_stats, _ = cv2.connectedComponentsWithStats(new_px, connectivity=8)
    areas_m2 = cc_stats[1:, cv2.CC_STAT_AREA] * 100.0
    patches_1k_25ha = int(((areas_m2 >= 1000.0) & (areas_m2 <= 250_000.0)).sum())
    # Check how many of the 507 verified leads overlap the AlphaEarth new-roof mask
    lead_overlap = 0
    for item in leads:
        pts = np.array(item["polygon"])
        poly_px = np.round(to_px(pts[:, 0], pts[:, 1])).astype(np.int32)
        x, y, w, h = cv2.boundingRect(poly_px)
        x0, y0 = max(0, x - 1), max(0, y - 1)
        x1, y1 = min(SHAPE[1], x + w + 1), min(SHAPE[0], y + h + 1)
        if new_px[y0:y1, x0:x1].any():
            lead_overlap += 1

    # Compare against Sentinel-2's 1,942 raw candidates (507 kept + 1,435 dropped, incl. 1,274 S1 drops)
    res = {
        "leads_507_evaluated": len(cos_new),
        "leads_507_median_cosine_dist_22_25": round(float(np.median(cos_new)), 4),
        "leads_507_mean_p22": round(float(np.mean(p22_new)), 4),
        "leads_507_mean_p25": round(float(np.mean(p25_new)), 4),
        "leads_507_mean_delta_p": round(float(np.mean(dp_new)), 4),
        "leads_507_median_cosine_by_built_year": {
            str(yr): round(float(np.median(vals)), 4) for yr, vals in by_year_cos.items() if vals
        },
        "control_existing_pre2022_buildings": ctrl_existing,
        "control_stable_nonbuilt": ctrl_non,
        "full_grid_aef_candidate_patches_1k_25ha": patches_1k_25ha,
        "baseline_s2_raw_candidates_before_radar_geom": 1942,
        "baseline_s2_radar_dropped": 1274,
        "aef_recall_on_507_s2s1_leads": round(lead_overlap / max(1, len(leads)), 4),
        "aef_overlap_count_on_507": lead_overlap,
        "runtime_sec": round(time.time() - t0, 1),
    }
    print(f"[1B] 507 leads median cos_dist={res['leads_507_median_cosine_dist_22_25']} vs existing={ctrl_existing['median_cosine_dist']} vs nonbuilt={ctrl_non['median_cosine_dist']}", flush=True)
    print(f"[1B] Full-grid AEF candidate patches (1k-25ha): {patches_1k_25ha} (vs S2 raw 1,942); recall on 507 leads: {res['aef_recall_on_507_s2s1_leads']}", flush=True)
    return res


def run_v5_permit_check(leads_all: list[dict], selected_ids: set[str], radius_m: float = 250.0, draws: int = 10_000) -> dict:
    """Pre-registered V5 permit-overlap permutation test against the 467 official zone_wells.json markers."""
    zone_wells = json.loads((DATA / "zone_wells.json").read_text(encoding="utf-8"))["items"]
    zx, zy = TO_UTM.transform([w["lon"] for w in zone_wells], [w["lat"] for w in zone_wells])
    wells = np.column_stack([zx, zy])

    # Pool = all Filter 1 roofs inside critical/damaged zones (f3 == True)
    pool = [d for d in leads_all if d["filters"]["3"]]
    px, py = TO_UTM.transform([d["lon"] for d in pool], [d["lat"] for d in pool])
    pts = np.column_stack([px, py])
    dists = np.sqrt(((pts[:, None, :] - wells[None, :, :]) ** 2).sum(axis=-1)).min(axis=1)
    hits = (dists <= radius_m).astype(np.float64)
    areas = np.array([d["footprint_m2"] for d in pool], dtype=np.float64)
    # 5 size quintiles matching run_checks.py
    ranks = np.argsort(np.argsort(areas))
    quintiles = (ranks * 5) // len(pool)

    sel_mask = np.array([d["id"] in selected_ids for d in pool])
    n_sel = int(sel_mask.sum())
    if n_sel < 5:
        return {"ran": False, "n_leads": n_sel}

    lead_share = float(hits[sel_mask].mean())
    rng = np.random.default_rng(SEED)
    null = np.zeros(draws, dtype=np.float64)
    for q in range(5):
        n_q = int((sel_mask & (quintiles == q)).sum())
        if n_q == 0:
            continue
        q_hits = hits[quintiles == q]
        null += rng.choice(q_hits, size=(draws, n_q), replace=True).sum(axis=1)
    null /= n_sel
    p_val = float((np.sum(null >= lead_share) + 1) / (draws + 1))
    return {
        "ran": True,
        "wells_count": len(zone_wells),
        "pool_f3_count": len(pool),
        "n_leads": n_sel,
        "lead_hits": int(hits[sel_mask].sum()),
        "lead_share": round(lead_share, 4),
        "null_share": round(float(null.mean()), 4),
        "null_p95": round(float(np.percentile(null, 95)), 4),
        "p_value": round(p_val, 4),
        "passed_p05": bool(p_val < 0.05),
    }


def run_part_1c(aef: dict[int, np.ndarray], labeled_buildings: list[dict]) -> dict:
    """1C: 5-fold 4 km spatial-block CV for building typology + triage of 65 unknown ban-zone roofs."""
    t0 = time.time()
    arr25 = aef[2025]

    feats, y_cls, y_bin, groups, areas = [], [], [], [], []
    for b in labeled_buildings:
        v_in, n_in = patch_mean_embedding(arr25, b["ring"])
        v_ring = patch_ring_embedding(arr25, b["ring"], pad=3)
        if v_in is None or v_ring is None:
            continue
        feat = np.concatenate([v_in, v_ring, [np.log1p(b["area_m2"])]])
        feats.append(feat)
        y_cls.append(b["cls"])
        y_bin.append(b["water_using"])
        # 4 km spatial block ID so neighboring buildings never leak across folds
        bx = int(b["easting"] // 4000)
        by = int(b["northing"] // 4000)
        groups.append(bx * 1000 + by)
        areas.append(b["area_m2"])

    X = np.asarray(feats, dtype=np.float32)
    y_bin_arr = np.asarray(y_bin, dtype=np.int32)
    y_cls_arr = np.asarray(y_cls)
    grp_arr = np.asarray(groups)
    cls_counts = dict(Counter(y_cls))
    print(f"[1C] Extracted {len(X)} labeled OSM buildings across {len(set(groups))} 4-km spatial blocks: {cls_counts}", flush=True)

    gkf = GroupKFold(n_splits=5)

    # Binary CV: water-using (factory + hotel_mall_hospital) vs non-target (warehouse + residential)
    oof_bin_prob_lr = np.zeros(len(X), dtype=np.float64)
    oof_bin_prob_hgb = np.zeros(len(X), dtype=np.float64)
    oof_cls_pred_lr = np.empty(len(X), dtype=object)

    for tr, te in gkf.split(X, y_bin_arr, grp_arr):
        m_lr = make_pipeline(StandardScaler(), LogisticRegression(C=0.5, class_weight="balanced", max_iter=500, random_state=SEED))
        m_lr.fit(X[tr], y_bin_arr[tr])
        oof_bin_prob_lr[te] = m_lr.predict_proba(X[te])[:, 1]

        m_hgb = HistGradientBoostingClassifier(max_iter=150, max_depth=5, class_weight="balanced", random_state=SEED)
        m_hgb.fit(X[tr], y_bin_arr[tr])
        oof_bin_prob_hgb[te] = m_hgb.predict_proba(X[te])[:, 1]

        m_mc = make_pipeline(StandardScaler(), LogisticRegression(C=0.5, class_weight="balanced", max_iter=500, random_state=SEED))
        m_mc.fit(X[tr], y_cls_arr[tr])
        oof_cls_pred_lr[te] = m_mc.predict(X[te])

    # Evaluate binary models (also specifically on large buildings >= 1,000 m2 matching Module B!)
    areas_arr = np.asarray(areas)
    large_mask = areas_arr >= 1000.0

    def bin_metrics(yt: np.ndarray, yprob: np.ndarray, thr: float = 0.5) -> dict:
        yp = (yprob >= thr).astype(np.int32)
        p, r, f1, _ = precision_recall_fscore_support(yt, yp, average=None, labels=[0, 1], zero_division=0)
        return {
            "n": int(len(yt)),
            "n_pos": int(yt.sum()),
            "n_neg": int((yt == 0).sum()),
            "macro_f1": round(float(f1_score(yt, yp, average="macro")), 4),
            "water_using_precision": round(float(p[1]), 4),
            "water_using_recall": round(float(r[1]), 4),
            "water_using_f1": round(float(f1[1]), 4),
            "roc_auc": round(float(roc_auc_score(yt, yprob)), 4),
            "pr_auc": round(float(average_precision_score(yt, yprob)), 4),
        }

    m_bin_lr_all = bin_metrics(y_bin_arr, oof_bin_prob_lr)
    m_bin_hgb_all = bin_metrics(y_bin_arr, oof_bin_prob_hgb)
    m_bin_lr_large = bin_metrics(y_bin_arr[large_mask], oof_bin_prob_lr[large_mask]) if large_mask.sum() >= 20 else {}
    m_bin_hgb_large = bin_metrics(y_bin_arr[large_mask], oof_bin_prob_hgb[large_mask]) if large_mask.sum() >= 20 else {}

    # Multi-class metrics
    labels_order = sorted(cls_counts.keys())
    mc_p, mc_r, mc_f1, mc_sup = precision_recall_fscore_support(
        y_cls_arr, oof_cls_pred_lr, labels=labels_order, zero_division=0
    )
    mc_report = {
        lbl: {
            "precision": round(float(p), 4),
            "recall": round(float(r), 4),
            "f1": round(float(f), 4),
            "support": int(s),
        }
        for lbl, p, r, f, s in zip(labels_order, mc_p, mc_r, mc_f1, mc_sup, strict=True)
    }
    mc_macro_f1 = round(float(f1_score(y_cls_arr, oof_cls_pred_lr, average="macro")), 4)

    print(f"[1C] Binary water-using (all >=250m2) LR={m_bin_lr_all} | HGB={m_bin_hgb_all}", flush=True)
    print(f"[1C] Binary water-using (large >=1000m2) LR={m_bin_lr_large} | HGB={m_bin_hgb_large}", flush=True)
    print(f"[1C] Multiclass macro-F1={mc_macro_f1} | per-class={mc_report}", flush=True)

    # Fit final typology models on all labeled OSM buildings and score the 65 unknown roofs in ban zones!
    best_bin = (
        make_pipeline(StandardScaler(), LogisticRegression(C=0.5, class_weight="balanced", max_iter=500, random_state=SEED))
        if m_bin_lr_all["macro_f1"] >= m_bin_hgb_all["macro_f1"]
        else HistGradientBoostingClassifier(max_iter=150, max_depth=5, class_weight="balanced", random_state=SEED)
    )
    best_bin_name = "logistic_regression" if m_bin_lr_all["macro_f1"] >= m_bin_hgb_all["macro_f1"] else "hist_gradient_boosting"
    best_bin.fit(X, y_bin_arr)
    final_mc = make_pipeline(StandardScaler(), LogisticRegression(C=0.5, class_weight="balanced", max_iter=500, random_state=SEED))
    final_mc.fit(X, y_cls_arr)

    leads_all = json.loads((DATA / "leads.json").read_text(encoding="utf-8"))["items"]
    unknown_f3 = [d for d in leads_all if d["filters"]["3"] and d["use_class"] == "unknown"]
    triage_rows = []
    for d in unknown_f3:
        pts = np.array(d["polygon"])
        poly_px = np.round(to_px(pts[:, 0], pts[:, 1])).astype(np.int32)
        v_in, _ = patch_mean_embedding(arr25, poly_px)
        v_ring = patch_ring_embedding(arr25, poly_px, pad=3)
        if v_in is None or v_ring is None:
            continue
        fx = np.concatenate([v_in, v_ring, [np.log1p(d["footprint_m2"])]])[None, :].astype(np.float32)
        p_wu = float(best_bin.predict_proba(fx)[0, 1])
        mc_probs = final_mc.predict_proba(fx)[0]
        pred_cls = str(final_mc.classes_[int(np.argmax(mc_probs))])
        triage_rows.append({
            "id": d["id"],
            "district": d["district"],
            "regency": d["regency"],
            "zone": d["zone"],
            "built_year": d["built_year"],
            "footprint_m2": d["footprint_m2"],
            "p_water_using": round(p_wu, 4),
            "predicted_class": pred_cls,
            "provenance_label": "WEAK",
            "source_id": "ALPHAEARTH-V1",
        })
    triage_rows.sort(key=lambda r: -r["p_water_using"])

    n_ge_50 = sum(1 for r in triage_rows if r["p_water_using"] >= 0.50)
    n_ge_70 = sum(1 for r in triage_rows if r["p_water_using"] >= 0.70)
    pred_dist = dict(Counter(r["predicted_class"] for r in triage_rows))
    print(f"[1C] Triaged {len(triage_rows)}/65 unknown ban-zone roofs: >=0.50={n_ge_50}, >=0.70={n_ge_70}, dist={pred_dist}", flush=True)

    # Run V5 permit-overlap check (zone_wells.json only = 467 official markers)
    orig_f3_ids = {d["id"] for d in leads_all if d["filters"]["3"] and d["filters"]["2"]}
    exp_50_ids = orig_f3_ids | {r["id"] for r in triage_rows if r["p_water_using"] >= 0.50}
    exp_70_ids = orig_f3_ids | {r["id"] for r in triage_rows if r["p_water_using"] >= 0.70}
    v5_orig = run_v5_permit_check(leads_all, orig_f3_ids)
    v5_exp50 = run_v5_permit_check(leads_all, exp_50_ids)
    v5_exp70 = run_v5_permit_check(leads_all, exp_70_ids)
    print(f"[1C] V5 (zone_wells only): orig={v5_orig}", flush=True)
    print(f"[1C] V5 (+unknown>=0.70):  {v5_exp70}", flush=True)
    print(f"[1C] V5 (+unknown>=0.50):  {v5_exp50}", flush=True)

    best_macro_f1 = max(m_bin_lr_all["macro_f1"], m_bin_hgb_all["macro_f1"])
    return {
        "labeled_buildings_count": int(len(X)),
        "spatial_blocks_4km": int(len(set(groups))),
        "class_counts": cls_counts,
        "binary_cv_logistic_all": m_bin_lr_all,
        "binary_cv_hgb_all": m_bin_hgb_all,
        "binary_cv_logistic_large_1000m2": m_bin_lr_large,
        "binary_cv_hgb_large_1000m2": m_bin_hgb_large,
        "multiclass_cv_macro_f1": mc_macro_f1,
        "multiclass_cv_per_class": mc_report,
        "best_binary_model": best_bin_name,
        "pass_mark_macro_f1": 0.75,
        "passed_1c": bool(best_macro_f1 >= 0.75),
        "unknown_f3_triaged_count": len(triage_rows),
        "unknown_f3_water_using_ge_050": n_ge_50,
        "unknown_f3_water_using_ge_070": n_ge_70,
        "unknown_f3_predicted_class_counts": pred_dist,
        "unknown_f3_top15": triage_rows[:15],
        "v5_zone_wells_baseline_22": v5_orig,
        "v5_zone_wells_expanded_p70": v5_exp70,
        "v5_zone_wells_expanded_p50": v5_exp50,
        "runtime_sec": round(time.time() - t0, 1),
    }


def main() -> None:
    t_start = time.time()
    aef = {
        yr: np.load(AEF_DIR / f"aef_semarang_{yr}.npy", mmap_mode="r")
        for yr in (2022, 2023, 2024, 2025)
    }
    bldg_mask, labeled_buildings = build_osm_masks()
    print(f"OSM building pixels={int(bldg_mask.sum()):,}, labeled polygons={len(labeled_buildings)}", flush=True)

    roof_model, res_1a = run_part_1a(aef, bldg_mask)
    res_1b = run_part_1b(aef, roof_model, bldg_mask)
    res_1c = run_part_1c(aef, labeled_buildings)

    out = {
        "spike": "Spike 1 (Priority 1): AlphaEarth V1 Module B Detection & Typology",
        "date": "2026-12-17",
        "seed": SEED,
        "part_1a_roof_holdout": res_1a,
        "part_1b_temporal_stability": res_1b,
        "part_1c_typology_and_triage": res_1c,
        "total_runtime_sec": round(time.time() - t_start, 1),
    }
    OUT_JSON.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print("Wrote", OUT_JSON, f"in {out['total_runtime_sec']}s")


if __name__ == "__main__":
    main()

"""Enrich untagged ('unknown') Module B roofs in data/leads.json with AlphaEarth V1 (2025)
building-use hints -- strictly labeled WEAK, never promoting unknown roofs into official leads.

Method (Spike 1C):
  - Trains L2-regularised logistic regression classifiers on labeled OpenStreetMap buildings
    in Semarang-Demak using patch-pooled 64-dim AlphaEarth V1 (2025) embeddings
    (interior mean + 30 m context-ring mean + log footprint area = 129 features).
  - Validates via 5-fold 4 km spatial-block cross-validation so neighbouring buildings never
    leak across train and test folds.
  - Attaches `class_hint` ONLY to `use_class == "unknown"` candidates in data/leads.json,
    registering source `ALPHAEARTH-V1` (CC-BY 4.0) in data/sources.json.
  - Does NOT change `use_class`, `filters`, `labels["use_class"]`, or funnel counts.

Inputs (realdata/alphaearth/, git-ignored):
  semarang_10m/aef_semarang_2025.npy
  gt/osm_semarang_classes.json

Usage: python apps/backend/scripts/enrich_unknown_hints.py
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

import cv2
import numpy as np
from pyproj import Transformer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, f1_score, precision_recall_fscore_support, roc_auc_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[3]
DATA = Path(__file__).resolve().parents[1] / "data"
AEF_PATH = ROOT / "realdata" / "alphaearth" / "semarang_10m" / "aef_semarang_2025.npy"
OSM_PATH = ROOT / "realdata" / "alphaearth" / "gt" / "osm_semarang_classes.json"

X0, Y1, PIX, SHAPE = 415000.0, 9245000.0, 10.0, (3000, 5000)
SEED = 20261217
TO_UTM = Transformer.from_crs("EPSG:4326", "EPSG:32749", always_xy=True)

SOURCE = {
    "id": "ALPHAEARTH-V1",
    "name": "Google AlphaEarth Foundations Satellite Embedding V1 (2025 annual, 10 m)",
    "publisher": "Google DeepMind / Source Cooperative",
    "url": "https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_SATELLITE_EMBEDDING_V1_ANNUAL",
    "label": "WEAK",
    "accessed": "2026-12-17",
    "note": (
        "CC-BY 4.0 64-dimensional multi-sensor annual embeddings. Used only to rank untagged "
        "(unknown-class) new roofs for site checks; never promotes an unknown roof to a lead. "
        "Warehouses and factories look similar at 10 m, so verify on site."
    ),
}

BASIS_TEMPLATE = (
    "Satellite embedding hint (not a tag): AlphaEarth V1 2025 scored this roof against {n} labeled "
    "Semarang buildings (4 km block CV: factory F1 {factory_f1:.2f}, large water-using PR-AUC {large_pr_auc:.2f}). "
    "Factories and warehouses look alike at 10 m; verify on site."
)


def dequantize(arr_i8: np.ndarray) -> np.ndarray:
    v = arr_i8.astype(np.float32)
    return ((v / 127.5) ** 2) * np.sign(v)


def to_px(lons: np.ndarray, lats: np.ndarray) -> np.ndarray:
    x, y = TO_UTM.transform(lons, lats)
    return np.column_stack([(np.asarray(x) - X0) / PIX, (Y1 - np.asarray(y)) / PIX])


def osm_rings(element: dict) -> list[np.ndarray]:
    rings: list[np.ndarray] = []
    if element["type"] == "way" and "geometry" in element and len(element["geometry"]) >= 4:
        pts = to_px(
            np.array([g["lon"] for g in element["geometry"]]),
            np.array([g["lat"] for g in element["geometry"]]),
        )
        rings.append(np.round(pts).astype(np.int32))
    elif element["type"] == "relation":
        for m in element.get("members", []):
            if m.get("role") == "outer" and "geometry" in m and len(m["geometry"]) >= 4:
                geo = m["geometry"]
                pts = to_px(np.array([g["lon"] for g in geo]), np.array([g["lat"] for g in geo]))
                rings.append(np.round(pts).astype(np.int32))
    return rings


def osm_typology(tags: dict[str, str]) -> str | None:
    b, ind = tags.get("building", ""), tags.get("industrial", "")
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


def extract_patch_features(arr: np.ndarray, poly_px: np.ndarray, area_m2: float, pad: int = 3) -> np.ndarray | None:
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
    valid = sub[:, :, 0] != -128
    ok_in = (inner == 1) & valid
    ok_ring = ring & valid
    if not ok_in.any() or not ok_ring.any():
        return None
    v_in = dequantize(sub[ok_in]).mean(axis=0)
    v_ring = dequantize(sub[ok_ring]).mean(axis=0)
    return np.concatenate([v_in, v_ring, [np.log1p(area_m2)]]).astype(np.float32)


def main() -> None:
    assert AEF_PATH.exists(), f"Missing {AEF_PATH} (run fetch_semarang_aef.py 2025 first)"
    assert OSM_PATH.exists(), f"Missing {OSM_PATH} (run fetch_ground_truth.py first)"

    arr25 = np.load(AEF_PATH, mmap_mode="r")
    elements = json.loads(OSM_PATH.read_text(encoding="utf-8"))["elements"]

    feats, y_cls, y_bin, groups, areas = [], [], [], [], []
    for e in elements:
        cls = osm_typology(e.get("tags", {}))
        if cls is None:
            continue
        rings = osm_rings(e)
        if not rings:
            continue
        ring = rings[0]
        x, y, w, h = cv2.boundingRect(ring)
        if x < 4 or y < 4 or x + w >= SHAPE[1] - 4 or y + h >= SHAPE[0] - 4:
            continue
        area_m2 = float(cv2.contourArea(ring) * PIX * PIX)
        if area_m2 < 250.0 or area_m2 > 250_000.0:
            continue
        fx = extract_patch_features(arr25, ring, area_m2)
        if fx is None:
            continue
        feats.append(fx)
        y_cls.append(cls)
        y_bin.append(int(cls in ("factory", "hotel_mall_hospital")))
        cx = X0 + (x + w / 2.0) * PIX
        cy = Y1 - (y + h / 2.0) * PIX
        groups.append(int(cx // 4000) * 1000 + int(cy // 4000))
        areas.append(area_m2)

    X = np.asarray(feats, dtype=np.float32)
    y_bin_arr = np.asarray(y_bin, dtype=np.int32)
    y_cls_arr = np.asarray(y_cls)
    grp_arr = np.asarray(groups)
    large_mask = np.asarray(areas) >= 1000.0

    # 5-fold 4 km spatial-block CV for honest reported metrics
    gkf = GroupKFold(n_splits=5)
    oof_bin = np.zeros(len(X), dtype=np.float64)
    oof_cls = np.empty(len(X), dtype=object)
    for tr, te in gkf.split(X, y_bin_arr, grp_arr):
        m_b = make_pipeline(
            StandardScaler(), LogisticRegression(C=0.5, class_weight="balanced", max_iter=500, random_state=SEED)
        )
        m_b.fit(X[tr], y_bin_arr[tr])
        oof_bin[te] = m_b.predict_proba(X[te])[:, 1]

        m_c = make_pipeline(
            StandardScaler(), LogisticRegression(C=0.5, class_weight="balanced", max_iter=500, random_state=SEED)
        )
        m_c.fit(X[tr], y_cls_arr[tr])
        oof_cls[te] = m_c.predict(X[te])

    bin_macro_f1 = float(f1_score(y_bin_arr, (oof_bin >= 0.5).astype(np.int32), average="macro"))
    large_pr_auc = float(average_precision_score(y_bin_arr[large_mask], oof_bin[large_mask]))
    large_roc_auc = float(roc_auc_score(y_bin_arr[large_mask], oof_bin[large_mask]))
    labels_ord = sorted(set(y_cls))
    _, _, f1s, _ = precision_recall_fscore_support(y_cls_arr, oof_cls, labels=labels_ord, zero_division=0)
    factory_f1 = float(dict(zip(labels_ord, f1s, strict=True))["factory"])

    # Fit final models on all labeled Semarang OSM buildings
    final_bin = make_pipeline(
        StandardScaler(), LogisticRegression(C=0.5, class_weight="balanced", max_iter=500, random_state=SEED)
    ).fit(X, y_bin_arr)
    final_mc = make_pipeline(
        StandardScaler(), LogisticRegression(C=0.5, class_weight="balanced", max_iter=500, random_state=SEED)
    ).fit(X, y_cls_arr)

    basis_text = BASIS_TEMPLATE.format(n=len(X), factory_f1=factory_f1, large_pr_auc=large_pr_auc)

    leads_path = DATA / "leads.json"
    leads_file = json.loads(leads_path.read_text(encoding="utf-8"))

    scored_all = 0
    scored_f3 = 0
    f3_dist: Counter[str] = Counter()
    f3_ge70 = 0
    for item in leads_file["items"]:
        if item["use_class"] != "unknown":
            item.pop("class_hint", None)
            continue
        pts = np.array(item["polygon"])
        poly_px = np.round(to_px(pts[:, 0], pts[:, 1])).astype(np.int32)
        fx = extract_patch_features(arr25, poly_px, float(item["footprint_m2"]))
        if fx is None:
            item["class_hint"] = None
            continue
        p_wu = round(float(final_bin.predict_proba(fx[None, :])[0, 1]), 3)
        mc_probs = final_mc.predict_proba(fx[None, :])[0]
        pred_cls = str(final_mc.classes_[int(np.argmax(mc_probs))])
        item["class_hint"] = {
            "predicted_class": pred_cls,
            "water_using_probability": p_wu,
            "label": "WEAK",
            "source_id": SOURCE["id"],
            "basis": basis_text,
        }
        if SOURCE["id"] not in item["source_ids"]:
            item["source_ids"] = sorted({*item["source_ids"], SOURCE["id"]})
        scored_all += 1
        if item["filters"].get("3") is True:
            scored_f3 += 1
            f3_dist[pred_cls] += 1
            if p_wu >= 0.70:
                f3_ge70 += 1

    leads_file["method"]["class_hint"] = {
        "model": "L2 logistic regression on patch-pooled AlphaEarth V1 2025 embeddings (interior + 30 m ring + log area)",
        "validation": "5-fold 4 km spatial-block CV on labeled Semarang OSM buildings",
        "training_buildings": int(len(X)),
        "spatial_blocks_4km": int(len(set(groups))),
        "binary_macro_f1": round(bin_macro_f1, 3),
        "factory_f1": round(factory_f1, 3),
        "large_water_using_pr_auc": round(large_pr_auc, 3),
        "large_water_using_roc_auc": round(large_roc_auc, 3),
        "unknown_f3_scored": scored_f3,
        "unknown_f3_high_priority_ge_70": f3_ge70,
        "caveat": (
            "Hint only (WEAK): helps inspectors sort the 65 unknown-class site checks, never promotes "
            "an unknown roof to a lead. Factories and dry warehouses look alike at 10 m."
        ),
    }

    leads_path.write_text(json.dumps(leads_file, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    # Register ALPHAEARTH-V1 in data/sources.json (idempotent)
    sources_path = DATA / "sources.json"
    known = [s for s in json.loads(sources_path.read_text(encoding="utf-8")) if s["id"] != SOURCE["id"]]
    sources_path.write_text(json.dumps([*known, SOURCE], indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"Enriched {scored_all} unknown candidates ({scored_f3} in critical/damaged zones; "
        f"{f3_ge70} >= 0.70; dist={dict(f3_dist)})"
    )
    print(
        f"4 km block CV: factory F1={factory_f1:.3f}, bin Macro-F1={bin_macro_f1:.3f}, "
        f"large water-using PR-AUC={large_pr_auc:.3f}"
    )


if __name__ == "__main__":
    main()

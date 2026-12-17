"""Execute pre-registered Spike 2 (Priority 2): Uniform 35-Regency Industrial Footprint
for Module A (Central Java) using 40 m AlphaEarth V1 (2023) embeddings.

See PREREGISTRATION.md for fixed splits and pass/fail marks.
Writes: apps/backend/scripts/experiments/alphaearth/results_spike2.json
"""

from __future__ import annotations

import json
import time
from pathlib import Path

import cv2
import numpy as np
from pyproj import Transformer
from scipy.stats import spearmanr
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, f1_score, precision_recall_fscore_support, roc_auc_score

ROOT = Path(__file__).resolve().parents[5]
DATA = ROOT / "apps" / "backend" / "data"
JATENG_DIR = ROOT / "realdata" / "alphaearth" / "jateng_40m"
GT_DIR = ROOT / "realdata" / "alphaearth" / "gt"
OUT_JSON = Path(__file__).resolve().parent / "results_spike2.json"

SEED = 20261217
SEMARANG_ID = "3374"
SMG_REGISTERED = (15e6, 25e6)  # m3/yr, identical to build_regency_estimates.py


def dequantize(arr_i8: np.ndarray) -> np.ndarray:
    v = arr_i8.astype(np.float32)
    return ((v / 127.5) ** 2) * np.sign(v)


def osm_rings(element: dict) -> list[tuple[list[tuple[float, float]], bool]]:
    if element["type"] == "way":
        members = [{"role": "outer", "geometry": element.get("geometry", [])}]
    else:
        members = element.get("members", [])
    return [
        ([(p["lon"], p["lat"]) for p in m["geometry"]], m.get("role") == "inner")
        for m in members
        if m.get("geometry") and len(m["geometry"]) >= 4
    ]


def rasterize_osm_industrial(meta: dict) -> np.ndarray:
    """Rasterize OSM landuse=industrial onto the exact 40 m Central Java grid."""
    to_utm = Transformer.from_crs(4326, 32749, always_xy=True).transform
    x0, y1, pix, h, w = meta["x0"], meta["y1"], meta["pix"], meta["h"], meta["w"]

    def ring_px(coords: list[tuple[float, float]]) -> np.ndarray:
        xs, ys = to_utm(*zip(*coords, strict=True))
        return np.round(np.column_stack([(np.array(xs) - x0) / pix, (y1 - np.array(ys)) / pix])).astype(np.int32)

    ind = np.zeros((h, w), dtype=np.uint8)
    osm = json.loads((GT_DIR / "osm_jateng_industrial.json").read_text(encoding="utf-8"))
    for element in osm["elements"]:
        for coords, is_hole in sorted(osm_rings(element), key=lambda p: p[1]):
            cv2.fillPoly(ind, [ring_px(coords)], 0 if is_hole else 1)
    return ind


def main() -> None:
    t0 = time.time()
    meta = json.loads((JATENG_DIR / "jateng_40m_2023_meta.json").read_text(encoding="utf-8"))
    reg_mask = np.load(JATENG_DIR / "jateng_40m_regmask.npy")
    land_rc = np.load(JATENG_DIR / "jateng_40m_land_rc.npy")
    emb = np.load(JATENG_DIR / "jateng_40m_2023_land.npy", mmap_mode="r")

    pix_km2 = (meta["pix"] ** 2) / 1e6  # 0.0016 km2 per 40m pixel
    reg_ids: list[str] = meta["region_ids"]
    reg_names = {r["id"]: r["name"] for r in json.loads((DATA / "regions.json").read_text(encoding="utf-8"))}
    accounts = json.loads((DATA / "accounts.json").read_text(encoding="utf-8"))
    estimates = json.loads((DATA / "estimates.json").read_text(encoding="utf-8"))
    decl23 = {a["region_id"]: float(a["declared_m3"]) for a in accounts if a["year"] == 2023 and a.get("declared_m3")}
    est23 = {e["region_id"]: e for e in estimates if e["year"] == 2023 and e["method"] == "regency_model"}

    osm_ind_grid = rasterize_osm_industrial(meta)
    land_r, land_c = land_rc[:, 0], land_rc[:, 1]
    land_reg = reg_mask[land_r, land_c]  # 1..35
    land_osm_ind = osm_ind_grid[land_r, land_c]  # 0 or 1
    valid_land = emb[:, 0] != -128

    # Compute OSM industrial km2 per regency on the 40 m grid
    osm_km2_by_reg: dict[str, float] = {}
    for i, rid in enumerate(reg_ids, start=1):
        osm_km2_by_reg[rid] = float(((land_reg == i) & (land_osm_ind == 1)).sum() * pix_km2)

    # Identify well-mapped training regencies (those with >= 2.0 km2 OSM industrial land)
    well_mapped = sorted(
        [(rid, km2) for rid, km2 in osm_km2_by_reg.items() if km2 >= 2.0],
        key=lambda x: -x[1],
    )
    print(f"Well-mapped regencies (>=2.0 km2 OSM industrial): {len(well_mapped)}", flush=True)
    for rid, km2 in well_mapped:
        print(f"  {rid} {reg_names[rid]:18s}: OSM={km2:.2f} km2 | Decl23={decl23.get(rid, 0)/1e6:.2f} Mm3", flush=True)

    # Build stratified sample per well-mapped regency for Leave-One-Regency-Out (LORO) CV
    rng = np.random.default_rng(SEED)
    # Dilate OSM industrial by 2 px (80 m) so negatives aren't right on noisy OSM polygon edges
    osm_ind_dil = cv2.dilate(osm_ind_grid, np.ones((5, 5), np.uint8))
    land_near_ind = osm_ind_dil[land_r, land_c] > 0

    reg_samples: dict[str, tuple[np.ndarray, np.ndarray]] = {}
    for rid, _km2 in well_mapped:
        idx_num = reg_ids.index(rid) + 1
        pos_idx = np.nonzero((land_reg == idx_num) & (land_osm_ind == 1) & valid_land)[0]
        neg_idx = np.nonzero((land_reg == idx_num) & (~land_near_ind) & valid_land)[0]
        n_pos = min(len(pos_idx), 12_000)
        n_neg = min(len(neg_idx), n_pos * 5)  # 1:5 realistic imbalance
        p_sel = rng.choice(pos_idx, size=n_pos, replace=False)
        n_sel = rng.choice(neg_idx, size=n_neg, replace=False)
        sel = np.concatenate([p_sel, n_sel])
        y_sel = np.concatenate([np.ones(n_pos, dtype=np.uint8), np.zeros(n_neg, dtype=np.uint8)])
        reg_samples[rid] = (dequantize(emb[sel]), y_sel)

    # Run Leave-One-Regency-Out CV across well-mapped regencies
    loro_results = []
    all_yt, all_prob_lr, all_prob_hgb = [], [], []
    for hold_rid, _ in well_mapped:
        X_tr = np.concatenate([reg_samples[r][0] for r, _ in well_mapped if r != hold_rid], axis=0)
        y_tr = np.concatenate([reg_samples[r][1] for r, _ in well_mapped if r != hold_rid], axis=0)
        X_te, y_te = reg_samples[hold_rid]

        m_lr = LogisticRegression(C=1.0, class_weight="balanced", max_iter=300, random_state=SEED)
        m_lr.fit(X_tr, y_tr)
        p_lr = m_lr.predict_proba(X_te)[:, 1]

        m_hgb = HistGradientBoostingClassifier(max_iter=150, max_depth=6, class_weight="balanced", random_state=SEED)
        m_hgb.fit(X_tr, y_tr)
        p_hgb = m_hgb.predict_proba(X_te)[:, 1]

        all_yt.append(y_te)
        all_prob_lr.append(p_lr)
        all_prob_hgb.append(p_hgb)

        # Tune/evaluate at 0.5 and 0.8 (precision-focused since real provincial prevalence << 1:5)
        pr_hgb = (p_hgb >= 0.5).astype(np.uint8)
        prec, rec, f1, _ = precision_recall_fscore_support(y_te, pr_hgb, average="binary", zero_division=0)
        loro_results.append({
            "region_id": hold_rid,
            "region_name": reg_names[hold_rid],
            "n_pos": int(y_te.sum()),
            "lr_roc_auc": round(float(roc_auc_score(y_te, p_lr)), 4),
            "hgb_roc_auc": round(float(roc_auc_score(y_te, p_hgb)), 4),
            "hgb_pr_auc": round(float(average_precision_score(y_te, p_hgb)), 4),
            "hgb_precision_05": round(float(prec), 4),
            "hgb_recall_05": round(float(rec), 4),
            "hgb_f1_05": round(float(f1), 4),
        })
        print(
            f"  LORO held-out {reg_names[hold_rid]:16s}: AUC={loro_results[-1]['hgb_roc_auc']:.4f} "
            f"PR-AUC={loro_results[-1]['hgb_pr_auc']:.4f} P={prec:.3f} R={rec:.3f} F1={f1:.3f}",
            flush=True,
        )

    yt_all = np.concatenate(all_yt)
    p_lr_all = np.concatenate(all_prob_lr)
    p_hgb_all = np.concatenate(all_prob_hgb)

    # Select threshold on LORO OOF that maximizes F1 (and also report precision-calibrated high threshold)
    best_thr, best_f1 = 0.5, 0.0
    for thr in np.linspace(0.3, 0.95, 14):
        f1v = float(f1_score(yt_all, (p_hgb_all >= thr).astype(np.uint8)))
        if f1v > best_f1:
            best_f1, best_thr = f1v, float(thr)

    p_best, r_best, f1_best, _ = precision_recall_fscore_support(
        yt_all, (p_hgb_all >= best_thr).astype(np.uint8), average="binary", zero_division=0
    )
    loro_summary = {
        "n_well_mapped_regencies": len(well_mapped),
        "lr_overall_roc_auc": round(float(roc_auc_score(yt_all, p_lr_all)), 4),
        "hgb_overall_roc_auc": round(float(roc_auc_score(yt_all, p_hgb_all)), 4),
        "hgb_overall_pr_auc": round(float(average_precision_score(yt_all, p_hgb_all)), 4),
        "best_f1_threshold": round(best_thr, 3),
        "precision_at_best_thr": round(float(p_best), 4),
        "recall_at_best_thr": round(float(r_best), 4),
        "f1_at_best_thr": round(float(f1_best), 4),
        "per_regency": loro_results,
    }
    print(f"[Spike 2 LORO] Summary: AUC={loro_summary['hgb_overall_roc_auc']}, P={p_best:.3f}, R={r_best:.3f}, F1={f1_best:.3f} @ thr={best_thr:.2f}", flush=True)

    # Fit final calibrated model on ALL well-mapped regencies (unweighted + prior-calibrated so probabilities reflect real prevalence!)
    # Note: to avoid over-predicting industrial area across rural regencies, train an UNWEIGHTED model on true-prevalence samples
    # drawn uniformly from well-mapped regencies!
    print("Training true-prevalence provincial industrial classifier (unweighted, natural prior in well-mapped regencies)...", flush=True)
    wm_nums = [reg_ids.index(r) + 1 for r, _ in well_mapped]
    in_wm = np.isin(land_reg, wm_nums) & valid_land
    wm_idx = np.nonzero(in_wm)[0]
    pick_nat = rng.choice(wm_idx, size=min(300_000, len(wm_idx)), replace=False)
    X_nat = dequantize(emb[pick_nat])
    y_nat = land_osm_ind[pick_nat]
    print(f"  Natural-prior sample: n={len(y_nat):,}, industrial share={y_nat.mean():.4f} ({int(y_nat.sum()):,} pos)", flush=True)

    # Quick LORO check on natural-prior classifier (predicting expected industrial area = sum(prob) * pix_km2!)
    nat_reg = land_reg[pick_nat]
    nat_oof_prob = np.zeros(len(y_nat), dtype=np.float64)
    for num in wm_nums:
        te = nat_reg == num
        tr = ~te
        m_nat = HistGradientBoostingClassifier(max_iter=200, max_depth=6, random_state=SEED)
        m_nat.fit(X_nat[tr], y_nat[tr])
        nat_oof_prob[te] = m_nat.predict_proba(X_nat[te])[:, 1]
    nat_auc = float(roc_auc_score(y_nat, nat_oof_prob))
    nat_pr_auc = float(average_precision_score(y_nat, nat_oof_prob))
    # Threshold maximizing F1 under natural prior
    nat_thr, nat_f1 = 0.5, 0.0
    for thr in np.linspace(0.15, 0.75, 13):
        f1v = float(f1_score(y_nat, (nat_oof_prob >= thr).astype(np.uint8)))
        if f1v > nat_f1:
            nat_f1, nat_thr = f1v, float(thr)
    np_p, np_r, np_f1, _ = precision_recall_fscore_support(
        y_nat, (nat_oof_prob >= nat_thr).astype(np.uint8), average="binary", zero_division=0
    )
    print(f"  Natural-prior LORO: AUC={nat_auc:.4f}, PR-AUC={nat_pr_auc:.4f}, P={np_p:.3f}, R={np_r:.3f}, F1={np_f1:.3f} @ thr={nat_thr:.2f}", flush=True)

    final_nat = HistGradientBoostingClassifier(max_iter=200, max_depth=6, random_state=SEED).fit(X_nat, y_nat)

    # Chunked inference across ALL ~20.5M land pixels of Central Java!
    n_land = len(land_reg)
    chunk = 500_000
    expected_area_px = np.zeros(len(reg_ids) + 1, dtype=np.float64)
    hard_area_px = np.zeros(len(reg_ids) + 1, dtype=np.float64)
    for start in range(0, n_land, chunk):
        end = min(n_land, start + chunk)
        ok = valid_land[start:end]
        if not ok.any():
            continue
        probs = final_nat.predict_proba(dequantize(emb[start:end][ok]))[:, 1]
        regs_c = land_reg[start:end][ok]
        np.add.at(expected_area_px, regs_c, probs)
        np.add.at(hard_area_px, regs_c, (probs >= nat_thr).astype(np.float64))

    aef_prob_km2 = {rid: float(expected_area_px[i] * pix_km2) for i, rid in enumerate(reg_ids, start=1)}
    aef_hard_km2 = {rid: float(hard_area_px[i] * pix_km2) for i, rid in enumerate(reg_ids, start=1)}

    # Compare Spearman correlation with 2023 ESDM declared abstraction across all 35 regencies!
    rids_35 = [rid for rid in reg_ids if rid in decl23]
    decl_vec = np.array([decl23[r] for r in rids_35])
    osm_vec = np.array([osm_km2_by_reg[r] for r in rids_35])
    aef_prob_vec = np.array([aef_prob_km2[r] for r in rids_35])
    aef_hard_vec = np.array([aef_hard_km2[r] for r in rids_35])

    rho_osm, p_osm = spearmanr(osm_vec, decl_vec)
    rho_aef_prob, p_aef_prob = spearmanr(aef_prob_vec, decl_vec)
    rho_aef_hard, p_aef_hard = spearmanr(aef_hard_vec, decl_vec)

    # Also test exact Module A flooring impact (anchored to Kota Semarang 15-25 Mm3/yr!)
    per_km2_osm = (SMG_REGISTERED[0] / osm_km2_by_reg[SEMARANG_ID], SMG_REGISTERED[1] / osm_km2_by_reg[SEMARANG_ID])
    per_km2_aef = (SMG_REGISTERED[0] / aef_prob_km2[SEMARANG_ID], SMG_REGISTERED[1] / aef_prob_km2[SEMARANG_ID])

    rows_35 = []
    osm_floored_n = osm_floored_vol = 0
    aef_floored_n = aef_floored_vol = 0
    for rid in sorted(rids_35, key=lambda r: -decl23[r]):
        d_m3 = decl23[rid]
        orig_floored = "Declared use is above that" in (est23[rid].get("note") or "")
        osm_hi = osm_km2_by_reg[rid] * per_km2_osm[1]
        aef_lo = aef_prob_km2[rid] * per_km2_aef[0]
        aef_hi = aef_prob_km2[rid] * per_km2_aef[1]
        aef_floored = aef_hi <= d_m3  # entire modelled business range below declared
        aef_partial_floored = aef_lo < d_m3
        if orig_floored:
            osm_floored_n += 1
            osm_floored_vol += d_m3
        if aef_floored:
            aef_floored_n += 1
            aef_floored_vol += d_m3
        rows_35.append({
            "region_id": rid,
            "name": reg_names[rid],
            "declared_2023_Mm3": round(d_m3 / 1e6, 2),
            "osm_ind_km2": round(osm_km2_by_reg[rid], 2),
            "aef_prob_ind_km2": round(aef_prob_km2[rid], 2),
            "aef_hard_ind_km2": round(aef_hard_km2[rid], 2),
            "orig_seed_floored": orig_floored,
            "aef_model_low_Mm3": round(aef_lo / 1e6, 2),
            "aef_model_high_Mm3": round(aef_hi / 1e6, 2),
            "aef_fully_floored": aef_floored,
            "aef_low_floored": aef_partial_floored,
        })

    tot_decl = float(decl_vec.sum())
    print("\n[Spike 2 Provincial Correlation with 2023 Declared Abstraction (n=35)]", flush=True)
    print(f"  OSM landuse=industrial:      Spearman rho = {rho_osm:.4f} (p = {p_osm:.2e})", flush=True)
    print(f"  AlphaEarth expected area:    Spearman rho = {rho_aef_prob:.4f} (p = {p_aef_prob:.2e})", flush=True)
    print(f"  AlphaEarth thresholded area: Spearman rho = {rho_aef_hard:.4f} (p = {p_aef_hard:.2e})", flush=True)
    print(f"  Orig floored: {osm_floored_n}/35 ({100*osm_floored_vol/tot_decl:.1f}% of vol)", flush=True)
    print(f"  AEF fully floored (hi<=decl): {aef_floored_n}/35 ({100*aef_floored_vol/tot_decl:.1f}% of vol)", flush=True)
    print(f"  AEF low-floored (lo<decl):    {sum(1 for r in rows_35 if r['aef_low_floored'])}/35", flush=True)
    print("\nTop 12 regencies comparison:")
    for r in rows_35[:12]:
        print(
            f"  {r['name']:16s} Decl={r['declared_2023_Mm3']:5.2f} | "
            f"OSM={r['osm_ind_km2']:5.2f} km2 (fl={str(r['orig_seed_floored']):5s}) | "
            f"AEF={r['aef_prob_ind_km2']:5.2f} km2 -> {r['aef_model_low_Mm3']:5.2f}-{r['aef_model_high_Mm3']:5.2f} Mm3 (fl={str(r['aef_fully_floored']):5s})"
        )

    passed_loro = bool(loro_summary["precision_at_best_thr"] >= 0.80 and loro_summary["recall_at_best_thr"] >= 0.80)
    passed_rho = bool(rho_aef_prob > rho_osm)

    out = {
        "spike": "Spike 2 (Priority 2): Uniform 35-Regency Industrial Footprint (Central Java, Module A)",
        "date": "2026-12-17",
        "seed": SEED,
        "grid_resolution_m": meta["pix"],
        "land_pixels_total": int(n_land),
        "loro_cv_balanced_1_to_5": loro_summary,
        "loro_cv_natural_prior": {
            "sample_n": int(len(y_nat)),
            "industrial_prevalence": round(float(y_nat.mean()), 5),
            "roc_auc": round(nat_auc, 4),
            "pr_auc": round(nat_pr_auc, 4),
            "best_threshold": round(nat_thr, 3),
            "precision": round(float(np_p), 4),
            "recall": round(float(np_r), 4),
            "f1": round(float(np_f1), 4),
        },
        "provincial_spearman_vs_declared_2023": {
            "n_regencies": len(rids_35),
            "osm_rho": round(float(rho_osm), 4),
            "osm_p": float(p_osm),
            "aef_expected_area_rho": round(float(rho_aef_prob), 4),
            "aef_expected_area_p": float(p_aef_prob),
            "aef_thresholded_area_rho": round(float(rho_aef_hard), 4),
            "aef_thresholded_area_p": float(p_aef_hard),
        },
        "flooring_comparison_2023": {
            "total_declared_Mm3": round(tot_decl / 1e6, 2),
            "orig_osm_floored_count": osm_floored_n,
            "orig_osm_floored_vol_Mm3": round(osm_floored_vol / 1e6, 2),
            "orig_osm_floored_vol_pct": round(100.0 * osm_floored_vol / tot_decl, 1),
            "aef_fully_floored_count": aef_floored_n,
            "aef_fully_floored_vol_Mm3": round(aef_floored_vol / 1e6, 2),
            "aef_fully_floored_vol_pct": round(100.0 * aef_floored_vol / tot_decl, 1),
            "aef_low_floored_count": sum(1 for r in rows_35 if r["aef_low_floored"]),
        },
        "passed_loro_080": passed_loro,
        "passed_spearman_gt_osm": passed_rho,
        "per_regency_35": rows_35,
        "runtime_sec": round(time.time() - t0, 1),
    }
    OUT_JSON.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print("\nWrote", OUT_JSON, f"in {out['runtime_sec']}s")


if __name__ == "__main__":
    main()

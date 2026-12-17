"""Generate summary plots from results_spike1.json and results_spike2.json."""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE / "figures"
OUT.mkdir(parents=True, exist_ok=True)

INK = "#10232B"
MUTED = "#52514E"
ACCENT = "#1C5CAB"
WARM = "#B4491E"
GREEN = "#0F7A55"
AMBER = "#9A7413"
LINE = "#C9D3D8"

plt.rcParams.update({
    "font.family": "sans-serif",
    "font.sans-serif": ["DejaVu Sans", "Arial"],
    "font.size": 9.5,
    "axes.edgecolor": LINE,
    "axes.labelcolor": INK,
    "xtick.color": MUTED,
    "ytick.color": INK,
    "text.color": INK,
})


def plot_spike1() -> None:
    p = HERE / "results_spike1.json"
    if not p.exists():
        return
    r = json.loads(p.read_text(encoding="utf-8"))
    p1a = r["part_1a_roof_holdout"]
    p1b = r["part_1b_temporal_stability"]
    p1c = r["part_1c_typology_and_triage"]

    fig, (ax1, ax2, ax3) = plt.subplots(1, 3, figsize=(11.4, 3.7), dpi=220)

    # Panel A: Spatial holdout roof detection comparison
    metrics = ["Accuracy", "Roof\nRecall", "Non-Roof\nSpecificity"]
    s2 = [p1a["baseline_s2_9band"]["accuracy"], p1a["baseline_s2_9band"]["roof_recall"], p1a["baseline_s2_9band"]["non_roof_specificity"]]
    lr = [p1a["alphaearth_linear_probe"]["accuracy"], p1a["alphaearth_linear_probe"]["roof_recall"], p1a["alphaearth_linear_probe"]["non_roof_specificity"]]
    hgb = [p1a["alphaearth_hgb"]["accuracy"], p1a["alphaearth_hgb"]["roof_recall"], p1a["alphaearth_hgb"]["non_roof_specificity"]]
    x = np.arange(3)
    w = 0.25
    b1 = ax1.bar(x - w, [v * 100 for v in s2], width=w, color=MUTED, label="S2 9-band (baseline)")
    b2 = ax1.bar(x, [v * 100 for v in lr], width=w, color=ACCENT, label="AlphaEarth Linear")
    b3 = ax1.bar(x + w, [v * 100 for v in hgb], width=w, color=GREEN, label="AlphaEarth HGB")
    for bars in (b1, b2, b3):
        for b in bars:
            h = b.get_height()
            ax1.text(b.get_x() + b.get_width() / 2, h + 0.5, f"{h:.1f}%", ha="center", va="bottom", fontsize=7.0, fontweight="bold")
    ax1.set_xticks(x)
    ax1.set_xticklabels(metrics, fontsize=8.5)
    ax1.set_ylim(85, 103.5)
    ax1.set_ylabel("East hold-out score (%)")
    ax1.set_title("1A. Spatial hold-out (E >= 440k)", fontsize=9.5, fontweight="bold", loc="left")
    ax1.grid(axis="y", linestyle="--", linewidth=0.5, color=LINE)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="lower right", fontsize=7.2, frameon=True)

    # Panel B: 2022->2025 Cosine distance separation
    groups = ["507 New Roofs\n(2023-2025)", "Existing Pre-2022\nBuildings", "Stable Non-Built\nLand"]
    vals = [
        p1b["leads_507_median_cosine_dist_22_25"],
        p1b["control_existing_pre2022_buildings"]["median_cosine_dist"],
        p1b["control_stable_nonbuilt"]["median_cosine_dist"],
    ]
    cols = [GREEN, ACCENT, MUTED]
    bars = ax2.bar(np.arange(3), vals, width=0.55, color=cols)
    for b, v in zip(bars, vals):
        ax2.text(b.get_x() + b.get_width() / 2, v + 0.008, f"{v:.3f}", ha="center", va="bottom", fontsize=8.3, fontweight="bold")
    ax2.set_xticks(np.arange(3))
    ax2.set_xticklabels(groups, fontsize=8.0)
    ax2.set_ylim(0, max(vals) * 1.25)
    ax2.set_ylabel("Median cosine dist. (2022 -> 2025)")
    ax2.set_title("1B. Temporal change signal", fontsize=9.5, fontweight="bold", loc="left")
    ax2.grid(axis="y", linestyle="--", linewidth=0.5, color=LINE)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)

    # Panel C: Building typology 4-km spatial-block CV (per-class F1)
    mc = p1c["multiclass_cv_per_class"]
    cls_names = list(mc.keys())
    f1s = [mc[k]["f1"] for k in cls_names]
    sups = [mc[k]["support"] for k in cls_names]
    bars = ax3.barh(np.arange(len(cls_names)), f1s, height=0.55, color=ACCENT)
    for b, f1, sup in zip(bars, f1s, sups):
        ax3.text(f1 + 0.02, b.get_y() + b.get_height() / 2, f"{f1:.2f} (n={sup})", va="center", fontsize=7.8, fontweight="bold")
    ax3.set_yticks(np.arange(len(cls_names)))
    ax3.set_yticklabels([k.replace("_", "\n") for k in cls_names], fontsize=8.0)
    ax3.set_xlim(0, 1.22)
    ax3.set_xlabel("Out-of-fold F1 (4 km spatial-block CV)")
    ax3.set_title(f"1C. Typology (bin Macro-F1={max(p1c['binary_cv_logistic_all']['macro_f1'], p1c['binary_cv_hgb_all']['macro_f1']):.2f})", fontsize=9.3, fontweight="bold", loc="left")
    ax3.grid(axis="x", linestyle="--", linewidth=0.5, color=LINE)
    ax3.spines["top"].set_visible(False)
    ax3.spines["right"].set_visible(False)

    fig.tight_layout()
    fig.savefig(OUT / "spike1_summary.png", dpi=220, bbox_inches="tight")
    plt.close(fig)
    print("Wrote", OUT / "spike1_summary.png")


def plot_spike2() -> None:
    p = HERE / "results_spike2.json"
    if not p.exists():
        return
    r = json.loads(p.read_text(encoding="utf-8"))
    rows = r["per_regency_35"]
    sp = r["provincial_spearman_vs_declared_2023"]
    fl = r["flooring_comparison_2023"]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.2, 4.1), dpi=220)

    decl = np.array([x["declared_2023_Mm3"] for x in rows])
    osm = np.array([x["osm_ind_km2"] for x in rows])
    aef = np.array([x["aef_prob_ind_km2"] for x in rows])

    # Panel A: OSM vs Declared scatter
    ax1.scatter(osm + 0.05, decl, color=WARM, alpha=0.85, s=42, edgecolor="white", linewidth=0.5)
    for x in rows[:6]:
        ax1.annotate(x["name"].replace("Kab. ", "").replace("Kota ", "K."), (x["osm_ind_km2"] + 0.05, x["declared_2023_Mm3"]),
                     xytext=(4, 2), textcoords="offset points", fontsize=7.2, color=INK)
    ax1.set_xscale("log")
    ax1.set_xlabel("OSM landuse=industrial area (km², log scale)")
    ax1.set_ylabel("2023 official declared abstraction (Mm³/yr)")
    ax1.set_title(f"Baseline OSM (Spearman rho={sp['osm_rho']:.3f}, floored={fl['orig_osm_floored_count']}/35)", fontsize=9.2, fontweight="bold", loc="left")
    ax1.grid(True, linestyle="--", linewidth=0.5, color=LINE)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)

    # Panel B: AlphaEarth vs Declared scatter
    ax2.scatter(aef + 0.05, decl, color=GREEN, alpha=0.85, s=42, edgecolor="white", linewidth=0.5)
    for x in rows[:6]:
        ax2.annotate(x["name"].replace("Kab. ", "").replace("Kota ", "K."), (x["aef_prob_ind_km2"] + 0.05, x["declared_2023_Mm3"]),
                     xytext=(4, 2), textcoords="offset points", fontsize=7.2, color=INK)
    ax2.set_xscale("log")
    ax2.set_xlabel("AlphaEarth V1 industrial footprint (km², log scale)")
    ax2.set_ylabel("2023 official declared abstraction (Mm³/yr)")
    ax2.set_title(f"AlphaEarth V1 (Spearman rho={sp['aef_expected_area_rho']:.3f}, floored={fl['aef_fully_floored_count']}/35)", fontsize=9.2, fontweight="bold", loc="left")
    ax2.grid(True, linestyle="--", linewidth=0.5, color=LINE)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)

    fig.tight_layout()
    fig.savefig(OUT / "spike2_summary.png", dpi=220, bbox_inches="tight")
    plt.close(fig)
    print("Wrote", OUT / "spike2_summary.png")


if __name__ == "__main__":
    plot_spike1()
    plot_spike2()

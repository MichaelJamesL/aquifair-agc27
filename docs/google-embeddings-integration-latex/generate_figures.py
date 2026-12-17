"""Generate publication-grade figures for the Google Embeddings Integration report
directly from AquiFair's real precomputed seed data (apps/backend/data/*.json).
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "apps" / "backend" / "data"
OUT = Path(__file__).resolve().parent / "figures"
OUT.mkdir(parents=True, exist_ok=True)

# Match NERACA LaTeX palette exactly
INK = "#10232B"
MUTED = "#52514E"
ACCENT = "#1C5CAB"
ACCENT_SOFT = "#E6EFFA"
WARM = "#B4491E"
WARM_SOFT = "#FCEDE6"
GREEN = "#0F7A55"
GREEN_SOFT = "#E4F4EE"
AMBER = "#9A7413"
LINE = "#C9D3D8"
LIGHT_BG = "#F8FAFB"

plt.rcParams.update({
    "font.family": "sans-serif",
    "font.sans-serif": ["DejaVu Sans", "Arial", "Helvetica"],
    "font.size": 9.5,
    "axes.edgecolor": LINE,
    "axes.linewidth": 0.8,
    "axes.labelcolor": INK,
    "xtick.color": MUTED,
    "ytick.color": INK,
    "text.color": INK,
    "figure.facecolor": "white",
    "axes.facecolor": "white",
})


def make_fig1_osm_flooring() -> None:
    est = json.loads((DATA / "estimates.json").read_text(encoding="utf-8"))
    acc = json.loads((DATA / "accounts.json").read_text(encoding="utf-8"))
    regs = {r["id"]: r["name"] for r in json.loads((DATA / "regions.json").read_text(encoding="utf-8"))}

    acc23 = {a["region_id"]: a["declared_m3"] / 1e6 for a in acc if a["year"] == 2023 and a.get("declared_m3")}
    r23 = {e["region_id"]: e for e in est if e["year"] == 2023 and e["method"] == "regency_model"}

    rows = []
    for rid, decl in acc23.items():
        e = r23[rid]
        is_floored = "Declared use is above that" in (e.get("note") or "")
        rows.append((regs[rid], decl, is_floored))
    rows.sort(key=lambda x: -x[1])

    top = rows[:12][::-1]
    total_decl = sum(r[1] for r in rows)
    floored_decl = sum(r[1] for r in rows if r[2])
    unfloored_decl = total_decl - floored_decl
    n_floored = sum(1 for r in rows if r[2])
    n_unfloored = len(rows) - n_floored

    fig = plt.figure(figsize=(8.8, 4.3), dpi=300)
    gs = fig.add_gridspec(1, 2, width_ratios=[2.15, 1.15], wspace=0.28)
    ax = fig.add_subplot(gs[0])
    ax2 = fig.add_subplot(gs[1])

    names = [r[0] for r in top]
    vals = [r[1] for r in top]
    colors = [WARM if r[2] else ACCENT for r in top]

    y = np.arange(len(top))
    bars = ax.barh(y, vals, color=colors, height=0.68, edgecolor="none", zorder=3)
    ax.set_yticks(y)
    ax.set_yticklabels(names, fontsize=8.8)
    ax.set_xlabel("2023 official declared abstraction (Mm³/yr)", fontsize=9, fontweight="bold")
    ax.set_title("Top 12 Central Java regencies by declared volume", fontsize=10, fontweight="bold", loc="left", pad=8)
    ax.set_xlim(0, max(vals) * 1.18)
    ax.grid(axis="x", linestyle="--", linewidth=0.5, color=LINE, zorder=0)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)

    for bar, val, (_, _, fl) in zip(bars, vals, top):
        tag = f"{val:.2f}"
        ax.text(val + 0.35, bar.get_y() + bar.get_height() / 2, tag,
                va="center", ha="left", fontsize=8.2, color=WARM if fl else ACCENT, fontweight="bold")

    leg_patches = [
        mpatches.Patch(color=WARM, label="Floored by sparse OSM (no gap visible)"),
        mpatches.Patch(color=ACCENT, label="Unfloored (model above declared)"),
    ]
    ax.legend(handles=leg_patches, loc="lower right", frameon=True, facecolor="white", edgecolor=LINE, fontsize=7.8)

    # Right panel: stacked 100% provincial summary
    pct_fl = 100.0 * floored_decl / total_decl
    pct_un = 100.0 * unfloored_decl / total_decl
    pct_n_fl = 100.0 * n_floored / len(rows)
    pct_n_un = 100.0 * n_unfloored / len(rows)

    x = np.array([0, 1])
    w = 0.64
    ax2.bar(x, [pct_n_fl, pct_fl], width=w, color=WARM, zorder=3)
    ax2.bar(x, [pct_n_un, pct_un], bottom=[pct_n_fl, pct_fl], width=w, color=ACCENT, zorder=3)
    ax2.set_xticks(x)
    ax2.set_xticklabels(["Regencies\n(n = 35)", "Declared vol.\n(140.0 Mm³)"], fontsize=8.4, fontweight="bold")
    ax2.set_xlim(-0.52, 1.52)
    ax2.set_ylim(0, 108)
    ax2.set_ylabel("Share of Central Java (%)", fontsize=8.8, fontweight="bold")
    ax2.set_title("Provincial blind spot", fontsize=10, fontweight="bold", loc="left", pad=8)
    ax2.grid(axis="y", linestyle="--", linewidth=0.5, color=LINE, zorder=0)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)

    ax2.text(0, pct_n_fl / 2, f"{n_floored}/35\n({pct_n_fl:.0f}%)", ha="center", va="center", color="white", fontsize=8.1, fontweight="bold")
    ax2.text(0, pct_n_fl + pct_n_un / 2, f"{n_unfloored}/35\n({pct_n_un:.0f}%)", ha="center", va="center", color="white", fontsize=7.9, fontweight="bold")
    ax2.text(1, pct_fl / 2, f"{floored_decl:.1f} Mm³\n({pct_fl:.1f}%)", ha="center", va="center", color="white", fontsize=7.7, fontweight="bold")
    ax2.text(1, pct_fl + pct_un / 2, f"{unfloored_decl:.1f} Mm³\n({pct_un:.1f}%)", ha="center", va="center", color="white", fontsize=7.5, fontweight="bold")

    fig.tight_layout()
    fig.savefig(OUT / "fig1_osm_flooring.pdf", bbox_inches="tight")
    fig.savefig(OUT / "fig1_osm_flooring.png", dpi=300, bbox_inches="tight")
    plt.close(fig)


def make_fig2_leads_bottleneck() -> None:
    leads = json.loads((DATA / "leads.json").read_text(encoding="utf-8"))
    dropped = leads["method"]["dropped"]
    items = leads["items"]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(8.8, 4.0), dpi=300, gridspec_kw={"width_ratios": [1.15, 1.0], "wspace": 0.34})

    # Left panel: optical false positives & post-hoc drops vs surviving roofs
    labels = [
        "Surviving new roofs\n(Filter 1 pass)",
        "Dropped: S1 radar\nalready built in 2022",
        "Dropped: S1 radar\nnot a building now",
        "Dropped: road or\nrunway elongation",
        "Dropped: existing MS\nfootprint / >25 ha",
    ][::-1]
    counts = [
        len(items),
        dropped["radar_building_already_in_2022"],
        dropped["radar_not_a_building_now"],
        dropped["road_or_runway_shape"],
        dropped["already_in_microsoft_footprints"] + dropped["larger_than_25_ha"],
    ][::-1]
    cols = [GREEN, WARM, WARM, AMBER, MUTED][::-1]

    y = np.arange(len(labels))
    bars = ax1.barh(y, counts, color=cols, height=0.62, zorder=3)
    ax1.set_yticks(y)
    ax1.set_yticklabels(labels, fontsize=8.4)
    ax1.set_xlabel("Candidate patches (10 m Sentinel-2)", fontsize=8.8, fontweight="bold")
    ax1.set_title("A. 73.9% of S2 candidates require post-hoc filtering", fontsize=9.5, fontweight="bold", loc="left", pad=8)
    ax1.set_xlim(0, max(counts) * 1.24)
    ax1.grid(axis="x", linestyle="--", linewidth=0.5, color=LINE, zorder=0)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    total_raw = sum(counts)
    for b, c, col in zip(bars, counts, cols):
        pct = 100.0 * c / total_raw
        ax1.text(c + 14, b.get_y() + b.get_height() / 2, f"{c:,} ({pct:.1f}%)",
                 va="center", ha="left", fontsize=8.1, fontweight="bold", color=col)

    # Right panel: Class coverage gap (All 507 vs Inside Critical/Damaged Zones = 90)
    all_c = Counter(i["use_class"] for i in items)
    f3_c = Counter(i["use_class"] for i in items if i["filters"]["3"])

    cats = ["All new roofs\n(Filter 1, n = 507)", "Critical / damaged\nzones (F1+F3, n = 90)"]
    unk = np.array([all_c["unknown"], f3_c["unknown"]])
    water_use = np.array([
        sum(all_c[k] for k in ("factory", "hotel", "mall", "hospital")),
        sum(f3_c[k] for k in ("factory", "hotel", "mall", "hospital")),
    ])
    wh = np.array([all_c["warehouse"], f3_c["warehouse"]])
    totals = unk + water_use + wh

    unk_p = 100.0 * unk / totals
    wu_p = 100.0 * water_use / totals
    wh_p = 100.0 * wh / totals

    x = np.arange(2)
    w = 0.58
    ax2.bar(x, wu_p, width=w, color=ACCENT, label="Water-using class (OSM/Overture)", zorder=3)
    ax2.bar(x, wh_p, bottom=wu_p, width=w, color=MUTED, label="Warehouse (excluded)", zorder=3)
    ax2.bar(x, unk_p, bottom=wu_p + wh_p, width=w, color=WARM, label="Unknown (no OSM/Overture tag)", zorder=3)

    ax2.set_xticks(x)
    ax2.set_xticklabels(cats, fontsize=8.4, fontweight="bold")
    ax2.set_xlim(-0.52, 1.52)
    ax2.set_ylabel("Share of new roofs (%)", fontsize=8.8, fontweight="bold")
    ax2.set_ylim(0, 132)
    ax2.set_yticks([0, 20, 40, 60, 80, 100])
    ax2.set_title("B. Tagging gap hides 65 roofs in ban zones", fontsize=9.5, fontweight="bold", loc="left", pad=8)
    ax2.grid(axis="y", linestyle="--", linewidth=0.5, color=LINE, zorder=0)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)

    for xi in range(2):
        ax2.text(xi, wu_p[xi] / 2, f"{water_use[xi]}\n({wu_p[xi]:.1f}%)",
                 ha="center", va="center", color="white", fontsize=8.0, fontweight="bold")
        ax2.text(xi, wu_p[xi] + wh_p[xi] + unk_p[xi] / 2, f"{unk[xi]}\nunknown\n({unk_p[xi]:.1f}%)",
                 ha="center", va="center", color="white", fontsize=7.9, fontweight="bold")

    ax2.legend(loc="upper center", bbox_to_anchor=(0.5, 1.01), frameon=True, facecolor="white", edgecolor=LINE, fontsize=7.3, ncol=1)

    fig.tight_layout()
    fig.savefig(OUT / "fig2_leads_bottleneck.pdf", bbox_inches="tight")
    fig.savefig(OUT / "fig2_leads_bottleneck.png", dpi=300, bbox_inches="tight")
    plt.close(fig)


def make_fig3_spam_and_built_years() -> None:
    chk = json.loads((DATA / "check_results.json").read_text(encoding="utf-8"))
    leads = json.loads((DATA / "leads.json").read_text(encoding="utf-8"))

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(8.8, 3.6), dpi=300, gridspec_kw={"width_ratios": [1.05, 1.05], "wspace": 0.30})

    # Left panel: SPAM V7 baseline subsidence trajectory mismatch
    periods = ["2014–2017", "2018–2022\n(pre-SPAM)", "2023–2026\n(post-SPAM)"]
    served = [chk["V7"]["served_mean_mm_yr"][k] for k in ("2014_17", "2018_22", "2023_26")]
    control = [chk["V7"]["control_mean_mm_yr"][k] for k in ("2014_17", "2018_22", "2023_26")]

    x = np.arange(len(periods))
    ax1.plot(x, control, marker="o", linewidth=2.2, markersize=6.5, color=WARM, label="Control cells (mean)", zorder=4)
    ax1.plot(x, served, marker="s", linewidth=2.2, markersize=6.5, color=ACCENT, label="SPAM served kecamatan (mean)", zorder=4)
    ax1.axvline(1.5, color=MUTED, linestyle=":", linewidth=1.1, zorder=2)
    ax1.text(1.53, 76, "SPAM opens\nJan 2024", fontsize=7.6, color=MUTED, va="top")

    for xi, (sv, ct) in enumerate(zip(served, control)):
        ax1.text(xi, ct + 3.2, f"{ct:.1f}", ha="center", va="bottom", fontsize=8.2, fontweight="bold", color=WARM)
        ax1.text(xi, sv + 3.2, f"{sv:.1f}", ha="center", va="bottom", fontsize=8.2, fontweight="bold", color=ACCENT)

    ax1.set_xticks(x)
    ax1.set_xticklabels(periods, fontsize=8.4)
    ax1.set_ylim(0, 86)
    ax1.set_ylabel("Mean sinking rate (mm/yr)", fontsize=8.8, fontweight="bold")
    ax1.set_title("A. V7 baseline mismatch (served vs. control)", fontsize=9.5, fontweight="bold", loc="left", pad=8)
    ax1.grid(axis="y", linestyle="--", linewidth=0.5, color=LINE, zorder=0)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="center left", frameon=True, facecolor="white", edgecolor=LINE, fontsize=7.8)

    # Right panel: Built year of new roofs vs AlphaEarth V1 annual coverage (2017-2025)
    items = leads["items"]
    years = [2023, 2024, 2025]
    all_by_y = [sum(1 for i in items if i["built_year"] == y) for y in years]
    f3_unk_y = [sum(1 for i in items if i["built_year"] == y and i["filters"]["3"] and i["use_class"] == "unknown") for y in years]
    f3_cls_y = [sum(1 for i in items if i["built_year"] == y and i["filters"]["3"] and i["filters"]["2"]) for y in years]

    xb = np.arange(len(years))
    bw = 0.26
    b1 = ax2.bar(xb - bw, all_by_y, width=bw, color=ACCENT, label="All Filter 1 roofs (n = 507)", zorder=3)
    b2 = ax2.bar(xb, f3_unk_y, width=bw, color=WARM, label="Unknown in ban zones (n = 65)", zorder=3)
    b3 = ax2.bar(xb + bw, f3_cls_y, width=bw, color=GREEN, label="Classified leads F1–F3 (n = 22)", zorder=3)

    ax2.axvspan(-0.5, 2.5, color=GREEN_SOFT, alpha=0.35, zorder=1)
    ax2.text(1.0, 326, "100% covered by AlphaEarth V1 annual catalog (2017–2025)",
             ha="center", va="center", fontsize=7.5, fontweight="bold", color=GREEN,
             bbox=dict(boxstyle="round,pad=0.25", facecolor="white", edgecolor=GREEN, linewidth=0.7))

    for bars, col in ((b1, ACCENT), (b2, WARM), (b3, GREEN)):
        for b in bars:
            h = b.get_height()
            ax2.text(b.get_x() + b.get_width() / 2, h + 5, f"{int(h)}", ha="center", va="bottom",
                     fontsize=7.8, fontweight="bold", color=col)

    ax2.set_xticks(xb)
    ax2.set_xticklabels([str(y) for y in years], fontsize=8.8, fontweight="bold")
    ax2.set_xlabel("Detected built year (persisting through 2026)", fontsize=8.8, fontweight="bold")
    ax2.set_ylabel("Number of building patches", fontsize=8.8, fontweight="bold")
    ax2.set_ylim(0, 350)
    ax2.set_yticks([0, 50, 100, 150, 200, 250])
    ax2.set_title("B. Temporal overlap with AlphaEarth V1", fontsize=9.5, fontweight="bold", loc="left", pad=8)
    ax2.grid(axis="y", linestyle="--", linewidth=0.5, color=LINE, zorder=0)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.legend(loc="upper left", bbox_to_anchor=(0.01, 0.87), frameon=True, facecolor="white", edgecolor=LINE, fontsize=7.3)

    fig.tight_layout()
    fig.savefig(OUT / "fig3_spam_and_overlap.pdf", bbox_inches="tight")
    fig.savefig(OUT / "fig3_spam_and_overlap.png", dpi=300, bbox_inches="tight")
    plt.close(fig)


if __name__ == "__main__":
    make_fig1_osm_flooring()
    make_fig2_leads_bottleneck()
    make_fig3_spam_and_built_years()
    print("Generated 3 figures in", OUT)

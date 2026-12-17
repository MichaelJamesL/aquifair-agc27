# AlphaEarth Foundations V1 — Pre-Registered Spike 1 & Spike 2 Results

- **Branch:** `exp/alphaearth-spikes-1-2`
- **Date:** 2026-12-17
- **Pre-registration:** `PREREGISTRATION.md` (locked before training or evaluating any model)
- **Data source:** Google AlphaEarth Foundations Satellite Embedding V1 (`GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL`, `CC-BY 4.0`) streamed via public Source Cooperative COGs (`s3://us-west-2.opendata.source.coop/tge-labs/aef/v1/annual/`).
- **Local hardware benchmark (AMD Ryzen 5 5600H, 15.4 GB RAM, 48.8 GB free disk):**
  - Semarang–Demak 10 m (`3000 × 5000 × 64` `int8`, 4 years `2022–2025`, `valid = 1.0000`): downloaded in **3m10s** (`3.84 GB` total on disk); Spike 1 executed in **4m35s** via memory-mapped strips.
  - All 35 Central Java regencies 40 m overview (`21.47M` land pixels = `34,344 km²`, 2023, `valid = 1.0000`): downloaded in **2m06s** (`1.37 GB` on disk); Spike 2 executed in **2m20s**.

---

## Executive Scorecard (Pre-Registered Pass / Fail)

| Sub-test | Pre-Registered Pass Mark | Observed Result | Verdict |
|---|---|---|---|
| **Spike 1A:** Semarang roof hold-out (`E >= 440,000`) | Accuracy `> 94.5%` (beat S2 9-band) | **99.18%** accuracy (`98.91%` recall, `99.26%` spec., AUC `0.9993`) | **PASS** |
| **Spike 1B:** Temporal change signal (`2022 -> 2025`) | Clean separation of 507 new roofs vs. controls | Median cosine dist **0.1336** (new roofs) vs **0.0269** (existing) & **0.0301** (non-built) — **5.0× contrast**; raw 2-year diff needs persistence + cosine gate | **PASS (signal) / MIXED (raw patch count)** |
| **Spike 1C:** Building typology (4 km spatial-block CV) | Binary water-using Macro-F1 `>= 0.75` | Macro-F1 **0.647** (all `n=1,567`) / **0.659** (`>=1,000 m²`, `n=800`); **`factory` F1 = 0.795**, large water-using PR-AUC = **0.877** | **FAIL** (passes for `factory` alone; factory/warehouse overlap limits binary Macro-F1) |
| **Spike 1C (V5):** Permit overlap with triaged `unknown` roofs | One-sided `p < 0.05` against 467 `zone_wells.json` markers | Baseline (`n=22`): `22.7%` vs `13.4%` (`p=0.164`); Expanded (`n=49`, `p>=0.70`): `16.3%` vs `12.4%` (`p=0.259`) | **FAIL** |
| **Spike 2 (LORO):** 12-regency industrial land CV (40 m) | Precision `>= 0.80` & Recall `>= 0.80` | 1:5 LORO AUC **0.921**, P **0.682**, R **0.717**, F1 **0.699** (8/12 regencies AUC `> 0.96`; Kota Semarang dense urban lowered P to `0.354`) | **FAIL** |
| **Spike 2 (Module A):** 35-regency Spearman `rho` vs 2023 declared | `rho_AlphaEarth > rho_OSM` (`0.5195`) | AlphaEarth `rho = 0.2132` (expected) / `0.1515` (thresholded) vs OSM `rho = 0.5195` (`p = 0.0014`) | **FAIL** |

---

## Spike 1 Deep Dive (Module B — Semarang–Demak)

### 1A. Spatial Hold-Out Roof Detection (`col < 2500` train, `col >= 2500` test)
Evaluated on 200,000 pixels across 2022–2025 (115,918 west train; 84,082 east test) using OSM buildings (`y = 1`) vs. IO LULC 2017–2023 stably non-built land (`y = 0`):

| Model | Hold-Out Accuracy | Roof Recall | Non-Roof Specificity | ROC-AUC | PR-AUC |
|---|---:|---:|---:|---:|---:|
| Baseline Sentinel-2 9-band HGB (`build_leads.py`) | 94.50% | 98.90% | 92.60% | — | — |
| **AlphaEarth V1 Linear Probe (`LogisticRegression`)** | **99.18%** | **98.91%** | **99.26%** | **0.9993** | **0.9982** |
| **AlphaEarth V1 HGB (`max_iter=200`)** | **99.11%** | 97.51% | **99.65%** | 0.9991 | 0.9978 |

**Takeaway:** Even a plain linear probe on AlphaEarth V1 cuts spatial hold-out error by **85%** and non-roof false positives by **10×** (21× for HGB) compared to the 9-band Sentinel-2 optical classifier—without any cloud-masking or dry-season compositing.

### 1B. Temporal Change & Stability (2022 → 2025)
- **507 verified Module B new roofs:** median 2022→2025 cosine distance = **`0.1336`** (`2023`: `0.1573`, `2024`: `0.1404`, `2025`: `0.1112`).
- **Pre-2022 existing OSM buildings (`n = 20,000` px):** median cosine distance = **`0.0269`**, false-new pixel rate (`p22 < 0.35 & p25 >= 0.50`) = **`0.0020`** (0.20%).
- **Stable non-built land (`n = 20,000` px):** median cosine distance = **`0.0301`**, false-new pixel rate = **`0.0029`** (0.29%).
- **Caveat on raw single-step differencing:** Running `p22 < 0.35 & p25 >= 0.50` across the entire 15M-pixel grid *without* a multi-year persistence rule, cosine gate, or road/elongation filter produces `3,843` patches (`1,000 m²–25 ha`) and captures **79.7% (404/507)** of the S2+S1 leads. Production Module B integration must therefore pair AlphaEarth's roof probabilities with both **2-year persistence** (`2023–2025` + S2/S1 2026) and a **cosine-distance threshold** (e.g., `cos_dist >= 0.08`).

### 1C. Building-Use Typology (4 km Spatial-Block CV) & Triage of the 65 Unknown Roofs
Across **1,567** labeled OSM buildings (`>= 250 m²`) spanning **49 spatial blocks (4 km × 4 km)**:
- **Multi-class per-class F1 (`LogisticRegression` on interior + 30 m context ring + log area):**
  - `factory` (`n = 593`): Precision `0.801`, Recall `0.789`, **F1 = `0.795`**
  - `hotel_mall_hospital` (`n = 410`): Precision `0.628`, Recall `0.732`, **F1 = `0.676`**
  - `warehouse` (`n = 354`): Precision `0.706`, Recall `0.548`, **F1 = `0.617`**
  - `residential` (`n = 210`): Precision `0.526`, Recall `0.576`, **F1 = `0.550`**
- **Binary water-using vs. non-target:**
  - All `>= 250 m²` (`n = 1,567`): Macro-F1 = `0.647` (**FAIL** vs `0.75`), Water-using F1 = `0.740`, PR-AUC = `0.811`.
  - Module-B scale `>= 1,000 m²` (`n = 800`): Macro-F1 = `0.659`, **Water-using Precision = `80.3%`, Recall = `78.6%`, F1 = `0.794`, PR-AUC = `0.877`**.
- **Why Macro-F1 fell short of `0.75`:** At 10 m resolution, industrial warehouses and manufacturing factories share nearly identical corrugated roofs, loading aprons, and industrial-park surroundings.
- **Triage of the 65 `unknown` roofs in critical/damaged zones:** Model flags **27** roofs at `p >= 0.70` (**31** at `p >= 0.50`; predicted breakdown: 31 `factory`, 13 `hotel_mall_hospital`, 11 `warehouse`, 10 `residential`). Adding those to V5 *diluted* overlap with 2022 permitted wells (`22.7% -> 16.3%`, `p = 0.259`), consistent with the fact that brand-new 2023–2025 buildings inside a no-new-permit zone are unlikely to sit atop older 2022 permits even when drilling new unregistered wells.
- **Recommendation for Module B:** Do **not** auto-promote `unknown` roofs into official lead counts. Use AlphaEarth `p_water_using` strictly as a **`WEAK` inspector prioritization sort key** on the `unknown` site-check tab (e.g., ranking the top 27 high-probability `factory` roofs first for field visits).

---

## Spike 2 Deep Dive (Module A — All 35 Central Java Regencies)

### What Worked vs. What Was Falsified
1. **Pixel-level industrial detection transfers well across rural/peri-urban regencies:** On 12-fold leave-one-regency-out (1:5) CV, **8 of 12 regencies achieved ROC-AUC `0.96–0.99` and F1 `0.79–0.92`** (Sragen `0.921`, Jepara `0.907`, Cilacap `0.898`, Batang `0.847`, Karanganyar `0.830`, Kudus `0.798`). However, dense urban **Kota Semarang** dropped precision to `0.354` (port/commercial urban core mimics industrial parks at 40 m), pulling pooled LORO F1 to `0.699`.
2. **AlphaEarth uncovered 3–6× more industrial/commercial land in under-mapped regencies** (e.g., Kab. Pati `1.22 -> 8.29 km²`, Kota Surakarta `0.31 -> 2.00 km²`, Kab. Boyolali `1.33 -> 3.60 km²`, Kab. Klaten `0.57 -> 2.77 km²`, Kab. Pekalongan `0.55 -> 3.51 km²`), cutting the fully-floored regency count from **24/35 (79.7% of declared volume)** to **7/35 (54.3%)**.
3. **Critical negative finding (hypothesis falsified!):**
   - AlphaEarth industrial area did **not** beat OSM's Spearman rank correlation with 2023 official ESDM declared abstraction (`rho = 0.2132 / 0.1515` vs OSM `0.5195`, $p = 0.0014$).
   - Crucially, **all four largest groundwater-declaring regencies remained floored even with uniform satellite industrial area**: Kab. Kendal (`20.90 Mm³`, AEF `8.12 km²`), Kab. Jepara (`16.46 Mm³`, AEF `4.22 km²`), Kab. Kudus (`14.43 Mm³`, AEF `2.85 km²`), and Kab. Semarang (`12.14 Mm³`, AEF `3.00 km²`).
   - **Root cause:** The Module A flooring problem in those top regencies is **not merely OSM under-mapping**—it reflects true heterogeneity in **water abstraction per km² of industrial land** (and potentially non-industrial commercial/PDAM/aquaculture wells included in ESDM's regency totals) compared to Kota Semarang's `1.15–1.91 Mm³/km²` anchor. Furthermore, at 40 m natural prevalence (`0.59%` industrial, LORO PR-AUC `0.144`, F1 `0.232`), large rural regencies accumulate false-positive probability mass across towns and large agricultural/commercial roofs, pushing their predicted industrial area up and destroying rank correlation against declared pumping.
- **Recommendation for Module A:** **Do NOT replace `build_regency_estimates.py`'s OSM industrial proxy with a 40 m AlphaEarth classifier in production.** Keep Spike 2 as a documented negative/diagnostic result confirming that cross-regency business pumping requires **sector/intensity data** (e.g., BPS industrial directory or ESDM permit registries), not just uniform industrial land area.

---

## Artifacts Produced on Branch `exp/alphaearth-spikes-1-2`
- `PREREGISTRATION.md` — pre-registered splits and pass/fail criteria
- `fetch_index.py`, `fetch_ground_truth.py`, `fetch_semarang_aef.py`, `fetch_jateng_aef.py`, `fetch_overture_industrial.py` — reproducible open-data fetchers
- `run_spike1.py`, `results_spike1.json` — Spike 1 code and exact metrics
- `run_spike2.py`, `results_spike2.json` — Spike 2 code and exact metrics
- `plot_results.py`, `figures/spike1_summary.png`, `figures/spike2_summary.png` — summary visualizations
- `FINDINGS.md` — this report

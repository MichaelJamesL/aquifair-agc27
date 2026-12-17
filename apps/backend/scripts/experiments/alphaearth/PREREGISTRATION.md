# Pre-registration: AlphaEarth Foundations V1 Spikes 1 & 2

Written 2026-12-17, before any AlphaEarth V1 model is trained or evaluated on Semarang or Central Java test data.
Pass/fail marks are copied from `docs/google-embeddings-integration-latex/main.tex` (Section 8) with operational details fixed below. Failures will be reported honestly as failures.

## Common Data Source & De-quantization
- Dataset: Google AlphaEarth Foundations Satellite Embedding V1 (`GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL`, `CC-BY 4.0`), accessed via public Source Cooperative COGs (`s3://us-west-2.opendata.source.coop/tge-labs/aef/v1/annual/`).
- De-quantization per pixel band `v` (stored as `int8`, `-128` = NoData):
  `x = ((v / 127.5) ** 2) * sign(v)`.
- Fixed random seed across all splits and models: `SEED = 20261217`.

---

## Spike 1 (Priority 1): Module B Roof Detection & Typology Benchmark (Semarang–Demak)

### 1A. Spatial Hold-Out Roof Detector Benchmark
- Grid: exact `build_leads.py` UTM 49S grid (`415000–465000 E`, `9215000–9245000 N`, `3000 × 5000` at 10 m).
- Labels:
  - Positive (`y = 1`): pixels inside OSM tagged building footprints (`building=*`), eroded by 1 pixel where large enough or pixel-centered on verified polygons.
  - Negative (`y = 0`): pixels stably non-built (`water`, `trees`, `flooded vegetation`, `crops`, `bare ground`, `rangeland` — IO LULC classes `{1, 2, 4, 5, 8, 11}`) across all years 2017–2023 in `io-lulc-annual-v02`, at least 30 m away from any OSM building polygon.
- Features: 64-dim de-quantized AlphaEarth V1 embedding vector per pixel (years 2022–2025).
- Spatial hold-out (identical boundary to `build_leads.py`): train strictly west of `440,000 E` (`col < 2500`), evaluate strictly east of `440,000 E` (`col >= 2500`).
- Classifier: `HistGradientBoostingClassifier(max_iter=200, random_state=SEED)` and linear `LogisticRegression` (L2) baseline.
- Pass criterion (1A): Hold-out accuracy `> 94.5%` (matching/beating the current 9-band Sentinel-2 detector's 94.5% accuracy and 92.6% non-roof specificity).

### 1B. Temporal Change & False-Positive Stability on 2022–2025
- On the 507 verified new roofs from `apps/backend/data/leads.json` (built years 2023–2025) vs. stable pre-2022 buildings and stable non-built control patches:
  - Measure AlphaEarth cosine distance `1 - dot(e_2022, e_2025)` and probability shift `P_roof(2025) - P_roof(2022)`.
  - Compare false-positive rate on bare soil / non-built land and timing consistency against existing buildings.

### 1C. Building-Use Typology Classification (5-Fold Spatial-Block CV) & Triage of the 65 Unknown Roofs
- Ground truth: OSM labeled buildings in Semarang–Demak grouped into:
  - Water-using commercial/industrial: `factory`, `hotel_mall_hospital` (hotels, malls, retail centers, hospitals)
  - Non-target built: `warehouse`, `residential`
- Features per building polygon: patch-pooled 64-dim AlphaEarth 2025 vector (mean over interior + mean over 30 m context ring + log area = 129 features).
- Validation: 5-fold **spatial-block** cross-validation (4 km × 4 km UTM spatial blocks so neighboring buildings in the same estate/block never leak across train and test!).
- Pass criterion (1C): Macro-F1 `>= 0.75` for binary separation of **water-using (`factory` + `hotel/mall/hospital`) vs. non-target (`warehouse` + `residential`)** on 4 km spatial-block CV (and report full multi-class F1).
- Downstream evaluation on the **65 `unknown` roofs inside critical/damaged zones** (`apps/backend/data/leads.json`):
  - Score all 65 patches strictly as `WEAK` / `CALCULATED` predictions.
  - Run a pre-registered **V5 permit-overlap check** using `apps/backend/data/zone_wells.json` (467 official permitted wells, 250 m radius, size-quintile-matched permutation null, 10,000 draws) on the expanded lead pool (`22 classified + high-confidence water-using unknown`).

---

## Spike 2 (Priority 2): Uniform 35-Regency Industrial Footprint (Central Java, Module A)

- Area: all 35 kabupaten/kota of Central Java (`apps/backend/data/regions.geojson`).
- Resolution: 20 m–40 m COG internal overview (or 25 m / 40 m grid matching `build_regency_estimates.py`'s 25 m rasterization), preserving AlphaEarth's linear composability while fitting comfortably on a 15.4 GB RAM / 48.8 GB disk laptop.
- Ground truth:
  - Positives: pixels inside OSM `landuse=industrial` polygons (`osm_jateng_industrial.json`), trained on a **well-mapped subset of regencies** (Kota Semarang, Kab. Demak, Kab. Sukoharjo, Kab. Cilacap, Kab. Kudus, Kab. Batang — or full leave-one-regency-out across all regencies with `>= 0.5 km²` OSM industrial land).
  - Negatives: non-industrial pixels sampled outside OSM industrial polygons (stratified across built-up non-industrial urban cores and rural/agricultural land).
- Validation:
  1. **Leave-One-Regency-Out (LORO) pixel & area CV** across the well-mapped regencies (report pixel ROC-AUC, precision, recall, F1, and predicted-vs-OSM industrial area correlation).
  2. **Provincial Spearman correlation** with official 2023 ESDM declared groundwater abstraction (`apps/backend/data/accounts.json`) across all 35 regencies: AlphaEarth industrial area vs. OSM `landuse=industrial` area.
  3. **Floor-rate audit:** How many of the **24 currently floored regencies** (and what share of the 111.59 Mm³/yr blinded volume) become unfloored when substituting AlphaEarth industrial area into the exact `regency_model` formula (keeping Kota Semarang's 15–25 Mm³/yr local anchor)?
- Pass criteria (Spike 2):
  - LORO precision/recall `>= 0.80` (or ROC-AUC `>= 0.92` & F1 `>= 0.80`) on held-out regency industrial land; AND
  - Spearman rank correlation with 2023 official ESDM declared abstraction across all 35 regencies strictly exceeds OSM's Spearman correlation.

# AquiFair backend

FastAPI service for **AquiFair** (method report: `docs/groundwater-accounts-latex`). The Python package and settings still use the project's old name, `neraca`.

It serves the three modules of the report and owns the one write path:

- **A. Groundwater accounts** - declared vs estimated use per regency or city, the gap range, the official taxable value and tax, and the undeclared-use scenario.
- **B. Inspection leads** - lead list and cards, public district counts, field feedback, and hit rate per lead class.
- **C. Pipe planning** - subsidence periods, pipe-priority weights, and the West Semarang water supply test status.
- **O5. Source register** - every number carries a label (`OFFICIAL`, `MEASURED`, `TESTED`, `CALCULATED`, `WEAK`, `SCENARIO`, `MISSING`) and source ids.

The heavy geospatial work stays offline. This service reads precomputed results; it does not process Sentinel-1 at request time.

## Real data only

The seed files in `data/` are generated from real public sources:

- **Central Java energy and minerals office** open-data API: declared abstraction and taxable value for all 35 regencies and cities, 2020-2023.
- **Central Java Governor Regulation 7/2025**: base prices and weights. The service computes `taxable value = base price x (0.6 S + 0.4 P)` instead of transcribing the printed table.
- **Semarang City Regulation 2024**: water utility sales and registered abstraction.
- **Sentinel-1 LiCSAR** processed results: subsidence period medians.
- **West Semarang water supply** official and news sources: capacity, uptake, connections.
- **geoBoundaries ADM2**: the 35 Central Java boundaries.
- **OpenStreetMap coastline** (Overture Maps base land): the zone, regency and district outlines are fitted to it, because the source maps use a simplified coast and miss reclaimed land such as Tanjung Emas port.
- **2022 Semarang-Demak groundwater basin zone map** (Central Java energy and minerals office, under Ministerial Regulation 31/2018): zone polygons and the 467 drilled-well markers, digitised from the vector PDF (`data/zones.geojson`, `data/zone_wells.json`).
- **Groundwater tax collected** in Semarang City 2022-2024 (City Regulation 2/2024, Governor Decree 100.3.3.1/211/2025) and the pre-2025 price tables (Governor Regulations 19/2017 and 54/2018) for check V1.
- **Piped coverage per district**: Statistics Indonesia, Semarang City in Figures 2024, and the Demak open-data portal 2025 (proxy for lead filter 4).
- **Lead layers**: Sentinel-2 L2A dry-season composites 2021-2026, Microsoft building footprints, IO land cover, OpenStreetMap classes, Overture Maps places (class when OSM has none), GADM districts, and AlphaEarth 2025 embeddings (a weak hint for roofs with no class).
- **Regency model** (estimated use outside Semarang City, `CALCULATED`, not validated): Statistics Indonesia population for Central Java 2020-2023 and households by drinking-water source (Susenas 2020, 2021, 2023), OpenStreetMap industrial land.

No synthetic data is used in the API. Where a layer has not been obtained, the response says `MISSING` or `unavailable` and gives the reason.

## Stack

- Python 3.12, FastAPI, Pydantic v2, pydantic-settings
- SQLAlchemy 2.0 + PostgreSQL (`psycopg` 3) for the feedback store
- Alembic migrations
- uv, ruff, mypy, pytest

## Run locally

```bash
cd apps/backend
cp .env.example .env
docker compose up -d db

uv sync --dev
uv run alembic upgrade head
uv run uvicorn neraca.main:app --reload
```

The compose file publishes Postgres on **55432** to avoid the common 5432 conflict. Internal containers still use 5432.

Open <http://localhost:8000/docs>.

### Database without Docker

Set `NERACA_DATABASE_URL` to any PostgreSQL instance, then run `uv run alembic upgrade head`.

For a quick local schema without Alembic, set `NERACA_AUTO_CREATE_TABLES=true`. Migrations are still the supported path.

## Tests and checks

```bash
uv run pytest
uv run ruff check .
uv run ruff format --check .
uv run mypy src
```

Tests use an in-memory SQLite database so they do not need Postgres. The application itself always uses Postgres. Set `NERACA_TEST_DATABASE_URL` to run the same tests against Postgres.

## API

Base path: `/api/v1`

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | service and database status |
| GET | `/meta/config` | labels, roles, units |
| GET | `/regions` | 35 regencies and cities |
| GET | `/regions/geojson` | filtered ADM2 boundaries |
| GET | `/accounts?year=2023` | module A, all regions |
| GET | `/accounts/{region_id}` | one account |
| GET | `/accounts/{region_id}/history` | declared use and taxable value, 2020-2023 |
| GET | `/accounts/{region_id}/scenario?undeclared_m3=5000000` | the user-set slider |
| GET | `/accounts/{region_id}/billing-check` | V1 |
| GET | `/tariffs?wilayah=C` | the 25-row taxable value table, computed from the regulation's formula (`wilayah` is the price region) |
| GET | `/leads?stage=1-4` | inspector-only list (`X-Role: inspector`); `stage` = funnel step `1`, `1-2`, `1-3`, `1-4` (leads, default) or `unknown` (site checks) |
| GET | `/leads/public/summary` | district counts only |
| GET | `/leads/{id}` | inspector-only lead card |
| GET | `/leads/{id}/image/{2022\|2026}` | inspector-only Sentinel-2 before/after chip (PNG) |
| POST | `/leads/{id}/feedback` | record a field visit |
| GET | `/leads/{id}/feedback` | visit history |
| GET | `/leads/stats/hit-rate` | V6, per lead class |
| GET | `/pipes/periods` | subsidence periods |
| GET | `/pipes/priority?w_demand=&w_damage=&w_supply=` | weighted ranking |
| GET | `/pipes/spam-test` | V7/V8 status and wording |
| GET | `/maps/zones` | 2022 groundwater zone polygons (GeoJSON) |
| GET | `/maps/zone-wells` | the 467 drilled-well markers of the zone map |
| GET | `/maps/pdam-coverage` | piped coverage per district, with outlines (filter 4 proxy) |
| GET | `/maps/ground` | sinking per period, height, estimated clay and zone on 200 m cells, plus the six boreholes |
| GET | `/sources` | O5 source register |
| GET | `/validation` | V1-V8 |

### Roles

There is no login. The UI dropdown sends `X-Role: public|regulator|inspector|planner` (or `?role=`). It only gates views:

- `public` sees district counts, never lead addresses.
- `inspector` sees leads and can post feedback.
- `regulator` and `planner` use the accounts, validation, and pipes views.

This is a demo gate, not security. Do not treat it as authentication.

## Provenance shape

```json
{
  "value": 10069814,
  "unit": "m3/yr",
  "label": "OFFICIAL",
  "source_ids": ["ESDM-NPA-2023"],
  "note": null
}
```

Ranges have `low`, `central`, `high`, `unit`, `label`, and `source_ids`.

## Architecture

```text
src/neraca/
  api/            FastAPI routers, dependencies, error mapping
  schemas/        Pydantic request/response models
  services/       use cases and business rules
  domain/         entities, enums, value objects, taxable value formula
  repositories/   seed loader, seed-file models, feedback protocol, SQL implementation
  infrastructure/ database engine, ORM, migrations
data/             curated real-data seed files
scripts/          build_seed.py and raw open-data API responses
tests/            unit, API, and data-integrity tests
```

Dependency direction: `api -> services -> domain`, with repositories behind protocols. Routers do not contain business logic; services do not import FastAPI or SQLAlchemy.

## Rebuild seed data

```bash
uv run python scripts/build_seed.py
```

The script reads `scripts/raw/esdm_*.json` and `realdata/semarang/admin/idn_adm2.geojson`, then rewrites `data/`. The raw CKAN responses are checked in so the build is reproducible without the network.

The B and C layers have their own offline builders. They read raw downloads under `realdata/` (not in git) and
write the files in `data/` that the API serves:

| Script | Writes | Inputs |
|---|---|---|
| `digitise_zones.py <pdf>` | `zones.geojson`, `zone_wells.json`, `realdata/semarang/zones/pdf_sea.geojson` | the official 2022 zone map PDF |
| `fetch_overture_land.py` | `realdata/semarang/admin/overture/land_jateng.geojson` | Overture Maps base land (run with `uv run --no-project --with duckdb`) |
| `fit_coastline.py` | `zones.geojson`, `regions.geojson`, `pdam_coverage.json` (outlines only) | Fits the outlines to the OSM coast and makes each layer an exact coverage (one shared border between neighbours, no GADM slivers). Reads the raw geoBoundaries, GADM and PDF outlines, so reruns give the same files; run after `digitise_zones.py`, `build_seed.py` or `build_pdam_coverage.py`, then rerun `build_regency_estimates.py` and `build_leads.py` (run with `uv run --no-project --with shapely --with pyproj`) |
| `build_pdam_coverage.py` | `pdam_coverage.json` | Statistics Indonesia (Semarang City 2024), Demak open data, GADM |
| `build_pipe_cells.py` | `pipe_cells.json` | file 07 demand blocks, clay and Sentinel-1 bundle, GADM |
| `build_ground.py` | `ground.json` | Sentinel-1 bundle (sinking, WorldCover water), LiCSAR elevation, six clay boreholes, `zones.geojson`; rerun after `digitise_zones.py` or `fit_coastline.py` (dependencies in the docstring) |
| `fetch_s2_composites.py <years>` | `realdata/semarang/leads/s2_<year>.npz` | Planetary Computer Sentinel-2 L2A |
| `fetch_s1_composites.py 2022 2026` | `realdata/semarang/leads/s1_<year>.npz` | Planetary Computer Sentinel-1 RTC |
| `fetch_az_v4.py` | `realdata/arizona/v4/` | ADWR Wells 55 + CWS areas, IO land cover |
| `fetch_overture_places.py` | `realdata/semarang/leads/overture/places.json` | Overture Maps places (run with `uv run --no-project --with duckdb`) |
| `build_leads.py` | `leads.json`, `lead_chips/` | S2 and S1 composites, footprints, OSM, Overture places, zones, coverage |
| `build_regency_estimates.py [--fetch]` | `estimates.json`, `account_terms.json` (method `regency_model`) | Statistics Indonesia population and water source, OSM industrial land; see the script docstring |
| `build_method_thumbs.py <realdata/semarang> <aef.npy>` | `apps/web/public/methods/*.webp` | pictures in the Methods page diagrams, cut from the S2, S1, roof-probability, zone and AlphaEarth layers |
| `run_checks.py [--only=V4,V5,V7,V8]` | `check_results.json`, `pipes.json` (water supply test), `validation.json` | see `prereg_v5_v7_v8.md` |

<p align="center">
  <img src="apps/web/public/AquiFair_logo_for_light_bg.png" alt="AquiFair" width="320">
</p>

<p align="center">
  <img src="apps/web/public/ITB_logo.png" alt="Institut Teknologi Bandung" height="48">
  &nbsp;&nbsp;&nbsp;
  <img src="apps/web/public/UI_logo.png" alt="Universitas Indonesia" height="48">
</p>

<p align="center">
  <b>Who pumps, who pays, and where pipes should replace pumps in sinking Central Java.</b><br>
  Built for the <b>ASEAN Geospatial Challenge (AGC) 2027</b>.
</p>

<p align="center">
  <a href="https://aquifair.vercel.app"><b>Live app</b></a> ·
  <a href="https://aquifair-api.vercel.app/docs"><b>API docs</b></a> ·
  <a href="#run-it-locally"><b>Run it locally</b></a>
</p>

![AquiFair walkthrough: accounts map, Semarang account, inspection leads, pipe priority and the 3D sinking block](docs/readme/tour.gif)

## The problem

Semarang is one of the fastest-sinking cities in the world, and groundwater pumping is a main
cause. On paper the city's pumping looks small: **Semarang City declared 10.07 million m³ of
groundwater in 2023**, but the validated estimate of what it actually used is **27.9–54.7
million m³**. Part of that gap is wells that are under-reported or not registered at all. That
means tax that is never billed, and pumping that never shows up in the plans meant to stop it.

AquiFair puts that gap on a map. It turns public records and satellite data into three tools,
one for each agency that can act on them.

![AquiFair landing page](docs/readme/landing.png)

## What it does

### A. Groundwater accounts: who pumps and who pays

For each of Central Java's **35 regencies and cities** (2020–2023), the app compares declared
abstraction with estimated use. The gap is priced with the official groundwater price table
(Central Java Governor Regulation 7/2025). Each regency opens into a full account: declared vs
estimated, taxable gap, tax at stake and where the gap comes from. The gap has three sources:
real decline, under-reporting by permit holders, and unregistered wells.

![Groundwater accounts map for Central Java](docs/readme/accounts.png)

![Semarang City groundwater account](docs/readme/account-detail.png)

### B. Inspection leads: where to knock first

Sentinel-2 imagery (2021–2026) finds large new roofs built since 2022. Each roof goes through
four yes-or-no filters. Leads get no score.

| Filter | Roofs left |
|---|---|
| 1. New roof since 2022, at least 1,000 m² | 507 |
| 2. Water-using class (factory, hotel, mall, hospital) | 79 |
| 3. Inside a *critical* or *damaged* conservation zone, where new wells are limited or banned | 22 |
| 4. Piped coverage below 50 % (hotels, malls and hospitals only) | **20 leads** |

For 65 more roofs in those zones, the map data doesn't say what the building is. The app lists
them as site checks and sorts them with a satellite hint (see [Methodology](#methodology-at-a-glance)).

Inspectors see each lead with before/after satellite images and record what they find on site.
The public view shows only counts per district, never addresses.

![Inspection leads on the 2022 conservation zone map](docs/readme/leads.png)

### C. Pipes instead of pumps: where new supply helps most

Planners weigh unserved groundwater demand, soft-clay thickness (how much damage sinking does)
and whether a block is not yet on new supply to rank **22 blocks of 4 km** in Semarang–Demak. The weights are theirs to
set, and the map re-ranks as they move the sliders. Two 3D views show the ground behind the
ranking: **Sinking block** shows how far each place has sunk, and **Cut the city** slices
through the clay. A before/after test of the West Semarang water supply checks whether sinking
slowed where pipes arrived. So far the result is *inconclusive*.

![Pipe priority grid](docs/readme/pipes.png)

### Labels and sources

Each figure carries a label, such as *official*, *measured*, *validated*, *not validated* or
*missing*, and links to its sources. Estimates are shown as ranges. Missing data is marked as
missing and never shown as zero. The **Methods** page explains how each number is built.

A short tour opens the first time you visit a page. The **Page tour** button replays it.

### Roles

The sign-in page is a role picker with no password, for the demo. Lead addresses are shown
to inspectors only.

| Role | Who | Main tool |
|---|---|---|
| Public | anyone | overview, with lead counts per district |
| Regulator | revenue agency, city council | A. Groundwater accounts |
| Inspector | provincial energy and minerals office | B. Inspection leads |
| Planner | water utility, planning agency, public works | C. Pipes instead of pumps |

## Methodology at a glance

**The whole method on one page.** A: declared use is compared with a validated estimate, and
the gap is priced with the official formula (taxable value = base price × (0.6 S + 0.4 P), tax =
20 % of taxable value). S and P are weights set by the regulation.
B: new roofs found by satellite pass four filters to become leads, and field visits feed back
a hit rate. C: Sentinel-1 sinking maps feed a pipe-priority map with user-set weights, and a
before/after test of the West Semarang water supply.

![Method overview: groundwater accounts, inspection leads, pipes instead of pumps](docs/neraca-app-guide-latex/figures/method-overview.png)

**How new roofs are found (module B).** Cloud-masked Sentinel-2 composites (June–October,
2021–2026) give 9 features per 10 m pixel. A gradient-boosting model learns roof vs not-roof
from 200,000 samples and is tested on a spatial hold-out it never saw: 94.5 % accuracy and
98.9 % roof recall. A temporal rule dates each roof. Patch filters drop roads and very large
areas. A Sentinel-1 radar check keeps only buildings that appeared after 2022, which leaves
507 new buildings.

**How unknown roofs are ranked (module B).** 65 new roofs in restricted zones have no building
type in the map data. A logistic regression on Google's AlphaEarth satellite embeddings (2025),
trained on 1,567 labelled Semarang buildings, estimates how likely each one is to be a large
water user. 27 of the 65 score 0.70 or higher. In tests on 4 km blocks it had not seen, the
model reached an F1 of 0.80 for factories but a macro-F1 of only 0.65 for water users against
other buildings. It is labelled a weak hint: it sorts the site checks and never turns a roof
into a lead.

![Module B: roof classifier, new-roof rule and radar check, filters to leads, and the AlphaEarth hint that ranks unknown roofs](docs/neraca-app-guide-latex/figures/roof-detector.png)

**Accounts and pipes in detail (modules A and C).**
- **A1:** the 16 km volume split gives Semarang City a P10/P50/P90 of 27.9 / 43.8 / 54.7 Mm³
  a year, confirmed in two unseen regions.
- **A2:** the gap is priced with the official price table, and billing check V1 passes.
- **C1:** demand, clay and new supply are rescaled to 0–1 and weighted into the 22-block grid.
- **C2:** the water supply before/after test, checked with placebo years, a placebo area and an
  Arizona control, comes out inconclusive.

![Accounts and pipes: volume split, gap and price, pipe-priority grid, water supply test](docs/neraca-app-guide-latex/figures/accounts-pipes.png)

## Data

All data is real and public. No synthetic data is used.

- **Declared abstraction and groundwater price**: Central Java energy and minerals
  office open data (2020–2023) and Governor Regulation 7/2025
- **Land subsidence**: Sentinel-1 InSAR (LiCSAR)
- **New buildings**: Sentinel-2 L2A dry-season composites 2021–2026, Microsoft building
  footprints, OpenStreetMap and Overture Maps places
- **Building type hint**: Google AlphaEarth Foundations satellite embeddings (2025)
- **Conservation zones and drilled wells**: the 2022 Semarang–Demak groundwater basin zone map,
  digitised from the official vector PDF
- **Piped coverage**: Statistics Indonesia, Semarang City 2024, and the Demak open-data
  portal 2025
- **Boundaries and coastline**: geoBoundaries, GADM and the OpenStreetMap coastline

The heavy geospatial processing runs offline (`apps/backend/scripts`). The API serves the
precomputed results.

## How it is built

```
apps/
├── web/        Next.js 16 · React 19 · Tailwind CSS v4 · MapLibre GL · three.js
└── backend/    FastAPI · Pydantic v2 · SQLAlchemy 2 · PostgreSQL · Alembic
    ├── data/      precomputed seed files the API serves
    ├── scripts/   offline builders (satellite, zone map, coastline, leads)
    └── tests/
docs/           method reports and the app guide
```

- **Web**: works on desktop, tablet and phone, and reads everything from the API.
- **API**: read-only over the seed files, plus one write path: inspector field feedback, stored
  in PostgreSQL.
- **Hosting**: Vercel for both apps and Neon for PostgreSQL (Singapore region).
- **Staging**: <https://aquifair-staging.michaeliman.xyz>, deployed from `develop` ([`deploy/`](deploy/README.md)).

## Run it locally

You need **Node.js 20.9+**, **Python 3.12**, [**uv**](https://docs.astral.sh/uv/) and
**Docker** (for PostgreSQL).

**1. Start the API** at <http://localhost:8000>:

```bash
cd apps/backend
cp .env.example .env
docker compose up -d db          # PostgreSQL on port 55432
uv sync --dev
uv run alembic upgrade head      # create the feedback table
uv run uvicorn main:app --reload
```

Interactive API docs are at <http://localhost:8000/docs>. Without PostgreSQL the maps and
accounts still load. Only `/health` and inspector feedback need the database.

**2. Start the web app** at <http://localhost:3000>, in a second terminal:

```bash
cd apps/web
cp .env.example .env.local
npm install
npm run dev
```

If the API runs somewhere other than `http://localhost:8000/api/v1`, set `NEXT_PUBLIC_API_URL`
in `apps/web/.env.local`.

**3. Run the tests:**

```bash
cd apps/backend
uv run pytest
```

## More detail

- [`apps/backend/README.md`](apps/backend/README.md): API endpoints, data sources and the
  offline builders
- [`apps/web/README.md`](apps/web/README.md): routes, components and map layers

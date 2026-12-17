from __future__ import annotations

import json
from pathlib import Path

import pytest

from neraca.domain.enums import ProvenanceLabel
from neraca.repositories.seed import SeedStore

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


def test_seed_store_loads_and_links_every_source() -> None:
    seed = SeedStore(DATA_DIR)
    assert len(seed.regions) == 35
    assert len(seed.sources) >= 30
    assert seed.available_years() == [2020, 2021, 2022, 2023]


def test_every_region_has_an_official_npa_region() -> None:
    seed = SeedStore(DATA_DIR)
    assert {region.wilayah for region in seed.regions.values()} == {"A", "B", "C"}
    assert len([region for region in seed.regions.values() if region.wilayah == "A"]) == 15
    assert len([region for region in seed.regions.values() if region.wilayah == "B"]) == 15
    assert len([region for region in seed.regions.values() if region.wilayah == "C"]) == 5


def test_accounts_have_no_value_without_a_declared_volume() -> None:
    seed = SeedStore(DATA_DIR)
    for record in seed.declared.values():
        if record.npa_value_idr is not None:
            assert record.declared_m3 is not None


def test_semarang_2023_is_the_documented_value() -> None:
    seed = SeedStore(DATA_DIR)
    record = seed.declared_for("3374", 2023)
    assert record is not None
    assert record.declared_m3 == 10_069_814


def test_geojson_has_exactly_the_35_regions() -> None:
    seed = SeedStore(DATA_DIR)
    features = seed.geometry["features"]
    assert len(features) == 35
    ids = {feature["properties"]["region_id"] for feature in features}
    assert ids == set(seed.regions)


def test_no_synthetic_records_are_marked_available() -> None:
    seed = SeedStore(DATA_DIR)
    if seed.leads.status == "available":
        assert seed.leads.items, "available leads must contain records"
    else:
        assert seed.leads.items == []
    if seed.pipe_cells.status == "available":
        assert seed.pipe_cells.items, "available pipe cells must contain records"
    else:
        assert seed.pipe_cells.items == []


def test_all_seed_files_are_valid_json() -> None:
    for path in sorted(DATA_DIR.glob("*.json")):
        json.loads(path.read_text(encoding="utf-8"))


def test_ground_keeps_gaps_and_rising_cells() -> None:
    ground = SeedStore(DATA_DIR).ground
    land = [height is not None for height in ground.height_m]
    assert [period.key for period in ground.periods] == ["2014_17", "2018_22", "2023_26"]
    for period in ground.periods:
        rates = [rate for rate, on_land in zip(period.mm_yr, land, strict=True) if on_land]
        missing = sum(rate is None for rate in rates) / len(rates)
        assert missing == pytest.approx(period.missing_share, abs=1e-4)
        assert 0.2 < missing < 0.28  # not filled from neighbours
        assert min(rate for rate in rates if rate is not None) < 0  # not clamped at zero
    for values in (ground.clay_m, ground.zone, *(period.mm_yr for period in ground.periods)):
        assert all(value is None for value, on_land in zip(values, land, strict=True) if not on_land)


def test_ground_clay_is_labelled_as_an_estimate() -> None:
    ground = SeedStore(DATA_DIR).ground
    assert ground.layers.clay.label is ProvenanceLabel.CALCULATED
    assert ground.layers.sinking.label is ProvenanceLabel.MEASURED
    assert len(ground.boreholes) == 6
    clay = [value for value in ground.clay_m if value is not None]
    assert max(clay) <= max(hole.clay_m for hole in ground.boreholes)


def test_ground_height_has_no_missing_cells_stored_as_zero() -> None:
    """The research bundle held height 0 where the radar had no reading, which put deep clay under hills."""
    ground = SeedStore(DATA_DIR).ground
    heights = [height for height in ground.height_m if height is not None]
    assert sum(height == 0 for height in heights) / len(heights) < 0.02
    for height, clay in zip(ground.height_m, ground.clay_m, strict=True):
        assert height is None or height < 26 or clay == 0

from __future__ import annotations

import pytest
from pydantic import ValidationError

from neraca.domain.models import GroundGrid
from neraca.repositories.seed import SeedStore
from tests.conftest import DATA_DIR


def test_ground_rejects_a_layer_of_the_wrong_size() -> None:
    raw = SeedStore(DATA_DIR).ground.model_dump()
    raw["periods"][0]["mm_yr"] = raw["periods"][0]["mm_yr"][:-1]
    with pytest.raises(ValidationError, match="9600 cells"):
        GroundGrid.model_validate(raw)

import json
import pathlib

import pytest
from pydantic import ValidationError

from sva_contracts import SCHEMAS, can_transition

FIX = pathlib.Path(__file__).resolve().parents[2] / "fixtures"
CASES = sorted((FIX / "cases").glob("*.json"))


def load(p):
    return json.loads(p.read_text(encoding="utf-8"))


def test_fixture_set_is_present():
    assert len(CASES) >= 50
    assert {load(p)["schema"] for p in CASES} == set(SCHEMAS)


@pytest.mark.parametrize("path", CASES, ids=lambda p: p.stem)
def test_case(path):
    c = load(path)
    model = SCHEMAS[c["schema"]]
    if c["valid"]:
        model.model_validate(c["data"])
    else:
        with pytest.raises(ValidationError):
            model.model_validate(c["data"])


@pytest.mark.parametrize("t", load(FIX / "transitions.json"), ids=lambda t: f"{t['from']}->{t['to']}")
def test_transition(t):
    assert can_transition(t["from"], t["to"]) is t["allowed"]

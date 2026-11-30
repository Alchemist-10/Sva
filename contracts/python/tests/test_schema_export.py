import json
import pathlib

from export_schema import render

SCHEMA_DIR = pathlib.Path(__file__).resolve().parents[2] / "schema"


def test_committed_json_schema_matches_models():
    for name, text in render().items():
        assert (SCHEMA_DIR / f"{name}.schema.json").read_text(encoding="utf-8") == text, f"run export_schema.py ({name})"

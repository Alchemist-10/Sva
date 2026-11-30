"""Write JSON Schema for every contract to contracts/schema. Run after changing models."""

import json
import pathlib

from sva_contracts import SCHEMAS

OUT = pathlib.Path(__file__).resolve().parents[1] / "schema"


def render() -> dict[str, str]:
    return {n: json.dumps(m.model_json_schema(), indent=2, ensure_ascii=False, sort_keys=True) + "\n" for n, m in SCHEMAS.items()}


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for name, text in render().items():
        (OUT / f"{name}.schema.json").write_text(text, encoding="utf-8")
    print(f"wrote {len(SCHEMAS)} schemas to {OUT}")

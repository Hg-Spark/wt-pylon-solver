from __future__ import annotations

import csv
import json
import re
from pathlib import Path
from typing import Any, Iterable


FLIGHTMODELS = Path("aces.vromfs.bin_u/gamedata/flightmodels")
WPCOST = Path("char.vromfs.bin_u/config/wpcost.blkx")
NATIONS = frozenset({
    "usa", "germany", "ussr", "britain", "japan",
    "china", "italy", "france", "sweden", "israel",
})

# UI-only insignia/event glyphs embedded in Datamine's localized vehicle names.
# Keep legitimate designation characters such as "+" (AV-8B+) and "×" (8×8).
AIRCRAFT_NAME_MARKERS = "⋠␗␙␠▀▂▃▄▅◔◄◊◘◐◌◢◍◥◗○◆◡☢\uf059"
_NAME_MARKER_TRANSLATION = str.maketrans("", "", AIRCRAFT_NAME_MARKERS + "\u200b")


def read_unit_costs(root: Path) -> dict[str, Any]:
    path = root / WPCOST
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Failed to read wpcost: {path}: {exc}") from exc
    if not isinstance(data, dict):
        raise SystemExit(f"Invalid wpcost object: {path}")
    return data


def aircraft_nation(cost: Any) -> str | None:
    if not isinstance(cost, dict) or not isinstance(cost.get("country"), str):
        return None
    nation = cost["country"].removeprefix("country_")
    return nation if nation in NATIONS else None


def clean_aircraft_name(value: str) -> str:
    name = value.replace("\t", "").translate(_NAME_MARKER_TRANSLATION)
    return re.sub(r"\s+", " ", name).strip()


def all_aircraft_ids(root: Path, unit_costs: dict[str, Any] | None = None) -> Iterable[str]:
    flight_dir = root / FLIGHTMODELS
    if not flight_dir.is_dir():
        raise SystemExit(f"Datamine flightmodels directory not found: {flight_dir}")

    known_units = set(unit_costs if unit_costs is not None else read_unit_costs(root))

    for path in sorted(flight_dir.glob("*.blkx")):
        aircraft = path.stem.lower()
        if known_units and aircraft not in known_units:
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8-sig"))
        except (OSError, json.JSONDecodeError):
            continue
        if isinstance(data, dict) and isinstance(data.get("WeaponSlots"), dict):
            yield aircraft


def aircraft_names(root: Path | None) -> dict[str, tuple[str, str]]:
    """Use the game's tech-tree names; missing translations fall back to the ID."""
    if root is None:
        return {}
    path = root / "lang.vromfs.bin_u/lang/units.csv"
    if not path.is_file():
        return {}

    names: dict[str, tuple[str, str]] = {}
    with path.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.reader(handle, delimiter=";")
        header = [value.strip("<> ").lower() for value in next(reader, [])]
        english = header.index("english") if "english" in header else -1
        chinese = header.index("chinese") if "chinese" in header else -1
        if english < 0 and chinese < 0:
            return names
        for row in reader:
            if not row or not row[0].endswith(("_shop", "_0")):
                continue
            unit_id, suffix = row[0].rsplit("_", 1)
            en = clean_aircraft_name(row[english]) if 0 <= english < len(row) else ""
            zh = clean_aircraft_name(row[chinese]) if 0 <= chinese < len(row) else ""
            if not en and not zh:
                continue
            # A shop name takes precedence over a stat-card (_0) name.
            if suffix == "shop" or unit_id not in names:
                names[unit_id] = (zh, en)
    return names


def write_aircraft_index(output: Path, root: Path | None, unit_costs: dict[str, Any] | None = None) -> None:
    translations = aircraft_names(root)
    costs = unit_costs if unit_costs is not None else (read_unit_costs(root) if root is not None else {})
    aircraft_ids = sorted(
        path.stem for path in output.glob("*.json")
        if path.stem != "aircraft-index"
    )
    index = [
        {"id": unit_id, "zh": translations.get(unit_id, ("", ""))[0],
         "en": translations.get(unit_id, ("", ""))[1],
         "nation": aircraft_nation(costs.get(unit_id))}
        for unit_id in aircraft_ids
    ]
    (output / "aircraft-index.json").write_text(
        json.dumps(index, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"generated aircraft search index: {len(index)} aircraft")

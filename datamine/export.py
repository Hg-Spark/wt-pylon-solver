from __future__ import annotations

import json
import re
from pathlib import Path
from shutil import copyfile
from typing import Any

from .parser import parse_datamine_loadout
from .source import DatamineError, DatamineSource


def compact_option(weapon: dict[str, Any]) -> dict[str, Any]:
    return {
        "option_id": weapon.get("option_id"),
        "weapon_id": weapon.get("weapon_id"),
        "weapon_display_name": weapon.get("weapon_display_name") or weapon.get("weapon"),
        "count": weapon.get("count", 1),
        "weapon_category": weapon.get("weapon_category"),
        "weapon_subcategory": weapon.get("weapon_subcategory"),
        "damage": weapon.get("damage"),
        "counted_base_damage": weapon.get("counted_base_damage", 0) or 0,
        "weight_kg": weapon.get("weight_kg"),
        "icon_type": weapon.get("icon_type"),
        **{key: weapon[key] for key in ("required_option_ids", "banned_option_ids", "support") if weapon.get(key)},
    }


def compact_loadout(loadout: dict[str, Any], aircraft: str) -> dict[str, Any]:
    options: list[dict[str, Any]] = []
    seen: set[str] = set()
    for weapon in loadout.get("weapons", []):
        if not isinstance(weapon, dict):
            continue
        option_id = str(weapon.get("option_id") or "")
        if not option_id or option_id in seen:
            continue
        seen.add(option_id)
        options.append(compact_option(weapon))

    pylons: list[dict[str, Any]] = []
    for pylon in loadout.get("pylons", []):
        if not isinstance(pylon, dict):
            continue
        try:
            slot = int(pylon.get("slot"))
        except (TypeError, ValueError):
            continue
        option_ids = []
        for option in pylon.get("options", []):
            if not isinstance(option, dict):
                continue
            option_id = str(option.get("option_id") or "")
            if option_id and option_id in seen:
                option_ids.append(option_id)
        pylons.append({"slot": slot, "option_ids": option_ids})

    return {
        "reward_profile": loadout.get("reward_profile"),
        "options": options,
        "pylons": pylons,
    }


def write_aircraft(aircraft: str, source: DatamineSource, output: Path, icon_types: set[str]) -> bool:
    try:
        loadout = parse_datamine_loadout(aircraft, source=source)
    except DatamineError as exc:
        print(f"skip {aircraft}: {exc}")
        return False

    payload = compact_loadout(loadout, aircraft)
    if not payload["options"] or not payload["pylons"]:
        print(f"skip {aircraft}: no usable loadout")
        return False

    icon_types.update(
        option["icon_type"] for option in payload["options"]
        if isinstance(option.get("icon_type"), str)
        and re.fullmatch(r"[a-z0-9_-]+", option["icon_type"])
    )
    path = output / f"{aircraft}.json"
    path.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"wrote {aircraft}: {len(payload['options'])} options")
    return True


def prepare_icons(root: Path, output: Path, icon_types: set[str]) -> None:
    # Icons are available only from a local Datamine checkout.
    icon_source = output.parent.parent / ".icon-source"
    icon_source.mkdir(parents=True, exist_ok=True)
    for path in icon_source.glob("*.png"):
        path.unlink()

    icon_root = root / "atlases.vromfs.bin_u/gameuiskin"
    prepared_icons = 0
    for icon_type in sorted(icon_types):
        source_icon = icon_root / f"{icon_type}.png"
        if not source_icon.is_file():
            print(f"missing Datamine icon (fallback): {icon_type}")
            continue
        copyfile(source_icon, icon_source / f"{icon_type}.png")
        prepared_icons += 1
    print(f"prepared {prepared_icons}/{len(icon_types)} icon PNGs for sprite atlas")

from __future__ import annotations

import csv
import io
import re
from typing import Any, Dict, List, Mapping, Optional, Sequence

from .metrics import build_bombing_reward_profile, load_explosive_data
from .normalize import aces_repo_path, as_list, positive_int
from .options import build_option, parse_custom_preset_map
from .source import DatamineError, DatamineNotFound, DatamineSource


def parse_datamine_loadout(
    aircraft: str,
    *,
    source: Optional[DatamineSource] = None,
) -> Dict[str, Any]:
    unit_id = str(aircraft or "").strip().lower()
    if not unit_id:
        raise DatamineError("aircraft is required")
    if not re.fullmatch(r"[a-z0-9_-]+", unit_id):
        raise DatamineNotFound(
            f"Invalid aircraft ID '{aircraft}'. Use the exact Datamine ID, for example f_15e or su_34."
        )

    source = source or DatamineSource()
    flight_path = f"aces.vromfs.bin_u/gamedata/flightmodels/{unit_id.lower()}.blkx"
    flight_model = source.read_json(flight_path)
    weapon_slots = flight_model.get("WeaponSlots")
    if not isinstance(weapon_slots, dict):
        raise DatamineError(f"No WeaponSlots found for {unit_id}")

    wpcost = source.read_json("char.vromfs.bin_u/config/wpcost.blkx")
    unit_cost = wpcost.get(unit_id)
    if not isinstance(unit_cost, dict):
        raise DatamineError(f"No wpcost entry found for {unit_id}")
    wpcost_weapons = unit_cost.get("weapons")
    if not isinstance(wpcost_weapons, dict):
        raise DatamineError(f"No wpcost weapons found for {unit_id}")

    warpoints = source.read_json("char.vromfs.bin_u/config/warpoints.blkx")
    reward_profile = build_bombing_reward_profile(unit_cost, warpoints)

    localizer = _load_weapon_localizer(source)
    explosive_data = load_explosive_data(source)
    explosive_types = explosive_data["types"]
    damage_curve = explosive_data["damage_curve"]
    custom_map = parse_custom_preset_map(wpcost_weapons.get("custom_presets"))

    slots = sorted(
        [slot for slot in as_list(weapon_slots.get("WeaponSlot")) if isinstance(slot, dict)],
        key=lambda slot: int(slot.get("index") or 0),
    )
    if not slots:
        raise DatamineError(f"No weapon slots found for {unit_id}")

    # Keep non-damaging pods when a weapon explicitly depends on them.
    required_presets = set()
    for slot in slots:
        for preset in as_list(slot.get("WeaponPreset")):
            if isinstance(preset, dict):
                for dependency in as_list(preset.get("DependentWeaponPreset")):
                    if isinstance(dependency, dict):
                        required_presets.add((dependency.get("slot"), dependency.get("preset")))

    # Warm the disk cache for all first-level weapon references. This keeps a
    # remote Datamine source usable without turning one aircraft load into a
    # long serial chain of small GitHub requests.
    first_level_paths = []
    for slot in slots:
        for preset in as_list(slot.get("WeaponPreset")):
            if not isinstance(preset, dict):
                continue
            for weapon in as_list(preset.get("Weapon")):
                if isinstance(weapon, dict) and weapon.get("blk"):
                    first_level_paths.append(aces_repo_path(str(weapon["blk"])))
    source.prefetch(first_level_paths)

    weapons: List[Dict[str, Any]] = []
    for slot in slots:
        slot_index = positive_int(slot.get("index"), 0)
        if slot_index <= 0:
            continue
        for preset in as_list(slot.get("WeaponPreset")):
            if not isinstance(preset, dict):
                continue
            option = build_option(
                unit_id,
                slot_index,
                preset,
                source=source,
                localizer=localizer,
                explosive_types=explosive_types,
                damage_curve=damage_curve,
                wpcost_weapons=wpcost_weapons,
                custom_map=custom_map,
                required_presets=required_presets,
            )
            if option is not None:
                weapons.append(option)

    if not weapons:
        raise DatamineError(f"No suspended-armament options found for {unit_id}")

    slot_count = max(int(slot.get("index") or 0) for slot in slots)
    pylons = _build_pylons(slot_count, weapons)
    return {
        "aircraft": unit_id,
        "reward_profile": reward_profile,
        "weapons": weapons,
        "pylons": pylons,
    }


def _load_weapon_localizer(source: DatamineSource) -> Dict[str, str]:
    try:
        text = source.read_text("lang.vromfs.bin_u/lang/units_weaponry.csv")
    except DatamineError:
        return {}
    result: Dict[str, str] = {}
    reader = csv.reader(io.StringIO(text), delimiter=";")
    for row in reader:
        if len(row) < 2:
            continue
        key = str(row[0] or "").strip()
        english = str(row[1] or "").strip()
        if key and english:
            result[key] = english
    return result


def _build_pylons(slot_count: int, weapons: Sequence[Mapping[str, Any]]) -> List[Dict[str, Any]]:
    pylons = [{"slot": slot, "options": []} for slot in range(1, slot_count + 1)]
    for weapon in weapons:
        option_id = str(weapon.get("option_id") or "")
        if not option_id:
            continue
        for slot in weapon.get("slots", []):
            if isinstance(slot, int) and 1 <= slot <= slot_count:
                pylons[slot - 1]["options"].append({"option_id": option_id})
    return pylons

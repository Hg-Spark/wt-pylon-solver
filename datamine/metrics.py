from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Dict, List, Mapping, Optional, Sequence, Tuple

from .normalize import LeafWeapon, as_list, payload_block, wpcost_key_from_repo_path
from .source import DatamineError, DatamineSource


MASS_FIELDS = (
    "totalBombRocketMass",
    "totalGuidedBombMass",
    "totalNapalmBombMass",
)


def official_counted_damage(
    mapping: Mapping[str, int],
    wpcost_weapons: Mapping[str, Any],
) -> float:
    """Mirror the game's getWeaponDamage() calculation for custom presets."""
    # getBasesEstimatedDamageRewardArray() takes only the first parameter
    # from each custom-preset block before calling getWeaponDamage().
    for weapon_key, amount in mapping.items():
        info = wpcost_weapons.get(weapon_key)
        value = info.get("weaponDamage") if isinstance(info, dict) else None
        if isinstance(value, (int, float)) and value > 0:
            return float(value) * max(int(amount), 0)
        return 0.0
    return 0.0


def official_mapped_damage(
    mapping: Mapping[str, int],
    leaves: Sequence[LeafWeapon],
    wpcost_weapons: Mapping[str, Any],
) -> Optional[float]:
    if not mapping:
        return None

    # custom_presets may omit payloads, so require an exact count match.
    matched_counts: Dict[str, int] = {}
    for leaf in leaves:
        key = next((key for key in _candidate_wpcost_keys_for_leaf(leaf) if key in mapping), None)
        if key is None:
            return None
        matched_counts[key] = matched_counts.get(key, 0) + leaf.count
    if matched_counts != mapping:
        return None

    total = 0.0
    for key, count in mapping.items():
        info = wpcost_weapons.get(key)
        value = info.get("weaponDamage") if isinstance(info, dict) else None
        if not isinstance(value, (int, float)) or value <= 0:
            return None
        total += float(value) * count
    return total


def official_preset_damage(preset_name: str, wpcost_weapons: Mapping[str, Any]) -> Optional[float]:
    for key in candidate_preset_keys(preset_name):
        info = wpcost_weapons.get(key)
        value = info.get("weaponDamage") if isinstance(info, dict) else None
        if isinstance(value, (int, float)) and value > 0:
            return float(value)
    return None


def official_leaf_damage(leaves: Sequence[LeafWeapon], wpcost_weapons: Mapping[str, Any]) -> Optional[float]:
    if not leaves:
        return None
    total = 0.0
    for leaf in leaves:
        value = None
        for key in _candidate_wpcost_keys_for_leaf(leaf):
            info = wpcost_weapons.get(key)
            candidate = info.get("weaponDamage") if isinstance(info, dict) else None
            if isinstance(candidate, (int, float)) and candidate > 0:
                value = float(candidate)
                break
        if value is None:
            return None
        total += value * max(leaf.count, 1)
    return total


def candidate_preset_keys(preset_name: str) -> List[str]:
    keys = [preset_name]
    stripped = re.sub(r"_slot\d+(?:_x\d+)?$", "", preset_name)
    stripped = re.sub(r"_x\d+_slot\d+$", "", stripped)
    if stripped and stripped not in keys:
        keys.append(stripped)
    return keys


def _candidate_wpcost_keys_for_leaf(leaf: LeafWeapon) -> List[str]:
    keys = [
        wpcost_key_from_repo_path(leaf.path),
        leaf.weapon_id,
        Path(leaf.path).stem,
    ]
    return list(dict.fromkeys(key for key in keys if key))


def official_mapped_mass(mapping: Mapping[str, int], wpcost_weapons: Mapping[str, Any]) -> Optional[float]:
    if not mapping:
        return None
    total = 0.0
    found = False
    for weapon_key, amount in mapping.items():
        info = wpcost_weapons.get(weapon_key)
        if not isinstance(info, dict):
            continue
        mass = next((info.get(field) for field in MASS_FIELDS if isinstance(info.get(field), (int, float))), None)
        if isinstance(mass, (int, float)):
            total += float(mass) * max(int(amount), 0)
            found = True
    return total if found else None


def leaf_total_mass(leaves: Sequence[LeafWeapon]) -> Optional[float]:
    total = 0.0
    found = False
    for leaf in leaves:
        block = payload_block(leaf.data)
        mass = block.get("mass") if isinstance(block, dict) else None
        if isinstance(mass, (int, float)):
            total += float(mass) * max(leaf.count, 1)
            found = True
    return total if found else None


def _leaf_explosive_info(
    leaf: LeafWeapon,
    explosive_types: Mapping[str, Any],
) -> Optional[Dict[str, Any]]:
    block = payload_block(leaf.data)
    if not isinstance(block, dict):
        return None

    explosive_mass = block.get("explosiveMass")
    explosive_type = str(block.get("explosiveType") or "").strip()
    if not isinstance(explosive_mass, (int, float)) or explosive_mass <= 0:
        return None

    if not explosive_type or explosive_type == "tnt":
        strength = 1.0
        normalized_type = explosive_type or "tnt"
    else:
        info = explosive_types.get(explosive_type)
        strength = info.get("strengthEquivalent") if isinstance(info, dict) else None
        if not isinstance(strength, (int, float)) or strength <= 0:
            return None
        normalized_type = explosive_type

    mass = float(explosive_mass)
    strength_value = float(strength)
    return {
        "explosive_mass_kg": mass,
        "explosive_type": normalized_type,
        "strength_equivalent": strength_value,
        "tnt_equivalent_kg": mass * strength_value,
    }


def formula_damage_summary(
    leaves: Sequence[LeafWeapon],
    explosive_types: Mapping[str, Any],
    damage_curve: Sequence[Tuple[float, float]],
) -> Optional[float]:
    if not leaves or not damage_curve:
        return None

    total = 0.0
    for leaf in leaves:
        info = _leaf_explosive_info(leaf, explosive_types)
        if info is None:
            return None
        per_unit = _interpolate_curve(float(info["tnt_equivalent_kg"]), damage_curve)
        if per_unit is None:
            return None
        total += per_unit * max(leaf.count, 1)
    return total


def _interpolate_curve(
    value: float,
    points: Sequence[Tuple[float, float]],
) -> Optional[float]:
    if not points or value <= 0:
        return None
    ordered = sorted(points)
    if value <= ordered[0][0]:
        return ordered[0][1]
    for (x0, y0), (x1, y1) in zip(ordered, ordered[1:]):
        if value <= x1:
            if x1 == x0:
                return y1
            ratio = (value - x0) / (x1 - x0)
            return y0 + (y1 - y0) * ratio
    return ordered[-1][1]


def _parse_curve(value: Any) -> List[Tuple[float, float]]:
    if not isinstance(value, dict):
        return []
    points: List[Tuple[float, float]] = []
    for pair in value.values():
        if not isinstance(pair, list) or len(pair) < 2:
            continue
        x, y = pair[0], pair[1]
        if isinstance(x, (int, float)) and isinstance(y, (int, float)):
            points.append((float(x), float(y)))
    return sorted(set(points))


def load_explosive_data(source: DatamineSource) -> Dict[str, Any]:
    data = source.read_json("aces.vromfs.bin_u/gamedata/damage_model/explosive.blkx")
    if not isinstance(data, dict):
        return {"types": {}, "damage_curve": []}
    types = data.get("explosiveTypes")
    splash = data.get("explosiveTypeToSplashParams")
    curve = splash.get("explosiveMassToDamage") if isinstance(splash, dict) else None
    return {
        "types": types if isinstance(types, dict) else {},
        "damage_curve": _parse_curve(curve),
    }


def build_bombing_reward_profile(
    unit_cost: Mapping[str, Any],
    warpoints: Mapping[str, Any],
) -> Dict[str, Any]:
    block = warpoints.get("BombingRewardMultipliers")
    if not isinstance(block, dict):
        raise DatamineError("BombingRewardMultipliers missing from warpoints")

    table = block.get("piecewiseLinearTable")
    points_raw = table.get("v") if isinstance(table, dict) else None
    points: List[List[float]] = []
    for point in as_list(points_raw):
        if (
            isinstance(point, list)
            and len(point) >= 2
            and isinstance(point[0], (int, float))
            and isinstance(point[1], (int, float))
        ):
            points.append([float(point[0]), float(point[1])])
    points.sort(key=lambda point: point[0])
    if not points:
        raise DatamineError("BombingRewardMultipliers.piecewiseLinearTable is empty")

    def required_number(name: str) -> float:
        value = block.get(name)
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise DatamineError(f"BombingRewardMultipliers.{name} missing or invalid")
        return float(value)

    preset_dmg_min = required_number("presetDmgMin")
    preset_dmg_max = required_number("presetDmgMax")
    bombing_reward_modifier = required_number("bombingRewardModifier")
    fighter_bombing_reward_mul = required_number("fighterBombingRewardMul")
    prem_bombing_reward_mul = required_number("premBombingRewardMul")
    span = preset_dmg_max - preset_dmg_min
    if (
        preset_dmg_min <= 1
        or span <= 0
        or bombing_reward_modifier <= 1
        or fighter_bombing_reward_mul <= 0
        or prem_bombing_reward_mul <= 0
    ):
        raise DatamineError("Invalid BombingRewardMultipliers parameters")
    modifier_delta = bombing_reward_modifier - 1.0

    return {
        "is_fighter": unit_cost.get("unitClass") == "exp_fighter",
        "is_premium": unit_cost.get("costGold") is not None,
        "fighter_bombing_reward_mul": fighter_bombing_reward_mul,
        "prem_bombing_reward_mul": prem_bombing_reward_mul,
        # Algebraically reduced once at load time:
        # presetDmgScale * presetDmgMin / D == constant + inverseDamage / D.
        "low_reward_constant": preset_dmg_min * modifier_delta / span,
        "low_reward_inverse_damage": preset_dmg_min * (1.0 - modifier_delta * preset_dmg_min / span),
        "piecewise_linear_table": points,
    }

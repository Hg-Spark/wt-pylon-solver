from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Mapping, Optional, Sequence, Tuple

from .classification import classify_weapon, is_payload_leaf
from .metrics import (
    candidate_preset_keys,
    formula_damage_summary,
    leaf_total_mass,
    official_counted_damage,
    official_leaf_damage,
    official_mapped_damage,
    official_mapped_mass,
    official_preset_damage,
)
from .normalize import (
    LeafWeapon,
    aces_repo_path,
    as_list,
    humanize_id,
    payload_block,
    positive_int,
)
from .source import DatamineError, DatamineSource


def _related_option_ids(unit_id: str, preset: Mapping[str, Any], field: str) -> List[str]:
    result = []
    for entry in as_list(preset.get(field)):
        if not isinstance(entry, dict):
            continue
        slot, name = entry.get("slot"), entry.get("preset")
        if isinstance(slot, int) and slot > 0 and isinstance(name, str) and name:
            result.append(f"datamine:{unit_id}:{slot}:{name}")
    return result


def build_option(
    unit_id: str,
    slot_index: int,
    preset: Mapping[str, Any],
    *,
    source: DatamineSource,
    localizer: Mapping[str, str],
    explosive_types: Mapping[str, Any],
    damage_curve: Sequence[Tuple[float, float]],
    wpcost_weapons: Mapping[str, Any],
    custom_map: Mapping[Tuple[int, str], Mapping[str, int]],
    required_presets: set[Tuple[int, str]],
) -> Optional[Dict[str, Any]]:
    preset_name = str(preset.get("name") or "").strip()
    if not preset_name:
        return None
    required_ids = _related_option_ids(unit_id, preset, "DependentWeaponPreset")
    banned_ids = _related_option_ids(unit_id, preset, "BannedWeaponPreset")
    relations = {
        **({"required_option_ids": required_ids} if required_ids else {}),
        **({"banned_option_ids": banned_ids} if banned_ids else {}),
    }
    raw_weapons = [weapon for weapon in as_list(preset.get("Weapon")) if isinstance(weapon, dict)]
    if not raw_weapons:
        return None

    leaves: List[LeafWeapon] = []
    for weapon in raw_weapons:
        blk = weapon.get("blk")
        if not blk:
            continue
        trigger = str(weapon.get("trigger") or "").strip().lower()
        edit_preset_chapter = str(weapon.get("editPresetChapter") or "").strip().lower()
        multiplier = positive_int(weapon.get("bullets"), 1)
        leaves.extend(
            _resolve_leaf_weapons(
                source,
                str(blk),
                multiplier=multiplier,
                trigger=trigger,
                edit_preset_chapter=edit_preset_chapter,
                seen=(),
            )
        )
    leaves = _aggregate_leaves(leaves)
    if not leaves:
        return None

    identity_leaves = [leaf for leaf in leaves if is_payload_leaf(leaf)]
    if not identity_leaves:
        if (slot_index, preset_name) not in required_presets:
            return None
        mass = leaf_total_mass(leaves)
        return {
            "option_id": f"datamine:{unit_id}:{slot_index}:{preset_name}",
            "weapon_id": preset_name,
            "weapon_display_name": humanize_id(preset_name),
            "count": 1,
            "slots": [slot_index],
            "weight_kg": mass,
            "damage": 0.0,
            "counted_base_damage": 0.0,
            "weapon_category": "other",
            "support": True,
            "icon_type": preset.get("iconType"),
            **relations,
        }
    total_count = sum(max(leaf.count, 0) for leaf in identity_leaves)
    total_count = max(total_count, 1)

    weapon_ids = sorted({leaf.weapon_id for leaf in identity_leaves})
    weapon_id = weapon_ids[0] if len(weapon_ids) == 1 else "+".join(weapon_ids)
    names = []
    localized_count = 0
    for weapon_name in weapon_ids:
        localized = (
            localizer.get(f"weapons/{weapon_name}/short")
            or localizer.get(f"weapons/{weapon_name}")
        )
        if localized:
            localized_count += 1
        name = localized or humanize_id(weapon_name)
        if name not in names:
            names.append(name)
    display_name = " + ".join(names) if names else humanize_id(weapon_id)
    if len(weapon_ids) == 1 and localized_count == 0:
        preset_base = candidate_preset_keys(preset_name)[-1]
        preset_label = humanize_id(preset_base)
        if any(ch.isdigit() for ch in preset_label) and len(preset_label) < len(display_name):
            display_name = preset_label

    classification = classify_weapon(identity_leaves)
    official_map = custom_map.get((slot_index, preset_name), {})

    counted_base_damage = official_counted_damage(official_map, wpcost_weapons)

    # Prefer complete official weaponDamage values; estimate only as a fallback.
    damage = official_mapped_damage(official_map, identity_leaves, wpcost_weapons)
    if damage is None:
        damage = official_leaf_damage(identity_leaves, wpcost_weapons)
    if damage is None:
        damage = official_preset_damage(preset_name, wpcost_weapons)
    if damage is None:
        damage = formula_damage_summary(identity_leaves, explosive_types, damage_curve)
    weight_kg = official_mapped_mass(official_map, wpcost_weapons)
    if weight_kg is None:
        weight_kg = leaf_total_mass(identity_leaves)

    damage_per_unit: Optional[float]
    if isinstance(damage, (int, float)) and total_count > 0:
        damage_per_unit = float(damage) / total_count
    else:
        damage_per_unit = None

    option_id = f"datamine:{unit_id}:{slot_index}:{preset_name}"
    option = {
        "option_id": option_id,
        "weapon_id": weapon_id,
        "weapon_display_name": display_name,
        "count": total_count,
        "slots": [slot_index],
        "weight_kg": round(weight_kg, 3) if isinstance(weight_kg, (int, float)) else None,
        "base_damage_per_unit": damage_per_unit,
        "damage": float(damage) if isinstance(damage, (int, float)) else None,
        "counted_base_damage": float(counted_base_damage),
        "icon_type": preset.get("iconType"),
        **classification,
        **relations,
    }
    return option


def _resolve_leaf_weapons(
    source: DatamineSource,
    blk_path: str,
    *,
    multiplier: int,
    trigger: str,
    edit_preset_chapter: str,
    seen: Sequence[str],
) -> List[LeafWeapon]:
    repo_path = aces_repo_path(blk_path)
    if repo_path in seen:
        raise DatamineError(f"Recursive weapon container reference: {repo_path}")
    try:
        data = source.read_json(repo_path)
    except DatamineError:
        # Keep the option usable even when an ancillary weapon file is missing.
        return [
            LeafWeapon(
                path=repo_path,
                weapon_id=Path(repo_path).stem,
                count=max(multiplier, 1),
                trigger=trigger,
                edit_preset_chapter=edit_preset_chapter,
                data={},
            )
        ]

    inner_blk = data.get("blk") if isinstance(data, dict) else None
    is_container = bool(isinstance(data, dict) and (data.get("container") or (inner_blk and not data.get("bomb") and not data.get("rocket"))))
    if is_container and inner_blk:
        inner_count = positive_int(data.get("bullets"), positive_int(data.get("amountPerTier"), 1))
        return _resolve_leaf_weapons(
            source,
            str(inner_blk),
            multiplier=max(multiplier, 1) * max(inner_count, 1),
            trigger=trigger,
            edit_preset_chapter=edit_preset_chapter,
            seen=(*seen, repo_path),
        )

    weapon_data = data if isinstance(data, dict) else {}
    payload = payload_block(weapon_data)
    bullet_name = str(payload.get("bulletName") or weapon_data.get("bulletName") or "").strip()
    return [
        LeafWeapon(
            path=repo_path,
            weapon_id=bullet_name or Path(repo_path).stem,
            count=max(multiplier, 1),
            trigger=trigger,
            edit_preset_chapter=edit_preset_chapter,
            data=weapon_data,
        )
    ]


def _aggregate_leaves(leaves: Sequence[LeafWeapon]) -> List[LeafWeapon]:
    aggregated: Dict[Tuple[str, str, str], LeafWeapon] = {}
    for leaf in leaves:
        key = (leaf.path, leaf.trigger, leaf.edit_preset_chapter)
        previous = aggregated.get(key)
        if previous is None:
            aggregated[key] = leaf
        else:
            aggregated[key] = LeafWeapon(
                path=leaf.path,
                weapon_id=leaf.weapon_id,
                count=previous.count + leaf.count,
                trigger=leaf.trigger,
                edit_preset_chapter=leaf.edit_preset_chapter,
                data=leaf.data or previous.data,
            )
    return list(aggregated.values())


def parse_custom_preset_map(value: Any) -> Dict[Tuple[int, str], Dict[str, int]]:
    result: Dict[Tuple[int, str], Dict[str, int]] = {}
    if not isinstance(value, dict):
        return result
    for slot in as_list(value.get("slot")):
        if not isinstance(slot, dict):
            continue
        slot_index = positive_int(slot.get("index"), 0)
        if slot_index <= 0:
            continue
        for preset_name, mapping in slot.items():
            if preset_name == "index" or not isinstance(mapping, dict):
                continue
            clean: Dict[str, int] = {}
            for weapon_key, amount in mapping.items():
                if weapon_key == "BannedWeaponPreset":
                    continue
                if isinstance(amount, (int, float)) and amount > 0:
                    clean[str(weapon_key)] = int(amount)
            result[(slot_index, str(preset_name))] = clean
    return result

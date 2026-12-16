from __future__ import annotations

from typing import Any, Dict, Mapping, Optional, Sequence

from .normalize import LeafWeapon, payload_block


def _normalize_chapter(value: str) -> str:
    chapter = str(value or "").strip().lower().replace("_", " ")
    aliases = {
        "agm": "atgm",
        "guided bomb": "guided bombs",
        "fuel tank": "fuel tanks",
    }
    return aliases.get(chapter, chapter)


def _effective_chapter(leaf: LeafWeapon) -> str:
    return _normalize_chapter(leaf.edit_preset_chapter or leaf.trigger)


def _radar_seeker(leaf: LeafWeapon) -> Mapping[str, Any]:
    payload = payload_block(leaf.data)
    guidance = payload.get("guidance") if isinstance(payload, dict) else None
    if not isinstance(guidance, dict) and isinstance(leaf.data, dict):
        guidance = leaf.data.get("guidance")
    seeker = guidance.get("radarSeeker") if isinstance(guidance, dict) else None
    return seeker if isinstance(seeker, dict) else {}


def _is_anti_radiation_missile(leaves: Sequence[LeafWeapon]) -> bool:
    return any(
        str(_radar_seeker(leaf).get("targetSignatureType") or "").strip().lower() == "radarintercept"
        for leaf in leaves
    )


def _is_anti_ship_missile(leaves: Sequence[LeafWeapon]) -> bool:
    for leaf in leaves:
        seeker = _radar_seeker(leaf)
        if not seeker:
            continue
        signature = str(seeker.get("targetSignatureType") or "").strip().lower()
        if signature == "radarintercept":
            continue
        if seeker.get("active") is True and seeker.get("aircraftAsTarget") is False:
            return True
    return False


def _mapping_has_value(value: Any, key: str, predicate) -> bool:
    if isinstance(value, dict):
        for current_key, current_value in value.items():
            if str(current_key).lower() == key.lower() and predicate(current_value):
                return True
            if _mapping_has_value(current_value, key, predicate):
                return True
    elif isinstance(value, list):
        return any(_mapping_has_value(item, key, predicate) for item in value)
    return False


def _is_special_bomb(leaves: Sequence[LeafWeapon]) -> bool:
    for leaf in leaves:
        data = leaf.data
        if _mapping_has_value(data, "isDepthCharge", lambda value: value is True):
            return True
        if _mapping_has_value(data, "nukePower", lambda value: isinstance(value, (int, float)) and value > 0):
            return True
        if _mapping_has_value(
            data,
            "damageType",
            lambda value: isinstance(value, str) and value.strip().lower() == "napalm",
        ):
            return True
    return False


def _leaf_icon_type(leaf: LeafWeapon) -> str:
    payload = payload_block(leaf.data)
    value = payload.get("iconType") if isinstance(payload, dict) else None
    if not value and isinstance(leaf.data, dict):
        value = leaf.data.get("iconType")
    return str(value or "").strip().lower()


def _is_high_drag_bomb(leaves: Sequence[LeafWeapon]) -> bool:
    # editPresetChapter/trigger only identify the bomb chapter; the game's
    # high-drag display class is carried by the projectile iconType.  Keep
    # this one narrowly-scoped exception instead of using iconType for the
    # primary category.
    return any("high_drag" in _leaf_icon_type(leaf) for leaf in leaves)


def classify_weapon(leaves: Sequence[LeafWeapon]) -> Dict[str, Any]:
    chapters = {_effective_chapter(leaf) for leaf in leaves if _effective_chapter(leaf)}
    primary_categories = set()
    for chapter in chapters:
        if chapter in {"aam", "atgm"}:
            primary_categories.add("missile")
        elif chapter in {"bombs", "guided bombs"}:
            primary_categories.add("bomb")
        elif chapter == "rockets":
            primary_categories.add("rocket")
        else:
            primary_categories.add("other")

    category = next(iter(primary_categories)) if len(primary_categories) == 1 else "other"
    subcategory: Optional[str] = None

    if category == "missile":
        if chapters == {"aam"}:
            subcategory = "air_to_air"
        elif _is_anti_radiation_missile(leaves):
            subcategory = "anti_radiation"
        elif _is_anti_ship_missile(leaves):
            subcategory = "anti_ship"
        else:
            subcategory = "air_to_ground"
    elif category == "bomb":
        if "guided bombs" in chapters:
            subcategory = "guided_bomb"
        elif _is_high_drag_bomb(leaves):
            subcategory = "high_drag_bomb"
        elif _is_special_bomb(leaves):
            subcategory = "other_bomb"
        else:
            subcategory = "general_bomb"

    return {
        "weapon_category": category,
        "weapon_subcategory": subcategory,
    }


def is_payload_leaf(leaf: LeafWeapon) -> bool:
    trigger = leaf.trigger.lower()
    path = leaf.path.lower()
    if trigger in {"fuel tanks", "countermeasures", "cannon", "guns"}:
        return False
    if "/equipment/" in path or "/drop_tank/" in path or path.endswith("/dummy_weapon.blkx"):
        return False
    return True

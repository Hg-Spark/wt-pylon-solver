from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, List, Mapping


@dataclass(frozen=True)
class LeafWeapon:
    path: str
    weapon_id: str
    count: int
    trigger: str
    edit_preset_chapter: str
    data: Mapping[str, Any]


def payload_block(data: Mapping[str, Any]) -> Mapping[str, Any]:
    for key in ("bomb", "rocket", "bullet"):
        value = data.get(key)
        if isinstance(value, dict):
            return value
    return data


def humanize_id(value: str) -> str:
    text = re.sub(r"^(?:su|us|fr|uk|ger|jp|cn|it|swd|il)_", "", value, flags=re.IGNORECASE)
    text = re.sub(r"\s+", " ", text.replace("_", " ")).strip().upper()
    if not text:
        return value
    # Keep common weapon designations recognizable when no localization key
    # exists (AGM-130 is one current Datamine example).
    text = re.sub(r"\b(AGM|AIM|GBU|KH|KAB|FAB|S|R)\s+(?=\d)", r"\1-", text)
    return text


def aces_repo_path(blk_path: str) -> str:
    path = str(blk_path or "").strip().replace("\\", "/").lstrip("/")
    if path.lower().startswith("aces.vromfs.bin_u/"):
        result = path
    else:
        result = f"aces.vromfs.bin_u/{path}"
    if result.lower().endswith(".blk"):
        result = result[:-4] + ".blkx"
    # Datamine paths are normalized to lowercase in the repository even when
    # the in-game BLK reference uses GameData/Weapons/BombGuns casing.
    return result.lower()


def wpcost_key_from_repo_path(repo_path: str) -> str:
    path = normalize_repo_path(repo_path).lower()
    prefix = "aces.vromfs.bin_u/gamedata/weapons/"
    if path.startswith(prefix):
        path = path[len(prefix):]
    path = re.sub(r"\.blkx?$", "", path)
    return path.replace("/", "_")


def normalize_repo_path(path: str) -> str:
    return str(path or "").strip().replace("\\", "/").lstrip("/")


def as_list(value: Any) -> List[Any]:
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def positive_int(value: Any, fallback: int) -> int:
    if isinstance(value, bool):
        return fallback
    if isinstance(value, (int, float)) and value > 0:
        return int(value)
    try:
        parsed = int(str(value))
    except (TypeError, ValueError):
        return fallback
    return parsed if parsed > 0 else fallback

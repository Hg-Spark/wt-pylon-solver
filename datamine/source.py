from __future__ import annotations

import json
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, Iterable, Optional
from urllib.parse import quote

import requests

from .normalize import normalize_repo_path


REPOSITORY = "gszabi99/War-Thunder-Datamine"
DEFAULT_REF = "master"
RAW_BASE = "https://raw.githubusercontent.com"


class DatamineError(RuntimeError):
    pass


class DatamineNotFound(DatamineError):
    """Raised when an exact Datamine path/unit ID does not exist."""

    pass


class DatamineSource:
    """Read War Thunder Datamine files from a local checkout or GitHub raw files.

    A local checkout is preferred when ``WT_PYLON_SOLVER_DATAMINE_ROOT`` is set. Otherwise
    files are fetched lazily from GitHub and cached on disk.
    """

    def __init__(
        self,
        *,
        root: Optional[str | Path] = None,
        ref: Optional[str] = None,
        cache_dir: Optional[str | Path] = None,
        cache_ttl_seconds: Optional[int] = None,
    ) -> None:
        env_root = os.environ.get("WT_PYLON_SOLVER_DATAMINE_ROOT")
        self.root = Path(root or env_root).expanduser().resolve() if (root or env_root) else None
        self.ref = str(ref or os.environ.get("WT_PYLON_SOLVER_DATAMINE_REF") or DEFAULT_REF).strip() or DEFAULT_REF
        default_cache = Path(__file__).resolve().parents[1] / ".cache" / "datamine"
        self.cache_dir = Path(cache_dir or os.environ.get("WT_PYLON_SOLVER_DATAMINE_CACHE") or default_cache)
        ttl_env = os.environ.get("WT_PYLON_SOLVER_DATAMINE_CACHE_TTL")
        self.cache_ttl_seconds = int(cache_ttl_seconds if cache_ttl_seconds is not None else (ttl_env or 21600))
        self._text_cache: Dict[str, str] = {}
        self._json_cache: Dict[str, Any] = {}
        self._lock = threading.RLock()

    def read_text(self, relative_path: str) -> str:
        path = normalize_repo_path(relative_path)
        with self._lock:
            cached = self._text_cache.get(path)
        if cached is not None:
            return cached

        if self.root:
            local_path = self._resolve_local_path(path)
            try:
                text = local_path.read_text(encoding="utf-8-sig")
            except OSError as exc:
                raise DatamineNotFound(f"Datamine file not found: {path}") from exc
        else:
            cache_path = self.cache_dir / self.ref / path
            if self._cache_is_fresh(cache_path):
                try:
                    text = cache_path.read_text(encoding="utf-8-sig")
                except OSError:
                    text = self._fetch_remote(path, cache_path)
            else:
                text = self._fetch_remote(path, cache_path)

        with self._lock:
            self._text_cache[path] = text
        return text

    def read_json(self, relative_path: str) -> Any:
        path = normalize_repo_path(relative_path)
        with self._lock:
            cached = self._json_cache.get(path)
        if cached is not None:
            return cached
        text = self.read_text(path)
        try:
            value = json.loads(text)
        except json.JSONDecodeError as exc:
            raise DatamineError(f"Invalid Datamine JSON: {path}: {exc}") from exc
        with self._lock:
            self._json_cache[path] = value
        return value

    def prefetch(self, relative_paths: Iterable[str], *, max_workers: int = 8) -> None:
        if self.root:
            return
        paths = sorted({normalize_repo_path(path) for path in relative_paths if path})
        pending = []
        for path in paths:
            with self._lock:
                if path in self._text_cache:
                    continue
            cache_path = self.cache_dir / self.ref / path
            if self._cache_is_fresh(cache_path):
                continue
            pending.append(path)
        if not pending:
            return

        def fetch(path: str) -> None:
            cache_path = self.cache_dir / self.ref / path
            self._fetch_remote(path, cache_path)

        with ThreadPoolExecutor(max_workers=min(max_workers, len(pending))) as executor:
            futures = [executor.submit(fetch, path) for path in pending]
            for future in as_completed(futures):
                try:
                    future.result()
                except DatamineError:
                    # Best-effort warmup only. The normal read path below will
                    # decide whether a missing file is fatal for that option.
                    pass

    def _resolve_local_path(self, path: str) -> Path:
        assert self.root is not None
        direct = self.root / path
        if direct.exists():
            return direct
        parts = Path(path).parts
        if parts and self.root.name.casefold() == parts[0].casefold():
            nested = self.root.joinpath(*parts[1:])
            if nested.exists():
                return nested
        return direct

    def _cache_is_fresh(self, path: Path) -> bool:
        if not path.is_file():
            return False
        if self.cache_ttl_seconds < 0:
            return True
        age = time.time() - path.stat().st_mtime
        return age <= self.cache_ttl_seconds

    def _fetch_remote(self, path: str, cache_path: Path) -> str:
        url = f"{RAW_BASE}/{REPOSITORY}/{quote(self.ref, safe='')}/{quote(path, safe='/')}"
        timeout = 120 if path.endswith("wpcost.blkx") else 45
        try:
            response = requests.get(
                url,
                timeout=timeout,
                stream=True,
                headers={"User-Agent": "wt-pylon-solver/0.3"},
            )
            if response.status_code == 404:
                raise DatamineNotFound(f"Datamine file not found: {path}")
            response.raise_for_status()
        except DatamineNotFound:
            raise
        except requests.RequestException as exc:
            raise DatamineError(f"Failed to fetch Datamine file: {path}: {exc}") from exc

        cache_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = cache_path.with_suffix(cache_path.suffix + ".tmp")
        try:
            with tmp_path.open("wb") as handle:
                for chunk in response.iter_content(chunk_size=1024 * 1024):
                    if chunk:
                        handle.write(chunk)
            tmp_path.replace(cache_path)
            return cache_path.read_text(encoding="utf-8-sig")
        except OSError as exc:
            try:
                tmp_path.unlink(missing_ok=True)
            except OSError:
                pass
            raise DatamineError(f"Failed to cache Datamine file: {path}: {exc}") from exc

"""Safe local project directory validation, Git metadata inspection, and file reading."""

import hashlib
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

from fastapi import HTTPException, status

from app.services.code_intelligence.file_filter import (
    IGNORED_DIRS,
    MAX_FILE_SIZE_BYTES,
    detect_language,
    is_sensitive_file,
)

REMOTE_URL_RE = re.compile(r"url\s*=\s*(.+)")


def validate_local_directory(raw_path: str) -> Path:
    """Validate that the selected path exists and is a readable directory."""
    if not raw_path or not raw_path.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Project directory path cannot be empty.",
        )
    try:
        resolved = Path(raw_path.strip()).expanduser().resolve()
    except OSError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid directory path: {exc}",
        ) from exc

    if not resolved.exists() or not resolved.is_dir():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Directory not found: {resolved}",
        )
    return resolved


def detect_git_metadata(root: Path) -> Tuple[str, Optional[str]]:
    """Safely read .git/HEAD and .git/config without executing external commands."""
    branch = "local"
    remote_url: Optional[str] = None

    git_dir = root / ".git"
    if not git_dir.is_dir():
        return branch, remote_url

    head_file = git_dir / "HEAD"
    if head_file.is_file():
        try:
            head_text = head_file.read_text(encoding="utf-8", errors="ignore").strip()
            if head_text.startswith("ref: refs/heads/"):
                branch = head_text.removeprefix("ref: refs/heads/").strip()
            elif head_text:
                branch = head_text[:7]
        except OSError:
            pass

    config_file = git_dir / "config"
    if config_file.is_file():
        try:
            cfg_text = config_file.read_text(encoding="utf-8", errors="ignore")
            match = REMOTE_URL_RE.search(cfg_text)
            if match:
                remote_url = match.group(1).strip()
        except OSError:
            pass

    return branch, remote_url


def resolve_safe_project_file(root: Path, relative_path: str) -> Path:
    """Resolve a relative file path strictly inside the project root."""
    clean = relative_path.lstrip("/\\")
    target = (root / clean).resolve()
    if not target.is_relative_to(root):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access outside the selected project directory is forbidden.",
        )
    if not target.exists() or not target.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"File not found: {relative_path}",
        )
    return target


def list_local_tree(
    root: Path, extra_exclusions: Optional[List[str]] = None
) -> List[Dict[str, Any]]:
    """Walk a local project directory safely, excluding ignored directories."""
    excluded: Set[str] = set(IGNORED_DIRS)
    if extra_exclusions:
        excluded.update(x.strip().lower() for x in extra_exclusions if x.strip())

    entries: List[Dict[str, Any]] = []
    for dirpath, dirnames, filenames in os.walk(root, topdown=True):
        # Prune ignored directories in-place
        dirnames[:] = sorted(
            d for d in dirnames if d.lower() not in excluded and not d.startswith(".git")
        )
        rel_dir = Path(dirpath).relative_to(root)
        for d in dirnames:
            rel_path = (rel_dir / d).as_posix() if rel_dir != Path(".") else d
            entries.append(
                {
                    "path": rel_path,
                    "name": d,
                    "type": "tree",
                    "size": None,
                    "sha": hashlib.sha1(rel_path.encode("utf-8")).hexdigest(),
                }
            )
        for fname in sorted(filenames):
            rel_path = (rel_dir / fname).as_posix() if rel_dir != Path(".") else fname
            if is_sensitive_file(rel_path):
                continue
            full_file = Path(dirpath) / fname
            try:
                size = full_file.stat().st_size
                if size <= MAX_FILE_SIZE_BYTES:
                    raw = full_file.read_bytes()
                    sha = hashlib.sha1(raw).hexdigest()
                else:
                    sha = hashlib.sha1(f"{rel_path}:{size}".encode("utf-8")).hexdigest()
            except OSError:
                continue
            entries.append(
                {
                    "path": rel_path,
                    "name": fname,
                    "type": "blob",
                    "size": size,
                    "sha": sha,
                }
            )
            if len(entries) >= 5000:
                return entries
    return entries


def read_local_file(root: Path, relative_path: str) -> Dict[str, Any]:
    """Read UTF-8 file content from a validated local project file."""
    target = resolve_safe_project_file(root, relative_path)
    raw = target.read_bytes()
    if len(raw) > MAX_FILE_SIZE_BYTES * 2:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File is too large to display in the explorer.",
        )
    content = raw.decode("utf-8", errors="replace")
    return {
        "path": Path(relative_path).as_posix().lstrip("/"),
        "size": len(raw),
        "encoding": "utf-8",
        "content": content,
    }


def compute_local_languages(root: Path) -> Dict[str, int]:
    """Compute byte breakdown by detected programming language for a local project."""
    counts: Dict[str, int] = {}
    for item in list_local_tree(root):
        if item["type"] != "blob" or not item["size"]:
            continue
        lang = detect_language(item["path"])
        if lang:
            counts[lang] = counts.get(lang, 0) + int(item["size"])
    return counts

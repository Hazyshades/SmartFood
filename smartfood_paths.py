"""Portable filesystem conventions shared by SmartFood command-line tools.

The project keeps ingest fixtures below a logical *data root*.  This module is
intentionally dependency-free so scraper entrypoints can import it before any
browser or application dependencies are loaded.
"""

from __future__ import annotations

import os
import shutil
from pathlib import Path
from typing import Mapping


DATA_ROOT_ENV = "SMARTFOOD_DATA_ROOT"
EDGE_EXECUTABLE_ENV = "SMARTFOOD_EDGE_EXECUTABLE"
_APPLICATION_DIRECTORY = "SmartFood"


def repository_root() -> Path:
    """Return the repository containing this shared path contract.

    Keeping the resolver at the repository root makes this independent from
    the caller's current working directory and from which scraper imports it.
    """

    return Path(__file__).resolve().parent


def _path_value(value: str | Path | None) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _resolved_path(value: str | Path) -> Path:
    return Path(value).expanduser().resolve()


def _environment(environ: Mapping[str, str] | None) -> Mapping[str, str]:
    return os.environ if environ is None else environ


def resolve_data_root(
    explicit_root: str | Path | None = None,
    *,
    environ: Mapping[str, str] | None = None,
) -> Path:
    """Choose the logical data root.

    Explicit CLI values win over ``SMARTFOOD_DATA_ROOT``; when neither is
    supplied, the repository root is used.  A relative explicit/environment
    root is interpreted at the point it was supplied, while all fixture paths
    are later resolved relative to the selected root by :func:`resolve_data_path`.
    """

    configured_root = _path_value(explicit_root)
    if configured_root is None:
        configured_root = _path_value(_environment(environ).get(DATA_ROOT_ENV))
    return _resolved_path(configured_root) if configured_root is not None else repository_root()


def resolve_data_path(value: str | Path, data_root: Path) -> Path:
    """Resolve a data path without allowing relative values to leave its root.

    Absolute values remain explicit overrides.  Relative values are always
    rooted under ``data_root`` rather than under ``Path.cwd()``.
    """

    raw_path = Path(value).expanduser()
    if raw_path.is_absolute():
        return raw_path.resolve()

    root = Path(data_root).expanduser().resolve()
    resolved = (root / raw_path).resolve()
    try:
        resolved.relative_to(root)
    except ValueError as exc:
        raise ValueError(f"Relative data path escapes its data root: {value!s}") from exc
    return resolved


def _component_name(component: str) -> str:
    name = component.strip()
    if not name or name in {".", ".."} or "/" in name or "\\" in name:
        raise ValueError("Runtime component must be one non-empty path segment")
    return name


def _home_directory(environ: Mapping[str, str]) -> Path:
    for variable in ("USERPROFILE", "HOME"):
        configured = _path_value(environ.get(variable))
        if configured is not None:
            return _resolved_path(configured)

    home_drive = _path_value(environ.get("HOMEDRIVE"))
    home_path = _path_value(environ.get("HOMEPATH"))
    if home_drive is not None and home_path is not None:
        return _resolved_path(f"{home_drive}{home_path}")
    return Path.home().resolve()


def user_runtime_dir(
    component: str,
    *,
    environ: Mapping[str, str] | None = None,
) -> Path:
    """Return a per-user runtime directory for a SmartFood component.

    The directory is not created here; callers that need persistent browser
    state create it immediately before launching a browser.
    """

    environment = _environment(environ)
    local_app_data = _path_value(environment.get("LOCALAPPDATA"))
    xdg_state_home = _path_value(environment.get("XDG_STATE_HOME"))
    if local_app_data is not None:
        base = _resolved_path(local_app_data) / _APPLICATION_DIRECTORY
    elif xdg_state_home is not None:
        base = _resolved_path(xdg_state_home) / _APPLICATION_DIRECTORY
    else:
        # ``.local/state`` is the XDG default and is a reasonable, hidden
        # fallback on platforms without a configured application-data folder.
        base = _home_directory(environment) / ".local" / "state" / _APPLICATION_DIRECTORY
    return (base / _component_name(component)).resolve()


def default_browser_profile(
    component: str,
    *,
    environ: Mapping[str, str] | None = None,
) -> Path:
    """Return the default persistent browser profile outside the repository."""

    return user_runtime_dir(component, environ=environ) / "browser-profile"


def find_browser_executable(
    explicit: str | None = None,
    *,
    environ: Mapping[str, str] | None = None,
) -> Path | None:
    """Find an Edge executable while preserving configured overrides.

    Explicit and environment-supplied paths are returned even when they no
    longer exist.  The launch caller can then report a useful configuration
    error instead of silently selecting another browser.
    """

    environment = _environment(environ)
    configured = _path_value(explicit)
    if configured is None:
        configured = _path_value(environment.get(EDGE_EXECUTABLE_ENV))
    if configured is not None:
        return _resolved_path(configured)

    path_value = environment.get("PATH", "")
    for executable_name in ("msedge", "msedge.exe", "microsoft-edge"):
        discovered = shutil.which(executable_name, path=path_value)
        if discovered:
            return _resolved_path(discovered)

    for variable in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        base = _path_value(environment.get(variable))
        if base is None:
            continue
        candidate = _resolved_path(base) / "Microsoft" / "Edge" / "Application" / "msedge.exe"
        if candidate.is_file():
            return candidate.resolve()
    return None


__all__ = [
    "DATA_ROOT_ENV",
    "EDGE_EXECUTABLE_ENV",
    "default_browser_profile",
    "find_browser_executable",
    "repository_root",
    "resolve_data_path",
    "resolve_data_root",
    "user_runtime_dir",
]

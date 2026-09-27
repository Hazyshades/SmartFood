"""Перезапускает Korotko exporter, но не объявляет partial/error успехом."""

from __future__ import annotations

import argparse
import json
import socket
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from smartfood_paths import (
    default_browser_profile,
    find_browser_executable,
    resolve_data_path,
    resolve_data_root,
)


ANTIBOT_EXIT = 75

def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def repo_root(value: str) -> Path:
    """Compatibility wrapper for the historical ``--workspace`` option."""
    return resolve_data_root(value)


def source_root() -> Path:
    """Return the source checkout used to import Korotko child modules."""
    return Path(__file__).resolve().parent.parent


def parse_args() -> tuple[argparse.Namespace, list[str]]:
    parser = argparse.ArgumentParser(description="Повторять Korotko.fetch_all до полностью проверенного каталога.")
    parser.add_argument("--workspace", default="", help="Корень данных (совместимо с прежним workspace).")
    parser.add_argument("--runner-module", default="Korotko.fetch_all")
    parser.add_argument("--catalog", default="Korotko/catalog.json")
    parser.add_argument("--out-dir", default="Korotko/out")
    parser.add_argument("--max-restarts", type=int, default=30)
    parser.add_argument("--restart-delay-sec", type=float, default=60.0)
    parser.add_argument("--max-runs", type=int, default=0, help="0 = без лимита.")
    parser.add_argument("--log-file", default="Korotko/supervisor.log")
    parser.add_argument("--start-edge", action="store_true", help="Явно запустить Edge с CDP перед первым прогоном.")
    parser.add_argument("--edge-exe", default=None, help="Путь к Edge; иначе SMARTFOOD_EDGE_EXECUTABLE/PATH-поиск.")
    parser.add_argument("--edge-user-data-dir", default=None, help="Явный профиль Edge; по умолчанию пользовательский runtime-каталог.")
    parser.add_argument("--edge-debug-port", type=int, default=9222)
    parser.add_argument("--edge-start-url", default="https://kuper.ru/")
    parser.add_argument("--health-report", default="Korotko/export-report.json")
    args, passthrough = parser.parse_known_args()
    return args, passthrough[1:] if passthrough[:1] == ["--"] else passthrough


def append_log(path: Path, line: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as handle:
        handle.write(line + "\n")


def catalog_complete(path: Path) -> bool:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return False
    if not isinstance(payload, dict):
        return False
    source = payload.get("source") if isinstance(payload.get("source"), dict) else {}
    rows = payload.get("categories") if isinstance(payload.get("categories"), list) else []
    summary = payload.get("summary") if isinstance(payload.get("summary"), dict) else {}
    return bool(
        source.get("schema_version") == 2
        and rows
        and summary.get("total") == len(rows)
        and all(isinstance(row, dict) and row.get("status") == "done" for row in rows)
    )


def health_export_ready(data_root: Path, args: argparse.Namespace) -> bool:
    report_path = resolve_data_path(args.health_report, data_root)
    out_dir = resolve_data_path(args.out_dir, data_root)
    catalog_path = resolve_data_path(args.catalog, data_root)
    command = [
        sys.executable,
        "-u",
        "-m",
        "Korotko.validate_export",
        "--workspace",
        str(data_root),
        "--out-dir",
        str(out_dir),
        "--output",
        str(report_path),
        "--catalog",
        str(catalog_path),
        "--strict",
    ]
    return subprocess.run(command, cwd=str(source_root()), check=False).returncode == 0


def start_edge(data_root: Path, args: argparse.Namespace) -> None:
    executable = find_browser_executable(args.edge_exe)
    if executable is None:
        raise FileNotFoundError("Edge not found. Pass --edge-exe or set SMARTFOOD_EDGE_EXECUTABLE.")
    if not executable.is_file():
        raise FileNotFoundError(f"Edge not found: {executable}")
    profile = (
        resolve_data_path(args.edge_user_data_dir, data_root)
        if args.edge_user_data_dir
        else default_browser_profile("kuper-edge")
    )
    profile.mkdir(parents=True, exist_ok=True)
    subprocess.Popen(
        [
            str(executable),
            f"--remote-debugging-port={args.edge_debug_port}",
            f"--user-data-dir={profile}",
            args.edge_start_url,
        ],
        cwd=str(source_root()),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def wait_for_cdp(port: int, timeout_sec: float = 30.0) -> None:
    """Blocks until the debugging endpoint answers, or reports it never did."""
    deadline = time.monotonic() + timeout_sec
    host = "127.0.0.1"
    while time.monotonic() < deadline:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            probe.settimeout(1.0)
            if probe.connect_ex((host, port)) == 0:
                return
        time.sleep(0.5)
    raise TimeoutError(f"Edge CDP endpoint on {host}:{port} did not become ready within {timeout_sec:.0f}s.")


def main() -> None:
    args, passthrough = parse_args()
    data_root = repo_root(args.workspace)
    catalog_path = resolve_data_path(args.catalog, data_root)
    log_path = resolve_data_path(args.log_file, data_root)
    if args.start_edge:
        start_edge(data_root, args)
        wait_for_cdp(args.edge_debug_port)

    runner_args = list(passthrough)
    has_catalog_argument = any(argument == "--catalog" or argument.startswith("--catalog=") for argument in runner_args)
    if has_catalog_argument:
        raise SystemExit("Pass --catalog to Korotko.supervisor itself, not through runner arguments.")
    runner_args.extend(["--catalog", str(catalog_path)])
    has_cdp_argument = any(argument == "--cdp-url" or argument.startswith("--cdp-url=") for argument in runner_args)
    if args.start_edge and not has_cdp_argument:
        runner_args.extend(["--cdp-url", f"http://127.0.0.1:{args.edge_debug_port}"])

    runs = restarts = 0
    while True:
        runs += 1
        command = [sys.executable, "-u", "-m", args.runner_module, "--workspace", str(data_root)] + runner_args
        append_log(log_path, f"[{iso_now()}] run={runs} command={' '.join(command)}")
        code = subprocess.run(command, cwd=str(source_root()), check=False).returncode
        append_log(log_path, f"[{iso_now()}] run={runs} exit_code={code}")

        if code == ANTIBOT_EXIT:
            print("Stopped on Kuper anti-bot; complete verification before starting the supervisor again.", flush=True)
            raise SystemExit(ANTIBOT_EXIT)

        if code == 0 and catalog_complete(catalog_path):
            if health_export_ready(data_root, args):
                print(f"Korotko export is health-ready: {catalog_path}", flush=True)
                return
            print("Catalog crawl completed, but the export is not health-ready; see the validation report.", flush=True)
            raise SystemExit(3)
        if args.max_runs and runs >= args.max_runs:
            # Exhausting the run budget is not success: the catalog and the
            # validator never confirmed health-ready.
            print(
                f"Stopped after {runs} run(s) without a health-ready export; see {catalog_path}.",
                flush=True,
            )
            raise SystemExit(3)

        restarts += 1
        if restarts > args.max_restarts:
            raise SystemExit(code or 3)
        time.sleep(max(1.0, args.restart_delay_sec))


if __name__ == "__main__":
    main()

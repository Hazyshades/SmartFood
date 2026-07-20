"""Перезапускает Korotko exporter, но не объявляет partial/error успехом."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path


ANTIBOT_EXIT = 75

def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def repo_root(value: str) -> Path:
    return Path(value).resolve() if value.strip() else Path(__file__).resolve().parent.parent


def parse_args() -> tuple[argparse.Namespace, list[str]]:
    parser = argparse.ArgumentParser(description="Повторять Korotko.fetch_all до полностью проверенного каталога.")
    parser.add_argument("--workspace", default="")
    parser.add_argument("--runner-module", default="Korotko.fetch_all")
    parser.add_argument("--catalog", default="Korotko/catalog.json")
    parser.add_argument("--out-dir", default="Korotko/out")
    parser.add_argument("--max-restarts", type=int, default=30)
    parser.add_argument("--restart-delay-sec", type=float, default=60.0)
    parser.add_argument("--max-runs", type=int, default=0, help="0 = без лимита.")
    parser.add_argument("--stop-when-done", action="store_true")
    parser.add_argument("--log-file", default="Korotko/supervisor.log")
    parser.add_argument("--start-edge", action="store_true", help="Явно запустить Edge с CDP перед первым прогоном.")
    parser.add_argument("--edge-exe", default=r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
    parser.add_argument("--edge-user-data-dir", default=r"C:\temp\smartfood-kuper-edge-profile")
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


def health_export_ready(workspace: Path, args: argparse.Namespace) -> bool:
    report_path = (workspace / args.health_report).resolve()
    out_dir = (workspace / args.out_dir).resolve() if not Path(args.out_dir).is_absolute() else Path(args.out_dir).resolve()
    catalog_path = (workspace / args.catalog).resolve() if not Path(args.catalog).is_absolute() else Path(args.catalog).resolve()
    command = [
        sys.executable,
        "-u",
        "-m",
        "Korotko.validate_export",
        "--out-dir",
        str(out_dir),
        "--output",
        str(report_path),
        "--catalog",
        str(catalog_path),
        "--strict",
    ]
    return subprocess.run(command, cwd=str(workspace), check=False).returncode == 0


def start_edge(workspace: Path, args: argparse.Namespace) -> None:
    executable = Path(args.edge_exe)
    if not executable.is_file():
        raise FileNotFoundError(f"Edge not found: {executable}")
    profile = Path(args.edge_user_data_dir)
    profile.mkdir(parents=True, exist_ok=True)
    subprocess.Popen(
        [
            str(executable),
            f"--remote-debugging-port={args.edge_debug_port}",
            f"--user-data-dir={profile}",
            args.edge_start_url,
        ],
        cwd=str(workspace),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def main() -> None:
    args, passthrough = parse_args()
    workspace = repo_root(args.workspace)
    catalog_path = (workspace / args.catalog).resolve() if not Path(args.catalog).is_absolute() else Path(args.catalog).resolve()
    log_path = (workspace / args.log_file).resolve()
    if args.start_edge:
        start_edge(workspace, args)
        time.sleep(2)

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
        command = [sys.executable, "-u", "-m", args.runner_module, "--workspace", str(workspace)] + runner_args
        append_log(log_path, f"[{iso_now()}] run={runs} command={' '.join(command)}")
        code = subprocess.run(command, cwd=str(workspace), check=False).returncode
        append_log(log_path, f"[{iso_now()}] run={runs} exit_code={code}")

        if code == ANTIBOT_EXIT:
            print("Stopped on Kuper anti-bot; complete verification before starting the supervisor again.", flush=True)
            raise SystemExit(ANTIBOT_EXIT)

        if code == 0 and catalog_complete(catalog_path):
            if health_export_ready(workspace, args):
                print(f"Korotko export is health-ready: {catalog_path}", flush=True)
                return
            print("Catalog crawl completed, but the export is not health-ready; see the validation report.", flush=True)
            raise SystemExit(3)
        if args.max_runs and runs >= args.max_runs:
            return

        restarts += 1
        if restarts > args.max_restarts:
            raise SystemExit(code or 3)
        time.sleep(max(1.0, args.restart_delay_sec))


if __name__ == "__main__":
    main()

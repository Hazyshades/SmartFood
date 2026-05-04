"""Супервизор для Korotko/fetch_all.py (аналог kuper_nightly_supervisor)."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def repo_root(arg: str) -> Path:
    if arg.strip():
        return Path(arg).resolve()
    return Path(__file__).resolve().parent.parent


def parse_args() -> tuple[argparse.Namespace, list[str]]:
    parser = argparse.ArgumentParser(
        description="Перезапускать Korotko/fetch_all.py до завершения catalog (pending=0).",
    )
    parser.add_argument("--workspace", default="", help="Корень репо (по умолчанию родитель папки Korotko).")
    parser.add_argument(
        "--runner-script",
        default="Korotko/fetch_all.py",
        help="Скрипт-раннер относительно workspace.",
    )
    parser.add_argument(
        "--catalog",
        default="Korotko/catalog.json",
        help="Каталог прогресса: summary.pending == 0 => готово.",
    )
    parser.add_argument("--max-restarts", type=int, default=300)
    parser.add_argument("--restart-delay-sec", type=float, default=45.0)
    parser.add_argument("--max-runs", type=int, default=0, help="0 = без лимита.")
    parser.add_argument("--stop-when-done", action="store_true")
    parser.add_argument("--log-file", default="Korotko/supervisor.log")
    parser.add_argument(
        "--skip-edge-start",
        action="store_true",
        help="Не запускать Edge перед раннером (CDP уже поднят вручную).",
    )
    parser.add_argument(
        "--edge-exe",
        default=r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        help="Путь к msedge.exe (список argv — пробелы в пути допустимы).",
    )
    parser.add_argument(
        "--edge-user-data-dir",
        default=r"C:\temp\edge-5ka-profile",
        help="Профиль Edge для CDP.",
    )
    parser.add_argument("--edge-debug-port", type=int, default=9222)
    parser.add_argument("--edge-start-url", default="https://kuper.ru/")
    parser.add_argument(
        "--edge-start-command",
        default="",
        help=(
            "Опционально: одна строка для PowerShell -Command (если задана, "
            "имеет приоритет над --edge-exe). В PowerShell надёжнее не использовать "
            "и оставить пустым — тогда стартует Edge из --edge-exe."
        ),
    )
    args, passthrough = parser.parse_known_args()
    if passthrough and passthrough[0] == "--":
        passthrough = passthrough[1:]
    return args, passthrough


def append_log(path: Path, line: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.open("a", encoding="utf-8").write(line + "\n")


def read_korotko_done(catalog_path: Path, run_started_at_ts: float) -> bool:
    if not catalog_path.exists():
        return False
    if catalog_path.stat().st_mtime < run_started_at_ts:
        return False
    try:
        data = json.loads(catalog_path.read_text(encoding="utf-8"))
    except Exception:
        return False
    summary = data.get("summary")
    if not isinstance(summary, dict):
        return False
    total = summary.get("total")
    pending = summary.get("pending")
    return isinstance(total, int) and total > 0 and pending == 0


def start_edge_powershell(command: str, workspace: Path) -> None:
    subprocess.run(
        ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command],
        cwd=str(workspace),
        check=False,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def start_edge_direct(workspace: Path, exe: str, user_data: str, port: int, start_url: str) -> None:
    edge = Path(exe)
    if not edge.is_file():
        return
    profile = Path(user_data)
    profile.mkdir(parents=True, exist_ok=True)
    subprocess.Popen(
        [
            str(edge),
            f"--remote-debugging-port={port}",
            f"--user-data-dir={str(profile)}",
            start_url,
        ],
        cwd=str(workspace),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def main() -> None:
    args, passthrough = parse_args()
    workspace = repo_root(args.workspace)
    runner = (workspace / args.runner_script).resolve()
    catalog_path = (workspace / args.catalog).resolve()
    log_path = (workspace / args.log_file).resolve()

    if not runner.exists():
        raise FileNotFoundError(f"Runner not found: {runner}")

    run_count = 0
    restart_count = 0
    while True:
        run_count += 1
        entry = f"[{iso_now()}] run={run_count} restart={restart_count} runner={runner}"
        print(entry, flush=True)
        append_log(log_path, entry)

        if not args.skip_edge_start:
            if args.edge_start_command.strip():
                start_edge_powershell(args.edge_start_command.strip(), workspace)
            else:
                start_edge_direct(
                    workspace,
                    args.edge_exe,
                    args.edge_user_data_dir,
                    args.edge_debug_port,
                    args.edge_start_url,
                )
            time.sleep(2.0)

        run_started_at_ts = time.time()
        cmd = [sys.executable, "-u", str(runner), "--workspace", str(workspace)] + passthrough
        exit_code = subprocess.run(cmd, cwd=str(workspace), check=False).returncode

        entry = f"[{iso_now()}] run={run_count} exit_code={exit_code}"
        print(entry, flush=True)
        append_log(log_path, entry)

        if exit_code == 0 and args.stop_when_done and read_korotko_done(catalog_path, run_started_at_ts):
            done_line = f"[{iso_now()}] korotko catalog complete: {catalog_path}"
            print(done_line, flush=True)
            append_log(log_path, done_line)
            break

        if args.max_runs > 0 and run_count >= args.max_runs:
            append_log(log_path, f"[{iso_now()}] max_runs {args.max_runs}")
            break

        if exit_code == 0:
            time.sleep(max(1.0, float(args.restart_delay_sec)))
            continue

        restart_count += 1
        if restart_count > args.max_restarts:
            append_log(log_path, f"[{iso_now()}] max_restarts {args.max_restarts}")
            raise SystemExit(exit_code if exit_code != 0 else 1)

        append_log(
            log_path,
            f"[{iso_now()}] restart {restart_count}/{args.max_restarts} after {args.restart_delay_sec:.0f}s",
        )
        time.sleep(max(1.0, float(args.restart_delay_sec)))


if __name__ == "__main__":
    main()

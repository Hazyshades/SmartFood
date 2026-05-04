import argparse
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def parse_args() -> tuple[argparse.Namespace, list[str]]:
    parser = argparse.ArgumentParser(
        description=(
            "Supervise kuper_fetch_all_details.py and auto-restart it "
            "until export is completed."
        )
    )
    parser.add_argument(
        "--workspace",
        default=".",
        help="Workspace directory where kuper scripts are located.",
    )
    parser.add_argument(
        "--runner-script",
        default="tools/kuper/kuper_fetch_all_details.py",
        help="Path to runner script relative to workspace.",
    )
    parser.add_argument(
        "--index-json",
        default="kuper_all_details_index.json",
        help="Global index JSON path (used to detect completion).",
    )
    parser.add_argument(
        "--max-restarts",
        type=int,
        default=200,
        help="Max restart attempts after failed runner exits.",
    )
    parser.add_argument(
        "--restart-delay-sec",
        type=float,
        default=30.0,
        help="Delay before restarting runner after non-zero exit.",
    )
    parser.add_argument(
        "--max-runs",
        type=int,
        default=0,
        help="Hard limit for total runs. 0 means unlimited.",
    )
    parser.add_argument(
        "--stop-when-done",
        action="store_true",
        help="Stop supervisor when index shows all sections done.",
    )
    parser.add_argument(
        "--log-file",
        default="kuper_nightly_supervisor.log",
        help="Path to supervisor log file.",
    )
    parser.add_argument(
        "--edge-start-command",
        default=(
            r'"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" '
            r'--remote-debugging-port=9222 --user-data-dir="C:\temp\edge-5ka-profile"'
        ),
        help="PowerShell command to start Edge with CDP before each run.",
    )
    args, passthrough = parser.parse_known_args()
    if passthrough and passthrough[0] == "--":
        passthrough = passthrough[1:]
    return args, passthrough


def append_log(path: Path, line: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.open("a", encoding="utf-8").write(line + "\n")


def read_done(index_path: Path, run_started_at_ts: float) -> bool:
    if not index_path.exists():
        return False
    if index_path.stat().st_mtime < run_started_at_ts:
        return False
    try:
        payload = json.loads(index_path.read_text(encoding="utf-8"))
    except Exception:
        return False
    summary = payload.get("summary")
    if not isinstance(summary, dict):
        return False
    sections = summary.get("sections")
    done = summary.get("done_sections")
    return isinstance(sections, int) and isinstance(done, int) and sections > 0 and sections == done


def start_edge(command: str, workspace: Path) -> None:
    subprocess.run(
        [
            "powershell",
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            command,
        ],
        cwd=str(workspace),
        check=False,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def main() -> None:
    args, passthrough = parse_args()
    workspace = Path(args.workspace).resolve()
    runner_script = (workspace / args.runner_script).resolve()
    index_path = (workspace / args.index_json).resolve()
    log_path = (workspace / args.log_file).resolve()

    if not runner_script.exists():
        raise FileNotFoundError(f"Runner script not found: {runner_script}")

    run_count = 0
    restart_count = 0
    while True:
        run_count += 1
        entry = (
            f"[{iso_now()}] run={run_count} restart={restart_count} "
            f"starting runner={runner_script}"
        )
        print(entry, flush=True)
        append_log(log_path, entry)

        if args.edge_start_command.strip():
            start_edge(args.edge_start_command.strip(), workspace)
            time.sleep(2.0)

        run_started_at_ts = time.time()
        cmd = [sys.executable, "-u", str(runner_script)] + passthrough
        exit_code = subprocess.run(cmd, cwd=str(workspace), check=False).returncode

        entry = (
            f"[{iso_now()}] run={run_count} restart={restart_count} "
            f"runner_exit_code={exit_code}"
        )
        print(entry, flush=True)
        append_log(log_path, entry)

        if exit_code == 0 and args.stop_when_done and read_done(index_path, run_started_at_ts):
            done_line = f"[{iso_now()}] all sections done by index: {index_path}"
            print(done_line, flush=True)
            append_log(log_path, done_line)
            break

        if args.max_runs > 0 and run_count >= args.max_runs:
            stop_line = f"[{iso_now()}] max_runs reached: {args.max_runs}"
            print(stop_line, flush=True)
            append_log(log_path, stop_line)
            break

        if exit_code == 0:
            # Successful pass but not fully done yet (e.g. partial run options).
            time.sleep(max(1.0, float(args.restart_delay_sec)))
            continue

        restart_count += 1
        if restart_count > args.max_restarts:
            fail_line = f"[{iso_now()}] max_restarts exceeded: {args.max_restarts}"
            print(fail_line, flush=True)
            append_log(log_path, fail_line)
            raise SystemExit(exit_code if exit_code != 0 else 1)

        wait_line = (
            f"[{iso_now()}] restarting after {args.restart_delay_sec:.0f}s "
            f"(restart {restart_count}/{args.max_restarts})"
        )
        print(wait_line, flush=True)
        append_log(log_path, wait_line)
        time.sleep(max(1.0, float(args.restart_delay_sec)))


if __name__ == "__main__":
    main()

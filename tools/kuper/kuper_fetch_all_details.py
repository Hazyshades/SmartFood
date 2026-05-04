import argparse
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run Kuper detailed export for all sections from manifest."
    )
    parser.add_argument(
        "--manifest",
        default="kuper_section_jobs/manifest.json",
        help="Path to generated manifest.",
    )
    parser.add_argument(
        "--cdp-url",
        default="http://127.0.0.1:9222",
        help="Existing Edge/Chrome CDP URL.",
    )
    parser.add_argument(
        "--only-section",
        default=None,
        help="Run only one section slug from manifest.",
    )
    parser.add_argument(
        "--skip-done",
        action="store_true",
        help="Skip sections that already look completed.",
    )
    parser.add_argument(
        "--max-products",
        type=int,
        default=500,
        help="Max products per category.",
    )
    parser.add_argument(
        "--timeout-sec",
        type=int,
        default=180,
        help="Category readiness timeout passed to section script.",
    )
    parser.add_argument(
        "--delay-sec",
        type=float,
        default=3.0,
        help="Delay passed to section script.",
    )
    parser.add_argument(
        "--progress-md",
        default="kuper_all_details_progress.md",
        help="Global progress markdown path.",
    )
    parser.add_argument(
        "--index-json",
        default="kuper_all_details_index.json",
        help="Global index JSON path.",
    )
    parser.add_argument(
        "--category-retries",
        type=int,
        default=6,
        help="Retry attempts per category after anti-bot detection.",
    )
    parser.add_argument(
        "--retry-wait-sec",
        type=float,
        default=45.0,
        help="Base wait before retrying a category after anti-bot detection.",
    )
    parser.add_argument(
        "--antibot-mode",
        choices=["manual", "wait", "exit"],
        default="exit",
        help="Anti-bot handling mode passed to section/category scripts.",
    )
    parser.add_argument(
        "--antibot-wait-sec",
        type=float,
        default=300.0,
        help="Anti-bot wait passed to category script for wait mode.",
    )
    parser.add_argument(
        "--restart-edge-on-antibot",
        action="store_true",
        help="Restart Edge with CDP before retrying category after anti-bot.",
    )
    parser.add_argument(
        "--edge-exe",
        default=r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        help="Path to msedge.exe used for anti-bot recovery restarts.",
    )
    parser.add_argument(
        "--edge-profile-dir",
        default=r"C:\temp\edge-5ka-profile",
        help="Edge user data dir used for anti-bot recovery restarts.",
    )
    parser.add_argument(
        "--edge-debug-port",
        type=int,
        default=9222,
        help="Edge remote debugging port used for anti-bot recovery restarts.",
    )
    parser.add_argument(
        "--edge-start-url",
        default="https://kuper.ru/",
        help="URL to open when Edge restarts for anti-bot recovery.",
    )
    parser.add_argument(
        "--edge-restart-wait-sec",
        type=float,
        default=8.0,
        help="Wait after Edge restart before category retry.",
    )
    return parser.parse_args()


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def load_manifest(path: Path) -> dict[str, Any]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    jobs = payload.get("jobs")
    if not isinstance(jobs, list):
        raise ValueError("Manifest has no jobs list.")
    return payload


def read_json(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def section_done(output_dir: Path, expected_categories: int) -> tuple[bool, int, int]:
    index = read_json(output_dir / "index.json")
    if not index:
        return False, 0, 0
    categories = index.get("categories") or []
    if not isinstance(categories, list):
        return False, 0, 0

    done_count = 0
    for row in categories:
        if isinstance(row, dict) and row.get("done"):
            done_count += 1

    unique_urls = (
        (index.get("summary") or {}).get("unique_product_urls")
        if isinstance(index.get("summary"), dict)
        else 0
    )
    unique_urls = int(unique_urls) if isinstance(unique_urls, int) else 0
    return done_count >= expected_categories, done_count, unique_urls


def resolve_existing_paths(job: dict[str, Any], workspace: Path) -> tuple[Path, Path]:
    output = workspace / str(job["output_dir"])
    progress = workspace / str(job["progress_md"])
    aliases = job.get("aliases") if isinstance(job.get("aliases"), dict) else {}
    output_aliases = aliases.get("output_dir") if isinstance(aliases.get("output_dir"), list) else []
    progress_aliases = aliases.get("progress_md") if isinstance(aliases.get("progress_md"), list) else []

    for alias in output_aliases:
        candidate = workspace / str(alias)
        if (candidate / "index.json").exists():
            output = candidate
            break

    for alias in progress_aliases:
        candidate = workspace / str(alias)
        if candidate.exists():
            progress = candidate
            break

    return output, progress


def write_global_progress(path: Path, rows: list[dict[str, Any]]) -> None:
    lines = [
        "# Kuper: общий прогресс detailed выгрузки",
        "",
        f"Последнее обновление: `{iso_now()}`.",
        "",
        "## Разделы",
        "",
    ]
    for row in rows:
        checked = "x" if row["done"] else " "
        lines.append(
            f"- [{checked}] {row['section_name']} (`{row['section_slug']}`) "
            f"— {row['done_categories']}/{row['categories_count']} категорий, "
            f"unique urls: {row['unique_product_urls']}"
        )
    lines.extend(["", "## Файлы", ""])
    lines.append(f"- `{path.as_posix()}`")
    for row in rows:
        lines.append(f"- `{row['output_dir']}/index.json`")
        lines.append(f"- `{row['progress_md']}`")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def write_global_index(path: Path, rows: list[dict[str, Any]], manifest_path: Path) -> None:
    payload = {
        "source": {
            "retailer": "kuper",
            "manifest": manifest_path.as_posix(),
            "fetched_at": iso_now(),
        },
        "summary": {
            "sections": len(rows),
            "done_sections": sum(1 for r in rows if r["done"]),
            "categories_total": sum(r["categories_count"] for r in rows),
            "done_categories": sum(r["done_categories"] for r in rows),
            "unique_product_urls_sum": sum(r["unique_product_urls"] for r in rows),
        },
        "sections": rows,
    }
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def run_section(
    workspace: Path,
    job: dict[str, Any],
    output_dir: Path,
    progress_md: Path,
    args: argparse.Namespace,
) -> None:
    cmd = [
        sys.executable,
        "-u",
        "kuper_fetch_section.py",
        "--section-name",
        str(job["section_name"]),
        "--categories-file",
        str((workspace / str(job["categories_file"])).resolve()),
        "--output-dir",
        str(output_dir.resolve()),
        "--progress-md",
        str(progress_md.resolve()),
        "--cdp-url",
        args.cdp_url,
        "--max-products",
        str(args.max_products),
        "--timeout-sec",
        str(args.timeout_sec),
        "--delay-sec",
        str(args.delay_sec),
        "--fetch-details",
        "--category-retries",
        str(args.category_retries),
        "--retry-wait-sec",
        str(args.retry_wait_sec),
        "--antibot-mode",
        args.antibot_mode,
        "--antibot-wait-sec",
        str(args.antibot_wait_sec),
    ]
    if args.restart_edge_on_antibot:
        cmd.append("--restart-edge-on-antibot")
    cmd.extend(
        [
            "--edge-exe",
            args.edge_exe,
            "--edge-profile-dir",
            args.edge_profile_dir,
            "--edge-debug-port",
            str(args.edge_debug_port),
            "--edge-start-url",
            args.edge_start_url,
            "--edge-restart-wait-sec",
            str(args.edge_restart_wait_sec),
        ]
    )
    print("\n=== section run ===", flush=True)
    print(" ".join(f'"{x}"' if " " in x else x for x in cmd), flush=True)
    subprocess.run(cmd, check=True, cwd=str(workspace))


def main() -> None:
    args = parse_args()
    workspace = Path.cwd().resolve()
    manifest_path = (workspace / args.manifest).resolve()
    manifest = load_manifest(manifest_path)
    jobs = manifest["jobs"]

    if args.only_section:
        jobs = [j for j in jobs if j.get("section_slug") == args.only_section]
        if not jobs:
            raise ValueError(f"Unknown section slug: {args.only_section}")

    global_rows: list[dict[str, Any]] = []
    progress_path = (workspace / args.progress_md).resolve()
    index_path = (workspace / args.index_json).resolve()

    for job in jobs:
        categories_count = int(job.get("categories_count", 0))
        output_dir, progress_md = resolve_existing_paths(job, workspace)
        output_dir.mkdir(parents=True, exist_ok=True)

        done, done_categories, unique_urls = section_done(output_dir, categories_count)
        if args.skip_done and done:
            print(f"Skip done section: {job['section_name']} ({job['section_slug']})")
        else:
            run_section(
                workspace=workspace,
                job=job,
                output_dir=output_dir,
                progress_md=progress_md,
                args=args,
            )
            done, done_categories, unique_urls = section_done(output_dir, categories_count)

        global_rows.append(
            {
                "section_name": str(job["section_name"]),
                "section_slug": str(job["section_slug"]),
                "categories_count": categories_count,
                "done_categories": done_categories,
                "done": done,
                "output_dir": output_dir.as_posix(),
                "progress_md": progress_md.as_posix(),
                "unique_product_urls": unique_urls,
            }
        )
        write_global_progress(progress_path, global_rows)
        write_global_index(index_path, global_rows, manifest_path)

    print(f"\nDone. Global progress: {progress_path}")
    print(f"Global index: {index_path}")


if __name__ == "__main__":
    main()

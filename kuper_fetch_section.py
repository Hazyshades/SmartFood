import argparse
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


ANTIBOT_EXIT_CODE = 75
DEFAULT_EDGE_EXE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
DEFAULT_EDGE_PROFILE_DIR = r"C:\temp\edge-5ka-profile"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run safe Kuper listing fetch for any section categories."
    )
    parser.add_argument(
        "--section-name",
        required=True,
        help="Section display name for progress markdown.",
    )
    parser.add_argument(
        "--categories-file",
        required=True,
        help="JSON file with categories: [{\"name\": \"...\", \"slug\": \"...\"}].",
    )
    parser.add_argument(
        "--cdp-url",
        default="http://127.0.0.1:9222",
        help="Existing Edge/Chrome CDP URL.",
    )
    parser.add_argument(
        "--output-dir",
        required=True,
        help="Directory for per-category JSON files.",
    )
    parser.add_argument(
        "--progress-md",
        required=True,
        help="Markdown progress checklist path.",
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
        help="Category readiness timeout passed to child script.",
    )
    parser.add_argument(
        "--delay-sec",
        type=float,
        default=3.0,
        help="Delay passed to child script.",
    )
    parser.add_argument(
        "--fetch-details",
        action="store_true",
        help="Fetch product detail pages after listing.",
    )
    parser.add_argument(
        "--only-slug",
        default=None,
        help="Run only one category slug.",
    )
    parser.add_argument(
        "--stop-on-error",
        action="store_true",
        help="Stop whole section run on first category error.",
    )
    parser.add_argument(
        "--category-retries",
        type=int,
        default=6,
        help="Retry attempts for a category when anti-bot is detected.",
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
        help="Anti-bot handling mode passed to category script.",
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
        help="Restart Edge with remote debugging before retry after anti-bot.",
    )
    parser.add_argument(
        "--edge-exe",
        default=DEFAULT_EDGE_EXE,
        help="Path to msedge.exe used for anti-bot recovery restarts.",
    )
    parser.add_argument(
        "--edge-profile-dir",
        default=DEFAULT_EDGE_PROFILE_DIR,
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
        help="URL to open when Edge is restarted for anti-bot recovery.",
    )
    parser.add_argument(
        "--edge-restart-wait-sec",
        type=float,
        default=8.0,
        help="Wait after Edge restart before next retry.",
    )
    return parser.parse_args()


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def category_url(slug: str) -> str:
    return f"https://kuper.ru/categories/{slug}"


def load_categories(path: Path) -> list[dict[str, str]]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, list):
        raise ValueError(f"Categories file must be a list: {path}")

    categories: list[dict[str, str]] = []
    for row in payload:
        if not isinstance(row, dict):
            continue
        name = str(row.get("name", "")).strip()
        slug = str(row.get("slug", "")).strip()
        if not name or not slug:
            continue
        categories.append({"name": name, "slug": slug})

    if not categories:
        raise ValueError(f"No valid categories in file: {path}")
    return categories


def read_count(output_path: Path) -> int:
    if not output_path.exists():
        return 0
    try:
        payload = json.loads(output_path.read_text(encoding="utf-8"))
    except Exception:
        return 0
    items = payload.get("items") or []
    return len(items) if isinstance(items, list) else 0


def write_progress(
    progress_path: Path,
    output_dir: Path,
    section_name: str,
    categories: list[dict[str, str]],
    statuses: dict[str, dict[str, Any]],
    fetch_details: bool,
) -> None:
    mode = "listing+details" if fetch_details else "listing"
    lines = [
        f"# Kuper: {section_name}",
        "",
        f"Последнее обновление: `{iso_now()}`.",
        "",
        f"Формат выгрузки: `{mode}`.",
        f"Папка результатов: `{output_dir.as_posix()}/`.",
        "",
        "## Подкатегории",
        "",
    ]
    for category in categories:
        slug = category["slug"]
        status = statuses.get(slug, {})
        output_path = output_dir / f"{slug}.json"
        count = status.get("count", read_count(output_path))
        checked = "x" if status.get("done") or output_path.exists() else " "
        suffix = f" — {count} товаров" if count else ""
        if status.get("error"):
            suffix = f" — ошибка: {status['error']}"
        lines.append(f"- [{checked}] {category['name']} (`{slug}`){suffix}")

    lines.extend(["", "## Файлы", ""])
    for category in categories:
        output_path = output_dir / f"{category['slug']}.json"
        if output_path.exists():
            lines.append(f"- `{output_path.as_posix()}`")

    progress_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def run_category(
    args: argparse.Namespace,
    category: dict[str, str],
    output_dir: Path,
) -> int:
    slug = category["slug"]
    output_path = output_dir / f"{slug}.json"
    resume_path = output_dir / f"{slug}.resume.json"
    cmd = [
        sys.executable,
        "-u",
        "kuper_fetch_category.py",
        "--url",
        category_url(slug),
        "--cdp-url",
        args.cdp_url,
        "--output",
        str(output_path),
        "--resume-file",
        str(resume_path),
        "--max-products",
        str(args.max_products),
        "--timeout-sec",
        str(args.timeout_sec),
        "--delay-sec",
        str(args.delay_sec),
        "--antibot-mode",
        args.antibot_mode,
        "--antibot-wait-sec",
        str(args.antibot_wait_sec),
    ]
    if not args.fetch_details:
        cmd.append("--dry-run")
    else:
        cmd.append("--fetch-details")

    print(f"\n=== {category['name']} ({slug}) ===", flush=True)
    print(" ".join(f'"{x}"' if " " in x else x for x in cmd), flush=True)
    subprocess.run(cmd, check=True)
    return read_count(output_path)


def restart_edge_for_retry(args: argparse.Namespace, slug: str) -> None:
    profile_dir = Path(args.edge_profile_dir).resolve()
    profile_dir.mkdir(parents=True, exist_ok=True)
    edge_exe = Path(args.edge_exe)
    if not edge_exe.exists():
        print(
            f"Edge restart skipped for {slug}: executable not found at {edge_exe}",
            flush=True,
        )
        return

    print(
        f"Restarting Edge for anti-bot recovery: {edge_exe} "
        f"(port={args.edge_debug_port}, profile={profile_dir})",
        flush=True,
    )
    subprocess.run(
        ["taskkill", "/F", "/IM", "msedge.exe", "/T"],
        check=False,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(2.0)

    edge_cmd = [
        str(edge_exe),
        f"--remote-debugging-port={args.edge_debug_port}",
        f"--user-data-dir={profile_dir}",
        args.edge_start_url,
    ]
    subprocess.Popen(
        edge_cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(max(1.0, float(args.edge_restart_wait_sec)))


def build_index(
    output_dir: Path,
    section_name: str,
    categories: list[dict[str, str]],
    statuses: dict[str, dict[str, Any]],
) -> None:
    rows = []
    total_items = 0
    seen_urls: set[str] = set()
    for category in categories:
        slug = category["slug"]
        output_path = output_dir / f"{slug}.json"
        count = read_count(output_path)
        total_items += count
        if output_path.exists():
            try:
                payload = json.loads(output_path.read_text(encoding="utf-8"))
                for item in payload.get("items") or []:
                    url = item.get("product_url")
                    if url:
                        seen_urls.add(url)
            except Exception:
                pass
        rows.append(
            {
                "name": category["name"],
                "slug": slug,
                "url": category_url(slug),
                "file": output_path.as_posix(),
                "items": count,
                "done": bool(statuses.get(slug, {}).get("done") or output_path.exists()),
            }
        )

    index = {
        "source": {
            "retailer": "kuper",
            "section": section_name,
            "fetched_at": iso_now(),
        },
        "summary": {
            "categories": len(categories),
            "items_by_category_sum": total_items,
            "unique_product_urls": len(seen_urls),
        },
        "categories": rows,
    }
    (output_dir / "index.json").write_text(
        json.dumps(index, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def main() -> None:
    args = parse_args()
    categories = load_categories(Path(args.categories_file).resolve())
    output_dir = Path(args.output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    progress_path = Path(args.progress_md).resolve()
    statuses: dict[str, dict[str, Any]] = {}

    selected = categories
    if args.only_slug:
        selected = [c for c in categories if c["slug"] == args.only_slug]
        if not selected:
            raise ValueError(f"Unknown category slug: {args.only_slug}")

    write_progress(
        progress_path=progress_path,
        output_dir=output_dir,
        section_name=args.section_name,
        categories=categories,
        statuses=statuses,
        fetch_details=args.fetch_details,
    )
    for category in selected:
        slug = category["slug"]
        try:
            count = 0
            max_attempts = max(1, args.category_retries)
            for attempt in range(1, max_attempts + 1):
                try:
                    count = run_category(args, category, output_dir)
                    break
                except subprocess.CalledProcessError as exc:
                    if exc.returncode != ANTIBOT_EXIT_CODE or attempt >= max_attempts:
                        raise
                    if args.restart_edge_on_antibot:
                        restart_edge_for_retry(args, slug)
                    wait_sec = max(1.0, args.retry_wait_sec)
                    print(
                        f"Anti-bot detected for {slug}. "
                        f"Retry {attempt + 1}/{max_attempts} after {wait_sec:.0f}s...",
                        flush=True,
                    )
                    time.sleep(wait_sec)
            statuses[slug] = {"done": True, "count": count}
        except subprocess.CalledProcessError as exc:
            statuses[slug] = {"done": False, "error": f"exit code {exc.returncode}"}
            write_progress(
                progress_path=progress_path,
                output_dir=output_dir,
                section_name=args.section_name,
                categories=categories,
                statuses=statuses,
                fetch_details=args.fetch_details,
            )
            build_index(
                output_dir=output_dir,
                section_name=args.section_name,
                categories=categories,
                statuses=statuses,
            )
            if args.stop_on_error:
                raise
            print(
                f"Category failed and marked in progress file: {slug}. "
                "Continue with next category...",
                flush=True,
            )
            continue
        write_progress(
            progress_path=progress_path,
            output_dir=output_dir,
            section_name=args.section_name,
            categories=categories,
            statuses=statuses,
            fetch_details=args.fetch_details,
        )
        build_index(
            output_dir=output_dir,
            section_name=args.section_name,
            categories=categories,
            statuses=statuses,
        )

    build_index(
        output_dir=output_dir,
        section_name=args.section_name,
        categories=categories,
        statuses=statuses,
    )
    print(f"\nDone. Progress: {progress_path}")
    print(f"Index: {output_dir / 'index.json'}")


if __name__ == "__main__":
    main()

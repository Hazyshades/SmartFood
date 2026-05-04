import argparse
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


CATEGORIES: list[dict[str, str]] = [
    {"name": "Рыба", "slug": "riiba"},
    {"name": "Морепродукты", "slug": "moreprodukti"},
    {"name": "Соленая, копченая рыба", "slug": "solenaya-kopchenaya-riba"},
    {"name": "Икра", "slug": "ikrra"},
    {"name": "Крабовые палочки, мясо", "slug": "krabovie-palochki-myaso"},
    {"name": "Закуски из рыбы, морепродуктов", "slug": "zakuski-iz-ribi-moreproduktov"},
    {"name": "Консервы из рыбы", "slug": "konservi-iz-ribi"},
    {"name": "Сушеная рыба, кальмары", "slug": "sushenaya-riba-kalmari"},
]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run safe Kuper listing fetch for fish parent section categories."
    )
    parser.add_argument(
        "--cdp-url",
        default="http://127.0.0.1:9222",
        help="Existing Edge/Chrome CDP URL.",
    )
    parser.add_argument(
        "--output-dir",
        default="kuper_fish_section",
        help="Directory for per-category JSON files.",
    )
    parser.add_argument(
        "--progress-md",
        default="kuper_fish_section_progress.md",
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
    return parser.parse_args()


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def category_url(slug: str) -> str:
    return f"https://kuper.ru/categories/{slug}"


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
    statuses: dict[str, dict[str, Any]],
    fetch_details: bool,
) -> None:
    mode = "listing+details" if fetch_details else "listing"
    lines = [
        "# Kuper: Рыба, икра, дары моря",
        "",
        f"Последнее обновление: `{iso_now()}`.",
        "",
        f"Формат выгрузки: `{mode}`.",
        f"Папка результатов: `{output_dir.as_posix()}/`.",
        "",
        "## Подкатегории",
        "",
    ]
    for category in CATEGORIES:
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
    for category in CATEGORIES:
        slug = category["slug"]
        output_path = output_dir / f"{slug}.json"
        if output_path.exists():
            lines.append(f"- `{output_path.as_posix()}`")

    progress_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def run_category(args: argparse.Namespace, category: dict[str, str], output_dir: Path) -> int:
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
    ]
    if not args.fetch_details:
        cmd.append("--dry-run")
    else:
        cmd.append("--fetch-details")

    print(f"\n=== {category['name']} ({slug}) ===", flush=True)
    print(" ".join(f'"{x}"' if " " in x else x for x in cmd), flush=True)
    subprocess.run(cmd, check=True)
    return read_count(output_path)


def build_index(output_dir: Path, statuses: dict[str, dict[str, Any]]) -> None:
    categories = []
    total_items = 0
    seen_urls: set[str] = set()
    for category in CATEGORIES:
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
        categories.append(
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
            "section": "Рыба, икра, дары моря",
            "fetched_at": iso_now(),
        },
        "summary": {
            "categories": len(CATEGORIES),
            "items_by_category_sum": total_items,
            "unique_product_urls": len(seen_urls),
        },
        "categories": categories,
    }
    (output_dir / "index.json").write_text(
        json.dumps(index, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def main() -> None:
    args = parse_args()
    output_dir = Path(args.output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    progress_path = Path(args.progress_md).resolve()
    statuses: dict[str, dict[str, Any]] = {}

    categories = CATEGORIES
    if args.only_slug:
        categories = [c for c in CATEGORIES if c["slug"] == args.only_slug]
        if not categories:
            raise ValueError(f"Unknown category slug: {args.only_slug}")

    write_progress(progress_path, output_dir, statuses, fetch_details=args.fetch_details)
    for category in categories:
        slug = category["slug"]
        try:
            count = run_category(args, category, output_dir)
            statuses[slug] = {"done": True, "count": count}
        except subprocess.CalledProcessError as exc:
            statuses[slug] = {"done": False, "error": f"exit code {exc.returncode}"}
            write_progress(progress_path, output_dir, statuses, fetch_details=args.fetch_details)
            raise
        write_progress(progress_path, output_dir, statuses, fetch_details=args.fetch_details)
        build_index(output_dir, statuses)

    build_index(output_dir, statuses)
    print(f"\nDone. Progress: {progress_path}")
    print(f"Index: {output_dir / 'index.json'}")


if __name__ == "__main__":
    main()

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Build per-section Kuper category jobs from catalog tree."
    )
    parser.add_argument(
        "--catalog",
        default="kuper_catalog_tree.json",
        help="Path to kuper catalog tree JSON.",
    )
    parser.add_argument(
        "--output-dir",
        default="kuper_section_jobs",
        help="Directory for generated jobs and manifest.",
    )
    return parser.parse_args()


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sanitize_filename(value: str) -> str:
    out = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in value.strip())
    out = out.strip("._-")
    return out or "section"


def load_catalog(path: Path) -> dict[str, Any]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    top = payload.get("top_categories")
    if not isinstance(top, list):
        raise ValueError("Catalog JSON has no top_categories list.")
    return payload


def pick_categories(top_row: dict[str, Any]) -> list[dict[str, str]]:
    top_name = str(top_row.get("name", "")).strip()
    top_slug = str(top_row.get("slug", "")).strip()
    subs = top_row.get("subcategories") or []
    categories: list[dict[str, str]] = []

    if isinstance(subs, list):
        for sub in subs:
            if not isinstance(sub, dict):
                continue
            name = str(sub.get("name", "")).strip()
            slug = str(sub.get("slug", "")).strip()
            if name and slug:
                categories.append({"name": name, "slug": slug})

    if categories:
        return categories
    if top_name and top_slug:
        return [{"name": top_name, "slug": top_slug}]
    return []


def main() -> None:
    args = parse_args()
    catalog_path = Path(args.catalog).resolve()
    output_dir = Path(args.output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    payload = load_catalog(catalog_path)
    top_rows = payload["top_categories"]
    jobs: list[dict[str, Any]] = []
    total_categories = 0

    for top in top_rows:
        if not isinstance(top, dict):
            continue
        section_name = str(top.get("name", "")).strip()
        section_slug = str(top.get("slug", "")).strip()
        if not section_name or not section_slug:
            continue

        categories = pick_categories(top)
        if not categories:
            continue

        total_categories += len(categories)
        section_dir = output_dir / sanitize_filename(section_slug)
        section_dir.mkdir(parents=True, exist_ok=True)

        categories_rel = f"{output_dir.name}/{sanitize_filename(section_slug)}/categories.json"
        categories_path = section_dir / "categories.json"
        categories_path.write_text(
            json.dumps(categories, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        job = {
            "section_name": section_name,
            "section_slug": section_slug,
            "categories_count": len(categories),
            "categories_file": categories_rel,
            "output_dir": f"kuper_{sanitize_filename(section_slug)}_section_details",
            "progress_md": f"kuper_{sanitize_filename(section_slug)}_section_details_progress.md",
        }

        if section_slug == "riba-ikra-dari-morya":
            job["aliases"] = {
                "output_dir": ["kuper_fish_section_details"],
                "progress_md": ["kuper_fish_section_details_progress.md"],
            }

        jobs.append(job)

    manifest = {
        "source": {
            "retailer": "kuper",
            "built_at": iso_now(),
            "catalog": catalog_path.as_posix(),
        },
        "summary": {
            "sections": len(jobs),
            "categories_total": total_categories,
        },
        "jobs": jobs,
    }
    manifest_path = output_dir / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    print(f"Jobs directory: {output_dir}")
    print(f"Manifest: {manifest_path}")
    print(f"Sections: {len(jobs)}")
    print(f"Categories total: {total_categories}")


if __name__ == "__main__":
    main()

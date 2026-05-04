"""Собрать Korotko/catalog.json — все категории из manifest + пути к старым выгрузкам."""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def repo_root(arg: str) -> Path:
    if arg.strip():
        return Path(arg).resolve()
    return Path(__file__).resolve().parent.parent


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Построить каталог Korotko по kuper_section_jobs/manifest.json")
    p.add_argument("--workspace", default="", help="Корень репо (по умолчанию родитель папки Korotko).")
    p.add_argument("--manifest", default="kuper_section_jobs/manifest.json")
    p.add_argument("--out-catalog", default="Korotko/catalog.json")
    p.add_argument("--out-dir", default="Korotko/out", help="Куда писать JSON категорий (относительно workspace).")
    return p.parse_args()


def resolve_detail_dirs(job: dict[str, Any], workspace: Path) -> list[Path]:
    out = [workspace / str(job["output_dir"])]
    aliases = job.get("aliases") if isinstance(job.get("aliases"), dict) else {}
    for a in aliases.get("output_dir") or []:
        out.append(workspace / str(a))
    return out


def find_existing_category_json(workspace: Path, job: dict[str, Any], category_slug: str) -> str | None:
    for d in resolve_detail_dirs(job, workspace):
        p = d / f"{category_slug}.json"
        if p.is_file():
            return p.relative_to(workspace).as_posix()
    return None


def main() -> None:
    args = parse_args()
    workspace = repo_root(args.workspace)
    manifest_path = (workspace / args.manifest).resolve()
    catalog_path = (workspace / args.out_catalog).resolve()
    out_root = args.out_dir.strip().strip("/").replace("\\", "/")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    jobs = manifest.get("jobs")
    if not isinstance(jobs, list):
        raise ValueError("manifest jobs missing")

    rows: list[dict[str, Any]] = []
    for job in jobs:
        if not isinstance(job, dict):
            continue
        section_slug = str(job.get("section_slug", "")).strip()
        section_name = str(job.get("section_name", "")).strip()
        cat_file = job.get("categories_file")
        if not section_slug or not cat_file:
            continue
        cpath = (workspace / str(cat_file)).resolve()
        if not cpath.is_file():
            continue
        categories = json.loads(cpath.read_text(encoding="utf-8"))
        if not isinstance(categories, list):
            continue
        for cat in categories:
            if not isinstance(cat, dict):
                continue
            slug = str(cat.get("slug", "")).strip()
            name = str(cat.get("name", "")).strip()
            if not slug:
                continue
            rel_output = f"{out_root}/{section_slug}/{slug}.json"
            existing = find_existing_category_json(workspace, job, slug)
            rows.append(
                {
                    "section_slug": section_slug,
                    "section_name": section_name,
                    "category_slug": slug,
                    "category_name": name,
                    "category_url": f"https://kuper.ru/categories/{slug}",
                    "output_file": rel_output,
                    "existing_items_file": existing,
                    "status": "pending",
                    "error": None,
                    "fetched_at": None,
                    "updated_at": None,
                    "products_count": 0,
                }
            )

    payload: dict[str, Any] = {
        "source": {
            "retailer": "kuper",
            "built_at": iso_now(),
            "manifest": manifest_path.as_posix(),
        },
        "summary": {
            "total": len(rows),
            "done": 0,
            "pending": len(rows),
            "error": 0,
            "updated_at": iso_now(),
        },
        "categories": rows,
    }

    catalog_path.parent.mkdir(parents=True, exist_ok=True)
    if catalog_path.exists():
        try:
            old = json.loads(catalog_path.read_text(encoding="utf-8"))
            old_rows = old.get("categories")
            if isinstance(old_rows, list):
                key_done: dict[tuple[str, str], dict[str, Any]] = {}
                for r in old_rows:
                    if not isinstance(r, dict):
                        continue
                    ss = r.get("section_slug")
                    cs = r.get("category_slug")
                    if ss and cs:
                        key_done[(str(ss), str(cs))] = r
                for r in rows:
                    k = (r["section_slug"], r["category_slug"])
                    prev = key_done.get(k)
                    if prev and prev.get("status") == "done":
                        r["status"] = "done"
                        r["error"] = prev.get("error")
                        r["fetched_at"] = prev.get("fetched_at")
                        r["products_count"] = int(prev.get("products_count") or 0)
                        r["updated_at"] = prev.get("updated_at")
        except Exception:
            pass

    done = sum(1 for r in rows if r.get("status") == "done")
    err = sum(1 for r in rows if r.get("status") == "error")
    pending = len(rows) - done - err
    payload["summary"] = {
        "total": len(rows),
        "done": done,
        "pending": pending,
        "error": err,
        "updated_at": iso_now(),
    }

    catalog_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    progress = workspace / "Korotko" / "progress.md"
    progress.parent.mkdir(parents=True, exist_ok=True)
    if not progress.exists():
        progress.write_text(
            "# Kuper Korotko — прогресс\n\n"
            f"Каталог: `{catalog_path.relative_to(workspace).as_posix()}`\n\n"
            "Ниже по мере выгрузки дописываются завершённые категории.\n\n",
            encoding="utf-8",
        )

    print(f"Categories: {len(rows)}")
    print(f"Catalog: {catalog_path}")
    print(f"Summary: done={done} pending={pending} error={err}")


if __name__ == "__main__":
    main()

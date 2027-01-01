"""Строгая нормализация КБЖУ Kuper.

Значения сохраняются только когда источник явно указывает пищевую ценность на
100 г. Это намеренно жёстче старого парсера: «жирность», сахар, клетчатка,
насыщенные жиры и порции не являются общими БЖУ на 100 г.
"""

from __future__ import annotations

import re
from typing import Any


NUTRITION_FIELDS = ("protein_g", "fat_g", "carb_g", "kcal_per_100g")
_MAXIMUMS = {"protein_g": 100.0, "fat_g": 100.0, "carb_g": 100.0, "kcal_per_100g": 1_200.0}
# Require an explicit per-100g marker. Bare «100 г» is a package weight or a
# sugar claim often enough that it must not open a nutrition window.
_BASIS_RE = re.compile(
    r"(?:(?:на|в)\s*100\s*(?:г|гр\.?|g)|(?:пищевая|питательная)\s+ценность\s+100\s*(?:г|гр\.?|g))\b",
    flags=re.IGNORECASE,
)
_NUMBER_RE = re.compile(r"(?<![\d.,])-?\d+(?:[.,]\d+)?")
_PORTION_RE = re.compile(r"\b(?:на|за)?\s*(?:\d+(?:[.,]\d+)?\s*)?порци\w*", flags=re.IGNORECASE)
_FAT_SUBTYPE_RE = re.compile(
    r"(?:насыщенн\w*|транс(?:ов\w*)?|мононенасыщенн\w*|полиненасыщенн\w*)",
    flags=re.IGNORECASE,
)


def empty_nutrition() -> dict[str, Any]:
    return {
        "basis_g": None,
        "protein_g": None,
        "fat_g": None,
        "carb_g": None,
        "kcal_per_100g": None,
        "fields": {},
        "conflicts": {},
        "confidence": "unknown",
        "warnings": [],
    }


def _normalise_label(value: object) -> str:
    return re.sub(r"\s+", " ", str(value or "").strip().lower().replace("ё", "е"))


def _field_for_label(label: object) -> str | None:
    """Принимает лишь сам макронутриент, а не его подвид/аннотацию."""
    text = _normalise_label(label)
    if not text or any(word in text for word in ("аннотац", "насыщ", "клетчат", "сахар", "аминокислот", "транс")):
        return None
    text = re.sub(r"^(?:содержание|количество)\s+", "", text)
    text = re.sub(r"\s+(?:(?:на|в)\s*)?100\s*(?:г|гр\.?|g)\b.*$", "", text)
    text = re.sub(r"(?:[,;:]?\s*)(?:ккал|kcal|г|гр\.?|g)\b$", "", text, flags=re.IGNORECASE)
    text = text.strip(" :;.-")
    if re.fullmatch(r"бел(?:ок|ки|ка|ков)", text):
        return "protein_g"
    if re.fullmatch(r"жир(?:ы|а|ов)?", text):
        return "fat_g"
    if re.fullmatch(r"углевод(?:ы|ов)?", text):
        return "carb_g"
    if re.fullmatch(r"(?:энергетическ(?:ая|ой)\s+ценность|калорийн?ость|ккал)", text):
        return "kcal_per_100g"
    return None


def _to_value(raw: object, field: str, *, allow_unitless: bool = False) -> float | None:
    """Read one value only when it is directly attached to the expected unit."""
    text = _normalise_label(raw)
    unit = r"(?:ккал|kcal)" if field == "kcal_per_100g" else r"(?:г|гр\.?|g)"
    matches = list(re.finditer(rf"(?<![\d.,])-?\d+(?:[.,]\d+)?\s*{unit}\b", text, flags=re.IGNORECASE))
    if len(matches) > 1:
        return None
    if matches:
        match = matches[0]
    elif allow_unitless:
        numbers = list(_NUMBER_RE.finditer(text))
        if len(numbers) != 1:
            return None
        match = numbers[0]
    else:
        return None
    try:
        number = _NUMBER_RE.search(match.group(0))
        value = float(number.group(0).replace(",", ".")) if number else None
    except ValueError:
        return None
    if value is None:
        return None
    if value < 0 or value > _MAXIMUMS[field]:
        return None
    return value


def _has_required_unit(raw: object, field: str) -> bool:
    text = _normalise_label(raw)
    if field == "kcal_per_100g":
        return bool(re.search(r"\b(?:ккал|kcal)\b", text, flags=re.IGNORECASE))
    return bool(re.search(r"\b(?:г|гр\.?|g)\b", text, flags=re.IGNORECASE))


def _looks_like_portion(label: object, raw: object) -> bool:
    return "порци" in _normalise_label(label) or "порци" in _normalise_label(raw)


def _has_nutrition_context(text: str) -> bool:
    return any(marker in _normalise_label(text) for marker in ("пище", "питатель", "энергет", "калор", "кбжу"))


def _text_nutrition_windows(text: str) -> list[str]:
    """Return only forward per-100g segments, ending before a portion block."""
    windows: list[str] = []
    for basis_match in _BASIS_RE.finditer(text):
        local_context = text[max(0, basis_match.start() - 100) : min(len(text), basis_match.end() + 100)]
        if not _has_nutrition_context(local_context):
            continue
        start = basis_match.end()
        end = min(len(text), start + 900)
        portion_match = _PORTION_RE.search(text, start, end)
        if portion_match:
            end = portion_match.start()
        next_basis = _BASIS_RE.search(text, start, end)
        if next_basis:
            end = next_basis.start()
        if end > start:
            windows.append(text[start:end])
    return windows


def _is_qualified_text_match(field: str, window: str, match: re.Match[str]) -> bool:
    """Reject a subtype such as ``насыщенные жиры`` as a total macro."""
    if field != "fat_g":
        return False
    label_start = match.start("label")
    label_end = match.end("label")
    value_start = match.start("value")
    prefix = window[max(0, label_start - 48) : label_start]
    between = window[label_end:value_start]
    # Only an adjacent prefix is a qualifier: another sentence mentioning
    # saturated fat must not hide a later independent ``Жиры 10 г`` value.
    if re.search(
        r"(?:^|[\s,(;:\-–—])(?:насыщенн\w*|транс(?:ов\w*)?|мононенасыщенн\w*|полиненасыщенн\w*)(?:\s*[-–—]\s*|\s*)$",
        prefix,
        re.IGNORECASE,
    ):
        return True
    return bool(_FAT_SUBTYPE_RE.search(between))


def _is_nutrition_basis_context(label: object, raw: object) -> bool:
    text = f"{_normalise_label(label)} {_normalise_label(raw)}"
    return bool(_BASIS_RE.search(text)) and any(
        marker in text
        for marker in ("пище", "питатель", "энергет", "калор", "кбжу", "бел", "жир", "углев")
    )


def _add_field(
    result: dict[str, Any],
    field: str,
    value: float,
    *,
    source: str,
    raw_label: str,
    raw_text: str,
) -> None:
    result.setdefault("_candidates", {}).setdefault(field, []).append(
        {
            "value": value,
            "source": source,
            "raw_label": raw_label,
            "raw_text": raw_text,
            "confidence": "confirmed",
        }
    )


def _resolve_candidates(result: dict[str, Any]) -> None:
    """Keep a field only when every collected source agrees on its value."""
    candidates = result.pop("_candidates", {})
    for field in NUTRITION_FIELDS:
        rows = candidates.get(field) or []
        if not rows:
            continue
        values = {row["value"] for row in rows}
        if len(values) > 1:
            result[field] = None
            result["fields"].pop(field, None)
            result["conflicts"][field] = [
                {
                    "value": row["value"],
                    "source": row["source"],
                    "raw_label": row["raw_label"],
                    "raw_text": row["raw_text"],
                }
                for row in rows
            ]
            continue
        chosen = rows[0]
        result[field] = chosen["value"]
        result["fields"][field] = chosen


def _parse_explicit_pairs(result: dict[str, Any], general_info: dict[str, Any]) -> None:
    has_basis = any(_is_nutrition_basis_context(label, raw) for label, raw in general_info.items())
    for label, raw in general_info.items():
        field = _field_for_label(label)
        if not field or _looks_like_portion(label, raw):
            continue
        normalized_label = _normalise_label(label)
        normalized_raw = _normalise_label(raw)
        label_has_basis = bool(_BASIS_RE.search(normalized_label))
        value_has_basis = bool(_BASIS_RE.search(normalized_raw))
        # Pair tables often state «Пищевая ценность на 100 г» once, then rows for all macros.
        if not (has_basis or label_has_basis or value_has_basis):
            continue
        label_has_unit = _has_required_unit(label, field)
        value_has_unit = _has_required_unit(raw, field)
        value = _to_value(raw, field, allow_unitless=label_has_unit)
        if value is None or not (label_has_unit or value_has_unit):
            continue
        _add_field(
            result,
            field,
            value,
            source="general_info",
            raw_label=str(label),
            raw_text=str(raw),
        )


def _parse_text_block(result: dict[str, Any], text: str | None, *, source: str) -> None:
    normalized = _normalise_label(text)
    if not text or not _BASIS_RE.search(text) or not _has_nutrition_context(normalized):
        return
    # Keep the parser within a forward per-100g segment. This prevents a later
    # per-serving table from inheriting the preceding per-100g heading.
    for window in _text_nutrition_windows(text):
        for field, labels, unit in (
            ("protein_g", (r"белки", r"белка", r"белков", r"protein"), r"(?:г|гр\.?|g)"),
            ("fat_g", (r"жиры", r"жиров", r"fat"), r"(?:г|гр\.?|g)"),
            ("carb_g", (r"углеводы", r"углеводов", r"carbs?", r"carbohydrates?"), r"(?:г|гр\.?|g)"),
            ("kcal_per_100g", (r"энергетическ(?:ая|ой)\s+ценность", r"калорийность", r"ккал", r"kcal"), r"(?:ккал|kcal)"),
        ):
            label_pattern = "|".join(labels)
            match = re.search(
                rf"(?P<label>(?:{label_pattern}))[^\d]{{0,32}}(?P<value>\d+(?:[.,]\d+)?)\s*{unit}\b",
                window,
                flags=re.IGNORECASE,
            )
            if not match or _is_qualified_text_match(field, window, match):
                continue
            raw_text = match.group(0)
            if _BASIS_RE.search(raw_text):
                continue
            value = _to_value(raw_text, field)
            if value is not None:
                _add_field(result, field, value, source=source, raw_label="nutrition_text", raw_text=raw_text)


def _known_macro_sum(result: dict[str, Any]) -> float:
    return sum(value for value in (result["protein_g"], result["fat_g"], result["carb_g"]) if value is not None)


def _hard_implausible(result: dict[str, Any]) -> bool:
    protein, fat, _carb, kcal = (result[key] for key in NUTRITION_FIELDS)
    if _known_macro_sum(result) > 101:
        result["warnings"].append("macro_sum_exceeds_100g")
        return True
    if kcal is not None and kcal > 910:
        result["warnings"].append("kcal_exceeds_plausible")
        return True
    if kcal is not None and protein is not None and fat is not None:
        floor = 4 * protein + 9 * fat
        if floor > kcal + max(25, kcal * 0.15):
            result["warnings"].append("energy_below_macro_floor")
            return True
    return False


def _add_plausibility_warnings(result: dict[str, Any]) -> None:
    protein, fat, carb, kcal = (result[key] for key in NUTRITION_FIELDS)
    if all(value is not None for value in (protein, fat, carb, kcal)):
        calculated = 4 * protein + 9 * fat + 4 * carb
        if abs(kcal - calculated) > max(80, calculated * 0.28):
            result["warnings"].append("kcal_macro_mismatch")


def extract_nutrition(
    general_info: dict[str, Any] | None,
    description: str | None = None,
    nutrition_text: str | None = None,
) -> dict[str, Any]:
    """Возвращает только доказанные КБЖУ на 100 г с происхождением полей."""
    result = empty_nutrition()
    info = general_info if isinstance(general_info, dict) else {}
    _parse_explicit_pairs(result, info)
    _parse_text_block(result, nutrition_text, source="nutrition_text")
    # Description is deliberately a fallback: it must itself include a nearby «100 г» marker.
    _parse_text_block(result, description, source="description")
    _resolve_candidates(result)
    if any(result[field] is not None for field in NUTRITION_FIELDS) or result["conflicts"]:
        result["basis_g"] = 100
    hard_conflict = _hard_implausible(result)
    _add_plausibility_warnings(result)
    present = [field for field in NUTRITION_FIELDS if result[field] is not None]
    if result["conflicts"] or hard_conflict:
        result["confidence"] = "conflict"
    elif len(present) == len(NUTRITION_FIELDS) and not result["warnings"]:
        result["confidence"] = "confirmed"
    elif present:
        result["confidence"] = "likely"
    return result

# OpenSpec workflow for SmartFood

Краткий baseline: крупные изменения в SmartFood ведутся через локальный
`openspec/` root, а продуктовый план остаётся в [roadmap.md](./roadmap.md).

## Context

- Product baseline: [roadmap.md](./roadmap.md), [architecture.md](./architecture.md)
- OpenSpec root: `openspec/`
- Schema: `spec-driven` (`proposal` → `design` → `specs` → `tasks`)
- First archived change: `openspec/changes/archive/2026-07-21-stabilize-ingestion-foundation/`
- Tracking issue for this baseline: [#9](https://github.com/Hazyshades/SmartFood/issues/9)

## When to open a change

Создавайте отдельный OpenSpec change, если работа:

- меняет поведение ingestion, API, data contract или client UX;
- затрагивает несколько пакетов/приложений;
- требует проверяемых acceptance criteria до merge.

Не смешивайте в одном change инфраструктурную уборку Git history и
продуктовые фичи. Один change — один outcome.

## Artifacts

| Artifact | Purpose |
| --- | --- |
| `proposal.md` | Why / What / Non-goals / Impact. Связь с GitHub Issue. |
| `design.md` | Технические решения, tradeoffs, риски, rollout/rollback. |
| `specs/**/spec.md` | Проверяемые requirements и scenarios. |
| `tasks.md` | Упорядоченный checklist реализации и verification. |

Правило разбиения: сначала proposal и specs, затем tasks; implementation
идёт только после согласованных criteria.

## Linkage with GitHub Issues

1. В `proposal.md` укажите Issue (`Refs #N` или `Part of #N`).
2. В Issue добавьте путь к change: `openspec/changes/<name>/`.
3. PR в `main` закрывает Issue через `Closes #N`, когда acceptance выполнены.
4. После archive change остаётся в `openspec/changes/archive/YYYY-MM-DD-<name>/`,
   а принятые requirements переносятся в `openspec/specs/`.

## Local commands

```powershell
openspec list --json
openspec status --change "<name>" --json
openspec validate "<name>" --strict
```

Активных changes не должно быть, пока следующий scoped change не создан
осознанно. Текущий product baseline после R0 foundation:

- `openspec/specs/portable-scraper-runtime/`
- `openspec/specs/ingestion-fixture-contract/`
- `openspec/specs/scraper-foundation-validation/`

## Done Criteria for this baseline

- `openspec list --json` резолвит локальный root репозитория.
- Roadmap и этот guide доступны из `docs/`.
- Первый scoped change `stabilize-ingestion-foundation` заархивирован отдельно.
- Issue #9 и archived change ссылаются друг на друга.

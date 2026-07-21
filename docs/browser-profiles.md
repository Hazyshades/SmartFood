# Browser profiles и локальный runtime state

Refs: [#7](https://github.com/Hazyshades/SmartFood/issues/7)

## Решение по Git history

**Нужна была чистка истории — она выполнена.**

В старых коммитах (`Initial commit`, реорганизация `profiles/` и др.) в Git
попадали browser profiles с Cookies, Login Data, History, Cache (~68 MiB,
тысячи файлов), а также локальные `logs/`, `Korotko/resume/` и
`kuper/progress/`.

Сделано через `git filter-repo` (invert-paths) с удалением из всей истории:

- `profiles/`
- `.5ka_browser_profile/`
- `.kuper_browser_profile/`
- `.kuper_browser_profile_edge/`
- `logs/`
- `Korotko/resume/`
- `kuper/progress/`
- `Korotko/export-report.json`
- `Korotko/supervisor.log`

Текущее дерево уже не трекало эти пути (они в `.gitignore`); после rewrite они
отсутствуют и в истории. SHA коммитов изменились — локальные клоны/worktrees
нужно заново `git fetch` + reset/rebase на новый `main` либо сделать fresh
clone.

Ранее закоммиченные Cookies/Login Data считайте потенциально
скомпрометированными: перелогиньтесь в ритейлерах и отзовите сессии при
необходимости.

## Почему профили вне репозитория

Профиль браузера хранит аутентифицированные сессии. Его нельзя коммитить,
даже «временно для удобства». Скрипты по умолчанию пишут профиль в
пользовательский runtime-каталог через `smartfood_paths.default_browser_profile`:

| ОС | Базовый путь |
| --- | --- |
| Windows | `%LOCALAPPDATA%\SmartFood\<component>\browser-profile` |
| Linux/macOS | `$XDG_STATE_HOME/SmartFood/<component>/browser-profile` или `~/.local/state/SmartFood/<component>/browser-profile` |

Примеры `component`: `kuper`, `kuper-edge`, `pyaterochka`.

## Безопасный bootstrap профиля

1. Убедитесь, что в корне репозитория нет tracked profile-путей:
   `git ls-files profiles .5ka_browser_profile .kuper_browser_profile` → пусто.
2. Запустите скрейпер **без** копирования профиля в репозиторий. Путь
   создастся автоматически при первом запуске.
3. Для ручного Edge + CDP (anti-bot) используйте профиль **вне** репо:

```powershell
& "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe" `
  --remote-debugging-port=9222 `
  --user-data-dir="$env:LOCALAPPDATA\SmartFood\kuper-edge\browser-profile" `
  https://kuper.ru/
```

Либо явный override флагами `--profile-dir` / `--edge-user-data-dir`, тоже
указывая каталог вне Git-дерева.

4. Проверка, что новый профиль не появляется в Git:

```powershell
# после запуска скрейпера / браузера
git status --short
# не должно быть untracked profiles/ или *browser_profile*
```

Подробности выгрузки Kuper: [kuper-export-agent-guide.md](./kuper-export-agent-guide.md).

## Правила `.gitignore`

Игнорируются:

- `profiles/`, `.kuper_browser_profile/`, `.kuper_browser_profile_edge/`,
  `.5ka_browser_profile/`
- `logs/`, `Korotko/resume/`, `kuper/progress/`
- `Korotko/export-report.json`, `Korotko/supervisor.log`

Не коммитьте cookies, cache, history или session storage ритейлеров.

## Purpose

Скрипты Пятёрочки и Korotko разрешают data/output/profile paths одинаково на Windows и case-sensitive ОС, независимо от текущей директории.

## Requirements

### Requirement: Deterministic data-root selection
Supported Python scraper and export entrypoints SHALL resolve their logical data root in this precedence order: an explicit root CLI option, a non-empty `SMARTFOOD_DATA_ROOT`, then the repository root derived from the entrypoint file location. Relative data paths SHALL be resolved below the selected root and SHALL NOT depend on the process working directory.

#### Scenario: Explicit root overrides environment and CWD
- **WHEN** an operator supplies a supported explicit root option while `SMARTFOOD_DATA_ROOT` is also set and invokes the script outside the repository
- **THEN** the entrypoint resolves relative catalog, output, and report paths below the explicit root

#### Scenario: Environment root is used without an explicit override
- **WHEN** no explicit root option is supplied and `SMARTFOOD_DATA_ROOT` names a directory
- **THEN** the entrypoint resolves its relative data paths below that directory

#### Scenario: Repository fallback is CWD-independent
- **WHEN** neither an explicit root nor `SMARTFOOD_DATA_ROOT` is supplied and an entrypoint is invoked from another directory
- **THEN** it resolves the same repository-relative data paths as when invoked from the repository root

### Requirement: Portable browser runtime state
Persistent browser profiles SHALL default to a per-user runtime location outside both the repository and the selected data root. An explicit profile-directory option SHALL override the default. The supervisor SHALL NOT use a hard-coded machine-specific executable or profile path as an implicit default.

#### Scenario: Default scraper profile is outside the project
- **WHEN** a scraper is invoked without a profile-directory option
- **THEN** its resolved persistent profile path is outside the repository and data-root directories

#### Scenario: Explicit browser paths remain supported
- **WHEN** an operator supplies an explicit profile directory or Edge executable path
- **THEN** the relevant entrypoint uses that supplied path without replacing it with a generated default

### Requirement: Importable supported entrypoints
Supported Python entrypoints SHALL remain runnable as direct scripts or modules from a directory other than the repository root, without case-sensitive import failures.

#### Scenario: Help smoke from an external working directory
- **WHEN** each supported entrypoint is invoked with its help-only interface from a temporary working directory
- **THEN** it exits successfully without starting a browser or making a retailer request

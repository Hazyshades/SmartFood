## ADDED Requirements

### Requirement: Catalog export writes canonical layout
Пятёрочка catalog producer tooling SHALL write a reproducible export under `<data-root>/pyaterochka/out` including a manifest with `sap_code`, fetch timestamp, and city/source metadata, plus category batch files that contain product detail envelopes compatible with the ingest adapter.

#### Scenario: Explicit SAP export target
- **WHEN** an operator runs the catalog exporter with an explicit data root and `--sap-code`
- **THEN** files are written under `<data-root>/pyaterochka/out` and the manifest records that SAP code

#### Scenario: Batch files are adapter-compatible
- **WHEN** the exporter finishes a category batch
- **THEN** each product entry retains fields required by the catalog adapter (`payload.plu`, name/price/availability evidence, and store/page provenance fields as available)

### Requirement: Checkpoint resume without Git state
Catalog export SHALL support resume via a checkpoint stored in the per-user SmartFood runtime directory for the `pyaterochka` component, not inside the Git working tree.

#### Scenario: Interrupted export can resume
- **WHEN** a previous export run recorded completed category/page progress in the runtime checkpoint
- **THEN** a subsequent run with the same data root and store context skips already completed work and continues remaining categories

#### Scenario: Checkpoint is outside the repository
- **WHEN** the exporter creates or updates a checkpoint
- **THEN** the checkpoint path resolves under the user runtime dir for `pyaterochka` and is not required to be committed

### Requirement: Single-PLU fetch remains a utility
The existing single-product fetch entrypoint MAY continue to write `pyaterochka/product_result.json` for debugging, but catalog export SHALL be the supported way to produce the multi-product ingest input.

#### Scenario: Single-PLU tool does not define default ingest input
- **WHEN** documentation and default path helpers describe the Пятёрочка ingest source
- **THEN** they name `pyaterochka/out` as the canonical consumer input for catalogue ingestion

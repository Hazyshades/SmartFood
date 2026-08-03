# price-per-unit-normalization Specification

## Purpose
TBD - created by archiving change add-catalogue-events-contract. Update Purpose after archive.
## Requirements
### Requirement: Single shared util
The price-per-unit normalization function SHALL be exported from `@smartfood/shared` as a pure function without platform dependencies or I/O, so web and mobile compute identical values from identical inputs.

#### Scenario: Identical result on both platforms
- **WHEN** the util is called with the same `priceValue` and `packageText` on web and on mobile
- **THEN** the result is identical because both consume the single shared implementation covered by shared unit tests

### Requirement: Supported units
The util SHALL parse mass (`г`, `кг`), volume (`мл`, `л`), and piece (`шт`) quantities from `packageText`, including decimal-comma values, and SHALL normalize price to 100 g, 100 ml, or 1 piece respectively, reporting the base (`per100g` | `per100ml` | `perPiece`).

#### Scenario: Mass in grams
- **WHEN** called with `priceValue = 89.99` and `packageText = "180 г"`
- **THEN** the result is ≈ `50.0` with base `per100g`

#### Scenario: Mass in kilograms with decimal comma
- **WHEN** called with `priceValue = 599` and `packageText = "1,5 кг"`
- **THEN** the result is ≈ `39.93` with base `per100g`

#### Scenario: Piece-count package
- **WHEN** called with `priceValue = 120` and `packageText = "10 шт"`
- **THEN** the result is `12` with base `perPiece`

### Requirement: Honest failure instead of false precision
For missing, unparsable, or zero-quantity `packageText` the util SHALL return `null`; it SHALL NOT return 0 or an approximation.

#### Scenario: Missing packageText
- **WHEN** called with `packageText = null`
- **THEN** the result is `null`

#### Scenario: Zero quantity
- **WHEN** called with `packageText = "0 г"`
- **THEN** the result is `null`


## ADDED Requirements

### Requirement: Partial nutrition is not confirmed
Nutrition confidence SHALL be  only when protein, fat, and carbs per 100g are all present from a structured extraction path. Partial macros SHALL be  or , never .

#### Scenario: Single macro from structured source
- **WHEN** only one macro is extracted from a structured nutrient list
- **THEN** nutrition confidence is  (or lower), not 

#### Scenario: Complete macros from structured source
- **WHEN** protein, fat, and carbs are all present from structured extraction
- **THEN** nutrition confidence may be 

### Requirement: Conflicting nutrition values
When merging nutrition observations that disagree on the same macro beyond a small epsilon, confidence SHALL be .

#### Scenario: Disagreement on protein
- **WHEN** primary and fallback nutrition both provide protein values that differ beyond epsilon
- **THEN** merged nutrition confidence is 

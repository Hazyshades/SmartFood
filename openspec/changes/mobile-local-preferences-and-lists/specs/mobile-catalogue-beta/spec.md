## MODIFIED Requirements

### Requirement: Navigation reducer covers three screens

The mobile catalogue navigation reducer SHALL model `catalogue`, `detail`, `compare`, `scan`, `saved`, `list`, and `preferences` screens, with pure functions to enter/leave `scan`, `compare`, `saved`, `list`, `preferences`, and to toggle selected product ids under the shared 3-item ceiling. Switching to any tab SHALL preserve `selectedProductIds` for later comparison.

#### Scenario: Tab switching keeps selection intact
- **WHEN** the user selects two products, opens the saved-tab, then returns to catalogue
- **THEN** the two selected product ids remain in state and the ComparisonBar reappears

#### Scenario: Enter and leave comparison keeps selection intact
- **WHEN** the user selects two products, opens comparison, then closes it
- **THEN** the navigation state returns to `catalogue` with the two selected product ids retained

## MODIFIED Requirements

### Requirement: Navigation reducer covers three screens

The mobile catalogue navigation reducer SHALL model `catalogue`, `detail`, `compare`, and `scan` screens, with pure functions to enter/leave `scan`, `compare`, and to toggle selected product ids under the shared 3-item ceiling. Opening scanner from any screen SHALL preserve `selectedProductIds` and return to `catalogue` on close.

#### Scenario: Scanner opens and closes without dropping selection
- **WHEN** the user selects two products, opens the barcode scanner via the header icon, then closes it
- **THEN** the navigation state returns to `catalogue` with the two selected product ids retained

#### Scenario: Enter and leave comparison keeps selection intact
- **WHEN** the user selects two products, opens comparison, then closes it
- **THEN** the navigation state returns to `catalogue` with the two selected product ids retained

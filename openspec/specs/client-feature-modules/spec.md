# client-feature-modules

## Purpose
Web and mobile catalogue UI organized by feature modules with thin composition shells.

## Requirements

### Requirement: Feature-bounded client modules
Web and mobile SHALL organize the existing catalogue demo into feature modules
for `catalog`, `filters`, `product-detail`, `api`, and `shared-ui`. The public
entry shells MAY remain as thin composition roots, but catalogue behaviour
SHALL NOT remain implemented entirely inside a single monolithic source file.

#### Scenario: Web catalogue modules can change independently
- **WHEN** a developer changes web catalogue list presentation
- **THEN** the change is made in the web `catalog` feature module without
  editing filter, product-detail, or transport modules unless those contracts
  genuinely change

#### Scenario: Mobile catalogue modules can change independently
- **WHEN** a developer changes mobile product-detail presentation
- **THEN** the change is made in the mobile `product-detail` feature module
  without rewriting the entire `App.tsx` shell

### Requirement: UX-preserving enabling refactor
The module split SHALL preserve the existing catalogue, filter, and product
detail user experience. Visual redesign, new screens, scanner flows, and
account flows are out of scope.

#### Scenario: Existing demo path still works after the split
- **WHEN** a user opens the web or mobile catalogue demo after the refactor
- **THEN** they can still browse seeded products, apply existing filters, and
  open product detail with no intentional UX redesign

### Requirement: Deterministic mobile navigation state smoke
Mobile validation SHALL include a deterministic unit smoke for catalogue
navigation state that proves moving between catalogue browsing and product
detail without launching an emulator or device.

#### Scenario: Mobile navigation state can be tested without a device
- **WHEN** mobile unit validation runs in CI
- **THEN** it exercises a pure navigation/state helper covering catalogue view,
  opening product detail, and returning to catalogue, and fails if that state
  transition regresses

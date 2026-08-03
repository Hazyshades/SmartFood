## 1. Test Data And Scenario

- [ ] 1.1 Copy `testdata/3.0_СЗ/02 Возвращение доклада на доработку - для исполнителя 3.0` to `testdata/3.0_digital/return_report_baseline` without modifying the source folder.
- [ ] 1.2 Remove non-testdata junk from the copy if present (`Log_*.txt`, etc.); keep leaf package files (`message.xml`, `envelope.ini`, `document.edc.zip`).
- [ ] 1.3 Add `testdata/scenarios/incoming_3_0_digital_return_report.yaml` with scenario `incoming-3.0-digital-return-report-baseline`, `doc_ref` to `4.1.2_Возвращение_доклада_на_доработку.md`, `html_file_name`, Importance constants, HTML anchors, and `db.need_registration: 0`.
- [ ] 1.4 Add slim REST fixtures under `testdata/fixtures/rest/` for return-report document/allfiles (and HTML snippet) used by unit tests.

## 2. Package Builder

- [ ] 2.1 Add `src/iedms_qa/medo/digital_return_report_packages.py` to copy template to `tmp_path`, generate unique `msgUid`/`docUid`/folder name, and rebuild `document.edc.zip` (mirror `digital_issue_order_packages.py`).
- [ ] 2.2 Parse expectations from passport/digital.xml: text file, data file, passport description, remarks text, remarks deadline, process UID (stored even if links are out of scope).
- [ ] 2.3 Provide default HTML content anchors (title substring, remarks, deadline) with YAML override support.
- [ ] 2.4 Add unit tests for UUID uniqueness and expectation parsing.

## 3. Assertions

- [ ] 3.1 Generalize CardRef ready-gate (property name parameter) and add `assert_inc_digital_return_report_ready` for `IncDigitalReturnReport` (Hidden, ParamType=12, DisplayValue references digital.xml).
- [ ] 3.2 Reuse `assert_allfiles_order`, Importance helpers, `assert_digital_html_content`, `assert_document_content_from_passport`, `assert_xsd_validation_log`, journal/DB asserts.
- [ ] 3.3 Add unit tests against return-report REST fixtures for CardRef + allfiles/HTML assertions.

## 4. Integration Test

- [ ] 4.1 Add `tests/integration/test_incoming_3_0_digital_return_report.py` as a separate module reusing SSH upload, log wait, StageTracker, and artifact save patterns from the issue-order test.
- [ ] 4.2 Implement golden-path flow: prepare package → SSH upload → wait RK + XSD success → poll `IncDigitalReturnReport` → allfiles/HTML/Content → journal REST → DB Version + needRegistration=0.
- [ ] 4.3 Explicitly omit resolutionTree / `incDigitalProcessUid` / links assertions.
- [ ] 4.4 Save run artifacts under `artifacts/incoming_3_0_digital_return_report/`.

## 5. Coverage Docs

- [ ] 5.1 Add `docs/incoming_3_0_digital_return_report_tz_coverage.md` matrix for 4.1.2 (legend ✅/🟡/❌/⚪), scoped to variant A (no links), referencing the new test and YAML.

## 6. Verification

- [ ] 6.1 Run unit tests for package builder and return-report assertions.
- [ ] 6.2 Validate YAML scenario loading and `doc_ref` file existence.
- [ ] 6.3 Run integration test on MEDO stand with REST + PostgreSQL configured; tune HTML anchors / log fragments from the first run if needed.
- [ ] 6.4 Record any Doc01-002 XSD or `needRegistration=0` stand deviations in the coverage matrix / artifact notes (keep asserts strict unless TZ vs stand is formally waived).

```

```


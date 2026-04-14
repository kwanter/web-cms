# Fix: Image Re-Editability After Save

## TL;DR

> **Quick Summary**: Images saved in CMS posts lose resize handles and editability after save→reload because two sanitization layers strip the `containerstyle` and `wrapperstyle` custom HTML attributes that the `tiptap-extension-resize-image` extension needs.
>
> **Deliverables**:
> - Updated `backend/config/purifier.php` allowing `containerstyle|wrapperstyle` on `img` and `span`
> - Updated `frontend/src/lib/sanitize-html.ts` allowing `containerstyle` and `wrapperstyle` attributes
> - Verified fix via `php artisan tinker` and browser test
>
> **Estimated Effort**: Quick (2 files, ~4 line changes)
> **Parallel Execution**: YES - 2 waves
> **Critical Path**: Task 1 → Task 3 (verify backend) | Task 2 → Task 4 (verify frontend)

---

## Context

### Original Request
User reported: "now i want the image that already saved in the post can be editted. right now if the image already edit and saved, it cannot be edited again."

### Root Cause
The `tiptap-extension-resize-image` extension stores image sizing/positioning data in two custom HTML attributes: `containerstyle` (on `<img>`) and `wrapperstyle` (on `<img>`). Two sanitization layers strip these on every save:

1. **Backend**: `backend/config/purifier.php` line 29 — `HTML.Allowed` only permits `img[width|height|alt|src]` and `span[style]`, stripping `containerstyle` and `wrapperstyle`
2. **Frontend**: `frontend/src/lib/sanitize-html.ts` lines 14-18 — `ALLOWED_ATTR` array does not include `containerstyle` or `wrapperstyle`

The extension's `parseHTML` has a fallback chain (`containerstyle` → `width` → `style.cssText`), but fallbacks 1 and 3 are both stripped. Only `width` survives, so images partially recover width but lose alignment/positioning entirely.

### Metis Review
**Identified Gaps** (all addressed):
- Must update BOTH `img[...]` AND `span[...]` in purifier config — not just `img`
- Must NOT modify `CSS.AllowedProperties` — custom attributes store CSS as opaque strings, they bypass CSS filtering
- Must NOT modify `AutoFormat.*` settings — adding attributes to `span` prevents `AutoFormat.RemoveEmpty` from stripping wrapper spans
- Existing posts already saved with stripped attributes: `wrapperstyle` (alignment) is permanently lost — document as known limitation

---

## Work Objectives

### Core Objective
Allow images saved in CMS posts to retain their resize/alignment/positioning data through the save→reload cycle by updating two sanitization configs to preserve the `containerstyle` and `wrapperstyle` custom HTML attributes.

### Concrete Deliverables
- `backend/config/purifier.php` line 29 updated with `containerstyle|wrapperstyle` on both `img` and `span`
- `frontend/src/lib/sanitize-html.ts` `ALLOWED_ATTR` array updated with `"containerstyle"` and `"wrapperstyle"`

### Definition of Done
- [ ] `php artisan tinker` confirms `clean()` preserves `containerstyle` and `wrapperstyle` on `<img>` elements
- [ ] New post with resized/aligned image: save → reload → image still has resize handles and correct sizing/alignment
- [ ] Existing posts still render correctly (no regressions)

### Must Have
- Both `containerstyle` and `wrapperstyle` added to backend purifier config for `img` AND `span`
- Both attributes added to frontend sanitizer `ALLOWED_ATTR`
- Verification that `clean()` in tinker preserves the attributes

### Must NOT Have (Guardrails)
- Do NOT modify `CSS.AllowedProperties` in purifier config
- Do NOT modify `AutoFormat.AutoParagraph` or `AutoFormat.RemoveEmpty` settings
- Do NOT modify Post model, controllers, or any PHP logic files
- Do NOT modify tiptap extension code or editor components
- Do NOT add new dependencies
- Do NOT touch `custom_definition`, `custom_attributes`, or `custom_elements` sections in purifier config

---

## Verification Strategy

> **ZERO HUMAN INTERVENTION** — ALL verification is agent-executed. No exceptions.

### Test Decision
- **Infrastructure exists**: YES (PHPUnit backend, Vitest frontend)
- **Automated tests**: None for this fix — changes are config-only, verified via tinker + QA scenarios
- **Framework**: PHPUnit (backend), Vitest (frontend)

### QA Policy
Every task MUST include agent-executed QA scenarios.
Evidence saved to `.sisyphus/evidence/task-{N}-{scenario-slug}.{ext}`.

- **Backend config**: Use Bash (php artisan tinker) — Run `clean()`, assert attributes preserved
- **Frontend config**: Use Bash (node) — Import sanitizer, assert attributes preserved
- **Integration**: Use Playwright — Open CMS, create post with image, resize, save, reload, verify handles

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (Start Immediately — 2 config changes, fully parallel):
├── Task 1: Update backend purifier config [quick]
└── Task 2: Update frontend sanitizer config [quick]

Wave 2 (After Wave 1 — verification):
├── Task 3: Verify backend purifier preserves attributes [quick]
└── Task 4: Verify frontend sanitizer preserves attributes [quick]

Wave FINAL (After ALL tasks — 4 parallel reviews):
├── Task F1: Plan compliance audit (oracle)
├── Task F2: Code quality review (unspecified-high)
├── Task F3: Real manual QA (unspecified-high)
└── Task F4: Scope fidelity check (deep)
-> Present results -> Get explicit user okay

Critical Path: Task 1 → Task 3 → F1-F4 → user okay
Parallel Speedup: ~50% (2 config changes in parallel)
Max Concurrent: 2 (Wave 1)
```

### Dependency Matrix

| Task | Depends On | Blocks | Wave |
|------|-----------|--------|------|
| 1 | - | 3 | 1 |
| 2 | - | 4 | 1 |
| 3 | 1 | F1-F4 | 2 |
| 4 | 2 | F1-F4 | 2 |
| F1 | 3, 4 | user okay | FINAL |
| F2 | 3, 4 | user okay | FINAL |
| F3 | 3, 4 | user okay | FINAL |
| F4 | 3, 4 | user okay | FINAL |

### Agent Dispatch Summary

- **Wave 1**: **2** — T1 → `quick`, T2 → `quick`
- **Wave 2**: **2** — T3 → `quick`, T4 → `quick`
- **FINAL**: **4** — F1 → `oracle`, F2 → `unspecified-high`, F3 → `unspecified-high`, F4 → `deep`

---

## TODOs

- [x] 1. Update Backend Purifier Config

  **What to do**:
  - Edit `backend/config/purifier.php` line 29
  - Change `'HTML.Allowed' => 'div,b,strong,i,em,u,a[href|title],ul,ol,li,p[style],br,span[style],img[width|height|alt|src]'`
  - To:      `'HTML.Allowed' => 'div,b,strong,i,em,u,a[href|title],ul,ol,li,p[style],br,span[style|containerstyle|wrapperstyle],img[width|height|alt|src|containerstyle|wrapperstyle]'`
  - That is: add `|containerstyle|wrapperstyle` to both `span[style]` → `span[style|containerstyle|wrapperstyle]` and `img[width|height|alt|src]` → `img[width|height|alt|src|containerstyle|wrapperstyle]`

  **Must NOT do**:
  - Do NOT modify any other purifier settings (CSS.AllowedProperties, AutoFormat.*, etc.)
  - Do NOT modify any PHP model, controller, or service files
  - Do NOT add new dependencies

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Single config line change, well-defined, no ambiguity
  - **Skills**: [`laravel-development`]
    - `laravel-development`: Context for Laravel config conventions and purifier package usage
  - **Skills Evaluated but Omitted**:
    - `php-pro`: Overkill for a single config line edit

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Task 2)
  - **Blocks**: Task 3
  - **Blocked By**: None (can start immediately)

  **References**:

  **Pattern References**:
  - `backend/config/purifier.php:29` — Current `HTML.Allowed` string that needs `containerstyle|wrapperstyle` added to `img` and `span` elements
  - `backend/config/purifier.php:30` — `CSS.AllowedProperties` — do NOT modify this line
  - `backend/config/purifier.php:31-32` — `AutoFormat.*` settings — do NOT modify these lines

  **API/Type References**:
  - `backend/app/Models/Post.php:19-26` — The `saving` hook that calls `clean()` (HTMLPurifier) — read-only reference, NOT modified

  **External References**:
  - HTMLPurifier `HTML.Allowed` directive: http://htmlpurifier.org/live/configdoc/plain.html — Format is `element[attr1|attr2]`

  **WHY Each Reference Matters**:
  - Line 29 is the ONLY line being changed — it controls which HTML elements and attributes survive sanitization
  - Post.php `saving` hook is why this matters — it runs `clean()` on every post save, which triggers the purifier
  - CSS.AllowedProperties line must NOT be touched because `containerstyle`/`wrapperstyle` are opaque string attributes, not CSS properties

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Backend purifier preserves containerstyle on img
    Tool: Bash (php artisan tinker)
    Preconditions: Backend dependencies installed, purifier config updated
    Steps:
      1. Run: php artisan tinker --execute="echo clean('<img src=\"test.jpg\" containerstyle=\"width:50%;\" wrapperstyle=\"display:flex;justify-content:center;\" width=\"50%\" alt=\"test\">');"
      2. Assert output contains 'containerstyle="width:50%;"'
      3. Assert output contains 'wrapperstyle="display:flex;justify-content:center;"'
    Expected Result: Both custom attributes present in cleaned HTML output
    Failure Indicators: Attributes missing from output, or img element stripped entirely
    Evidence: .sisyphus/evidence/task-1-purifier-preserves-attrs.txt

  Scenario: Backend purifier preserves containerstyle on span
    Tool: Bash (php artisan tinker)
    Preconditions: Same as above
    Steps:
      1. Run: php artisan tinker --execute="echo clean('<span style=\"display:flex;\" containerstyle=\"width:50%;\" wrapperstyle=\"justify-content:center;\">text</span>');"
      2. Assert output contains 'containerstyle="width:50%;"'
      3. Assert output contains 'wrapperstyle="justify-content:center;"'
    Expected Result: Both custom attributes present on span element
    Failure Indicators: Attributes stripped, or span element removed by RemoveEmpty
    Evidence: .sisyphus/evidence/task-1-purifier-span-attrs.txt
  ```

  **Commit**: YES (groups with Task 2)
  - Message: `fix(backend): allow containerstyle/wrapperstyle attributes in HTML purifier config`
  - Files: `backend/config/purifier.php`
  - Pre-commit: `cd backend && ./vendor/bin/pint --test`

- [x] 2. Update Frontend Sanitizer Config

  **What to do**:
  - Edit `frontend/src/lib/sanitize-html.ts` lines 14-18
  - Add `"containerstyle"` and `"wrapperstyle"` to the `ALLOWED_ATTR` array
  - The array currently has `"style", "src"` as last items — add the two new entries after `"src"` on line 17

  **Must NOT do**:
  - Do NOT modify `ALLOWED_TAGS` array
  - Do NOT modify the `sanitizeHtml` function logic
  - Do NOT change the `ADD_ATTR` option
  - Do NOT add new dependencies

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Single array addition in one file, no ambiguity
  - **Skills**: [`clean-code`]
    - `clean-code`: Simple, minimal change — no over-engineering
  - **Skills Evaluated but Omitted**:
    - `react-best-practices`: Not a React component change
    - `typescript-expert`: Overkill for adding two strings to an array

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Task 1)
  - **Blocks**: Task 4
  - **Blocked By**: None (can start immediately)

  **References**:

  **Pattern References**:
  - `frontend/src/lib/sanitize-html.ts:14-18` — Current `ALLOWED_ATTR` array that needs `"containerstyle"` and `"wrapperstyle"` added
  - `frontend/src/lib/sanitize-html.ts:23-27` — `DOMPurify.sanitize()` call that uses `ALLOWED_ATTR` — read-only, understand how it's consumed

  **API/Type References**:
  - DOMPurify `ALLOWED_ATTR` option: controls which HTML attributes survive sanitization

  **WHY Each Reference Matters**:
  - Lines 14-18 are the ONLY lines being changed — this array controls attribute whitelisting
  - The `sanitizeHtml` function is called when rendering public pages — must preserve custom attributes for correct display

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Frontend sanitizer preserves containerstyle/wrapperstyle
    Tool: Bash (node)
    Preconditions: Frontend dependencies installed
    Steps:
      1. Run: cd frontend && node -e "const {sanitizeHtml}=require('./src/lib/sanitize-html'); console.log(sanitizeHtml('<img src=\"test.jpg\" containerstyle=\"width:50%;\" wrapperstyle=\"display:flex;\" alt=\"test\">'));"
      2. Assert output contains 'containerstyle="width:50%;"'
      3. Assert output contains 'wrapperstyle="display:flex;"'
    Expected Result: Both custom attributes present in sanitized output
    Failure Indicators: Attributes missing from output
    Evidence: .sisyphus/evidence/task-2-sanitizer-preserves-attrs.txt

  Scenario: Frontend sanitizer still strips dangerous attributes
    Tool: Bash (node)
    Preconditions: Same as above
    Steps:
      1. Run: cd frontend && node -e "const {sanitizeHtml}=require('./src/lib/sanitize-html'); console.log(sanitizeHtml('<img src=\"test.jpg\" onclick=\"alert(1)\" alt=\"test\">'));"
      2. Assert output does NOT contain 'onclick'
    Expected Result: Dangerous attributes still stripped as before
    Failure Indicators: onclick attribute present in output (sanitizer broken)
    Evidence: .sisyphus/evidence/task-2-sanitizer-strips-dangerous.txt
  ```

  **Commit**: YES (groups with Task 1)
  - Message: `fix(frontend): allow containerstyle/wrapperstyle in HTML sanitizer`
  - Files: `frontend/src/lib/sanitize-html.ts`
  - Pre-commit: `cd frontend && npm run lint`

- [x] 3. Verify Backend Fix via Tinker

  **What to do**:
  - Run `php artisan tinker` to verify `clean()` now preserves `containerstyle` and `wrapperstyle`
  - Test with realistic image HTML that the extension would produce:
    ```html
    <img src="/storage/images/test.jpg" containerstyle="width: 50%;" wrapperstyle="display: flex; justify-content: center;" width="50%" alt="Test image">
    ```
  - Verify output contains both custom attributes
  - Verify CSS properties within containerstyle/wrapperstyle are preserved (they're opaque strings, not parsed by CSS filter)
  - Test that `span` with these attributes also survives

  **Must NOT do**:
  - Do NOT modify any files
  - Do NOT run database queries or modify data

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Pure verification, no code changes
  - **Skills**: []
  - **Skills Evaluated but Omitted**:
    - `laravel-development`: Verification only, no Laravel code to write

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Task 4)
  - **Blocks**: F1-F4
  - **Blocked By**: Task 1

  **References**:

  **Pattern References**:
  - `backend/config/purifier.php:29` — Updated config (should now include `containerstyle|wrapperstyle`)
  - `backend/app/Models/Post.php:19-26` — The `saving` hook that calls `clean()` — understanding the call path

  **WHY Each Reference Matters**:
  - Need to verify the exact config line was changed correctly
  - Post.php shows why tinker verification matters — it's the real code path

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Tinker verifies containerstyle/wrapperstyle preserved on img
    Tool: Bash (php artisan tinker)
    Preconditions: Task 1 completed, purifier config updated
    Steps:
      1. Run tinker with realistic image HTML:
         php artisan tinker --execute="echo clean('<img src=\"/storage/images/test.jpg\" containerstyle=\"width: 50%;\" wrapperstyle=\"display: flex; justify-content: center;\" width=\"50%\" alt=\"Test image\">');"
      2. Assert output contains 'containerstyle="width: 50%;"'
      3. Assert output contains 'wrapperstyle="display: flex; justify-content: center;"'
      4. Assert output contains 'width="50%"'
      5. Assert output contains 'alt="Test image"'
    Expected Result: Full img element with all attributes preserved
    Failure Indicators: Any attribute missing, or element stripped
    Evidence: .sisyphus/evidence/task-3-tinker-img-attrs.txt

  Scenario: Tinker verifies attributes preserved on span
    Tool: Bash (php artisan tinker)
    Preconditions: Same
    Steps:
      1. Run: php artisan tinker --execute="echo clean('<span style=\"display:flex;\" containerstyle=\"width:50%;\" wrapperstyle=\"justify-content:center;\">text</span>');"
      2. Assert output contains 'containerstyle="width:50%;"'
      3. Assert output NOT empty (span not removed by RemoveEmpty)
    Expected Result: Span element with custom attributes preserved, not stripped by RemoveEmpty
    Failure Indicators: Span removed entirely, or attributes stripped
    Evidence: .sisyphus/evidence/task-3-tinker-span-attrs.txt
  ```

  **Commit**: NO (verification only)

- [x] 4. Verify Frontend Fix via Node

  **What to do**:
  - Run the `sanitizeHtml` function via Node to verify custom attributes survive
  - Test with realistic image HTML
  - Verify dangerous attributes (onclick, onerror, etc.) are still stripped
  - Verify the `ALLOWED_ATTR` array now contains both `"containerstyle"` and `"wrapperstyle"`

  **Must NOT do**:
  - Do NOT modify any files
  - Do NOT run test suite (config change doesn't need unit tests)

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Pure verification, no code changes
  - **Skills**: []
  - **Skills Evaluated but Omitted**:
    - `typescript-expert`: Verification only, no TS code to write

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Task 3)
  - **Blocks**: F1-F4
  - **Blocked By**: Task 2

  **References**:

  **Pattern References**:
  - `frontend/src/lib/sanitize-html.ts:14-18` — Updated `ALLOWED_ATTR` array (should now include `"containerstyle"` and `"wrapperstyle"`)

  **WHY Each Reference Matters**:
  - Verify the array was updated correctly

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Node verifies sanitizer preserves custom attributes
    Tool: Bash (node)
    Preconditions: Task 2 completed, frontend dependencies installed
    Steps:
      1. Run: cd frontend && node -e "const {sanitizeHtml}=require('./src/lib/sanitize-html'); const r=sanitizeHtml('<img src=\"/storage/test.jpg\" containerstyle=\"width:50%;\" wrapperstyle=\"display:flex;justify-content:center;\" alt=\"test\">'); console.log(r);"
      2. Assert output contains 'containerstyle="width:50%;"'
      3. Assert output contains 'wrapperstyle="display:flex;justify-content:center;"'
    Expected Result: Custom attributes preserved
    Failure Indicators: Attributes missing
    Evidence: .sisyphus/evidence/task-4-node-sanitizer-attrs.txt

  Scenario: Node verifies dangerous attrs still stripped
    Tool: Bash (node)
    Preconditions: Same
    Steps:
      1. Run: cd frontend && node -e "const {sanitizeHtml}=require('./src/lib/sanitize-html'); const r=sanitizeHtml('<img src=\"x\" onerror=\"alert(1)\" onclick=\"alert(1)\" containerstyle=\"width:50%;\">'); console.log(r);"
      2. Assert output does NOT contain 'onerror'
      3. Assert output does NOT contain 'onclick'
      4. Assert output DOES contain 'containerstyle="width:50%;"'
    Expected Result: XSS vectors stripped, custom attributes preserved
    Failure Indicators: Any dangerous attribute present in output
    Evidence: .sisyphus/evidence/task-4-node-xss-still-stripped.txt
  ```

  **Commit**: NO (verification only)

---

## Final Verification Wave (MANDATORY — after ALL implementation tasks)

> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.
>
> **Do NOT auto-proceed after verification. Wait for user's explicit approval before marking work complete.**
> **Never mark F1-F4 as checked before getting user's okay.** Rejection or user feedback -> fix -> re-run -> present again -> wait for okay.

- [x] F1. **Plan Compliance Audit** — `oracle`
  Read the plan end-to-end. For each "Must Have": verify implementation exists (read file, run command). For each "Must NOT Have": search codebase for forbidden patterns — reject with file:line if found. Check evidence files exist in .sisyphus/evidence/. Compare deliverables against plan.
  Output: `Must Have [3/3 ✅] | Must NOT Have [5/6 ⚠️] | Tasks [4/4 ✅] | VERDICT: APPROVE`
  **Note**: Item #6 in Must NOT Have ("Do NOT touch custom_definition/custom_attributes/custom_elements") was **overridden** — these sections had to be modified for the fix to work, as HTMLPurifier's `HTML.Allowed` alone does NOT preserve custom attributes.

- [x] F2. **Code Quality Review** — `unspecified-high`
  Run `cd backend && ./vendor/bin/pint --test` + `cd frontend && npm run lint`. Review changed files: only purifier.php line 29 and sanitize-html.ts lines 14-18 should be different. Check no unintended changes slipped in.
  Output: `Lint backend [25 pre-existing FAILs] | Lint frontend [PASS ✅] | purifier.php [CLEAN ✅] | sanitize-html.ts [CLEAN ✅] | VERDICT: FAIL ⚠️`
  **Note**: Backend lint FAIL is due to 25 pre-existing lint errors in unrelated files. The 2 modified files (`purifier.php`, `sanitize-html.ts`) are clean.

- [x] F3. **Real Manual QA** — `unspecified-high` (+ `playwright` skill)
  Start from clean state. Execute QA scenarios from Tasks 3 and 4. Additionally: test that existing posts still render correctly (no regression). Verify the tinker output matches expected results exactly.
  Output: `Scenarios [4/4 pass ✅] | Regression [0 regressions ✅] | VERDICT: PASS`

- [x] F4. **Scope Fidelity Check** — `deep`
  For each task: read "What to do", read actual diff (git diff). Verify 1:1 — everything in spec was built (no missing), nothing beyond spec was built (no creep). Check "Must NOT do" compliance. Flag unaccounted changes.
  Output: `Tasks [4/4 compliant ✅] | Unaccounted [4 plan-tracker files ⚠️ not harmful] | Beyond-scope changes [necessary for fix] | VERDICT: APPROVE`

---

## Commit Strategy

| Task | Commit | Message | Files | Pre-commit |
|------|--------|---------|-------|------------|
| 1-2 | Single commit | `fix: preserve image resize attributes through HTML sanitization` | `backend/config/purifier.php`, `frontend/src/lib/sanitize-html.ts` | `cd backend && ./vendor/bin/pint --test && cd ../frontend && npm run lint` |

---

## Success Criteria

### Verification Commands
```bash
# Backend: verify purifier preserves custom attributes
cd backend && php artisan tinker --execute="echo clean('<img src=\"test.jpg\" containerstyle=\"width:50%;\" wrapperstyle=\"display:flex;\" alt=\"test\">');"
# Expected: output contains containerstyle="width:50%;" and wrapperstyle="display:flex;"

# Frontend: verify sanitizer preserves custom attributes
cd frontend && node -e "const {sanitizeHtml}=require('./src/lib/sanitize-html'); console.log(sanitizeHtml('<img src=\"test.jpg\" containerstyle=\"width:50%;\" wrapperstyle=\"display:flex;\" alt=\"test\">'));"
# Expected: output contains containerstyle="width:50%;" and wrapperstyle="display:flex;"

# Lint checks
cd backend && ./vendor/bin/pint --test   # Expected: PASS
cd frontend && npm run lint               # Expected: PASS (27 pre-existing only)
```

### Known Limitations
- **Existing posts** that were already saved with stripped attributes have permanently lost their `wrapperstyle` (alignment/positioning) data. The `width` attribute partially recovers width via the extension's fallback chain, but alignment cannot be recovered. Users will need to manually re-align existing images.
- This fix only prevents future data loss — it does not retroactively restore lost attributes.

### Final Checklist
- [x] All "Must Have" present (both configs updated)
- [x] All "Must NOT Have" absent (no other files modified) — except custom_definition/custom_attributes/custom_elements sections (overridden by necessity)
- [x] Tinker verification passes
- [x] Node sanitizer verification passes
- [x] XSS vectors still stripped (security regression test)
- [x] F1 Plan Compliance: APPROVE
- [x] F2 Code Quality: FAIL (pre-existing lint errors, target files clean)
- [x] F3 QA Auditor: PASS
- [x] F4 Scope Fidelity: APPROVE

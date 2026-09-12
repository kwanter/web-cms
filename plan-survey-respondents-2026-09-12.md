# Plan — Survey Respondent Data on the Survey Sidebar (2026-09-12)

**Status:** EXECUTED 2026-09-12 — operator confirmed all four open questions
(manual entry; all three survey types; L/P only; education as ONE combined
widget-bottom section — see §8 answers). Implementation pushed with the
migration, validation, wire updates, admin form section, and the combined
education disclosure; live-verified on the docker dev stack.

## 1. Objective

The survey sidebar widget on the homepage currently shows only each survey's
score (SKM / IPK / SPKP). Add respondent data so visitors see participation:
total respondents, the split by gender (L/P), and the split by education level
(11 categories, Tidak Sekolah → S3). Admins enter these numbers once per survey
period from the survey team's report; the sidebar displays them.

## 2. Requirements

### Functional

- FR1 — Admin can enter, per survey entry (type + period), optional respondent
  data: total respondents, male count, female count, and counts per education
  category (fixed set: tidak sekolah, SD, SMP, SMA/SMK, D1, D2, D3, D4, S1,
  S2, S3).
- FR2 — All respondent fields are optional: surveys without respondent data
  (e.g. IPK periods without a published breakdown) render exactly as today.
- FR3 — The public survey sidebar shows, per card, when respondent data
  exists: a respondent count line ("N mengisi"), the gender split
  ("L n · P n"), and an education breakdown behind a collapsed disclosure
  (details/summary) so the widget stays compact.
- FR4 — Editing stays in the existing Survei CRUD (create + edit forms); no
  new admin menu — respondent fields join the existing survey form.
- FR5 — Non-goals: no Google Forms/Drive integration, no per-respondent PII,
  no respondent trend charts, no changes to the public /survei page (follow-up
  candidates, not this plan).

### Data validation

- VR1 — Counts are non-negative integers; empty = "not recorded".
- VR2 — `male + female <= total` (reject when total is set).
- VR3 — `sum(education) <= total` (reject when total is set).
- VR4 — Education keys are the fixed 11; unknown keys rejected server-side.

### Data model

- `surveys` gains nullable columns (migration, no backfill — old periods have
  no respondent data):
  - `respondents_total` INT UNSIGNED NULL
  - `respondents_male` INT UNSIGNED NULL
  - `respondents_female` INT UNSIGNED NULL
  - `education` JSON NULL — fixed-key object, 11 integer counts
- Survey model: casts + property docblocks (phpstan parity with YoutubeItem).

### Wire contract (ADR-002 — hand-maintained, both sides)

- Admin resource + `AdminSurvey` type: respondent fields + education object.
- Public resource + `ApiSurvey` type: same fields (aggregate counts only — no
  PII).
- `ListItem` (homepage payload) gains an optional structured `respondents`
  object replacing today's string-parsing path for counts.
- Contract tests to update in the same commit: PublicWireShapeSnapshotTest,
  SurveyContractTest, AdminListEndpointsContractTest (if surveys listed),
  OpenApiSpecShapeTest (if it enumerates survey keys).

## 3. Affected files

Backend:
- new `database/migrations/xxxx_add_survey_respondents_to_surveys_table.php`
- `app/Models/Survey.php` (casts + docblocks)
- `app/Http/Resources/Api/V1/Admin/SurveyResource.php`
- `app/Http/Resources/Api/V1/Public/PublicSurveyResource.php`
- survey store/update validation (SurveyController / FormRequest)
- `tests/Feature/Api/V1/Admin/SurveyCrudTest.php` (new cases)
- `tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php`,
  `SurveyContractTest.php` (key-list updates)

Frontend:
- `src/lib/cms-types.ts` (ApiSurvey, ListItem.respondents)
- `src/lib/cms-admin-types.ts` (AdminSurvey)
- `src/lib/cms-mappers/home.ts` (surveySlide → structured respondents)
- `src/components/public/home-widgets.tsx` (respondent block + education
  disclosure in SurveySidebarWidget)
- `src/app/cms/dashboard/surveys/new/page.tsx` and `[id]/page.tsx` (form
  fields), or their shared survey form component
- globals.css (education disclosure styling, court tokens)

## 4. UX sketch (public sidebar, per card)

```
[SKM]  Survei Kepuasan Masyarakat      89,50 /100
▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░
2026-Q1 · Ringkasan hasil survei semester berjalan.
👥 123 mengisi · L 54 · P 69
▸ Pendidikan (klik untuk rincian)
    Tidak sekolah 0 · SD 18 · SMP 27 · SMA/SMK 41
    D1 3 · D2 2 · D3 6 · D4 4 · S1 18 · S2 3 · S3 1
```

- Respondent line + disclosure render only when data exists (FR2).
- Education rows use tabular numerals, muted tone (DESIGN.md tokens).

## 5. Verification plan

- Backend: SurveyCrudTest additions (store/update with respondent data,
  validation failures VR1–VR4), PublicWireShapeSnapshotTest + SurveyContract
  Test updated, full `composer test`, pint, phpstan (no new findings).
- Frontend: typecheck, lint, full vitest, `build:validation`.
- Live: docker dev stack — enter respondent data for one survey, verify the
  homepage sidebar renders the respondent line, gender split, and education
  disclosure; verify a survey without data renders unchanged; 390px viewport
  geometry check.

## 6. Risks

- R1: public wire gains keys → any consumer with strict shape checks must be
  updated in the same commit (contract tests exist for this).
- R2: education sums that disagree with the report are an entry-error risk —
  VR3 bounds them, but cannot detect transposed numbers.
- R3: sidebar height grows with disclosures open; default-collapsed keeps the
  homepage compact (homepage-density constraint: no module removal).

## 7. Rollback

Single migration + additive nullable fields/keys; revert commit and
`php artisan migrate:rollback --step=1`. Widget degrades to the current
score-card rendering when respondent fields are absent.

## 8. Open questions (answer before build)

1. **Data source** — respondent numbers are entered manually by the admin
   from the survey team's report (no Google Forms integration). Correct?
2. **Scope** — respondent fields on all three survey types (SKM/IPK/SPKP),
   or SKM only?
3. **Education display** — collapsed disclosure per card (as sketched), or a
   single combined education section at the bottom of the widget?
4. **Gender categories** — L/P only, or should "tidak menyebutkan" (unfilled)
   be a third count?

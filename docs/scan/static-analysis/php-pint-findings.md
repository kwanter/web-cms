# Laravel Pint Code Style Analysis

**Scan Date:** 2026-03-27  
**Command:** `./vendor/bin/pint --test`  
**Files Scanned:** 170

## Summary

| Metric | Value |
|--------|-------|
| Files Scanned | 170 |
| Files Passed | 131 |
| Files with Issues | 39 |
| **Status** | **FAIL** |

## Code Style Violations Found

### Rule Categories

| Rule | Count | Description |
|------|-------|-------------|
| `ordered_imports` | 21 | Import statements not sorted alphabetically |
| `fully_qualified_strict_types` | 10 | Missing fully qualified strict types |
| `self_static_accessor` | 2 | Inconsistent self/static accessor usage |
| `concat_space` | 2 | Concatenation spacing issues |
| `single_quote` | 1 | Should use single quotes instead of double |
| `unary_operator_spaces` | 3 | Unary operator spacing issues |
| `not_operator_with_successor_space` | 2 | `!` operator spacing |
| `new_with_parentheses` | 1 | Missing parentheses after new |
| `no_whitespace_before_comma_in_array` | 1 | Whitespace before comma in array |
| `single_line_after_imports` | 1 | Missing single line after imports |
| `heredoc_to_nowdoc` | 1 | Should use nowdoc instead of heredoc |

### Files with Issues

#### Filament Resources
- `app/Filament/Pages/SiteSettings.php` - `ordered_imports`
- `app/Filament/Resources/Applications/ApplicationResource.php` - `fully_qualified_strict_types`
- `app/Filament/Resources/Applications/Schemas/ApplicationForm.php` - `ordered_imports`
- `app/Filament/Resources/AuditLogs/AuditLogResource.php` - `fully_qualified_strict_types`
- `app/Filament/Resources/AuditLogs/Tables/AuditLogsTable.php` - `no_whitespace_before_comma_in_array`
- `app/Filament/Resources/CaseStatistics/CaseStatisticResource.php` - `fully_qualified_strict_types`
- `app/Filament/Resources/GalleryItems/GalleryItemResource.php` - `fully_qualified_strict_types`
- `app/Filament/Resources/Menus/MenuResource.php` - `fully_qualified_strict_types`
- `app/Filament/Resources/Pages/PageResource.php` - `fully_qualified_strict_types`
- `app/Filament/Resources/Pages/Schemas/PageForm.php` - `ordered_imports`
- `app/Filament/Resources/Posts/PostResource.php` - `fully_qualified_strict_types`
- `app/Filament/Resources/Posts/Schemas/PostForm.php` - `ordered_imports`
- `app/Filament/Resources/Surveys/Schemas/SurveyForm.php` - `ordered_imports`
- `app/Filament/Resources/Surveys/SurveyResource.php` - `fully_qualified_strict_types`
- `app/Filament/Resources/Users/UserResource.php` - `fully_qualified_strict_types`

#### Models
- `app/Models/Application.php` - `ordered_imports`
- `app/Models/AuditLog.php` - `ordered_imports`
- `app/Models/CaseStatistic.php` - `ordered_imports`
- `app/Models/GalleryItem.php` - `ordered_imports`
- `app/Models/Menu.php` - `ordered_imports`
- `app/Models/Post.php` - `ordered_imports`
- `app/Models/PostMedia.php` - `ordered_imports`
- `app/Models/ScanFinding.php` - `concat_space`, `self_static_accessor`
- `app/Models/ScanResult.php` - `self_static_accessor`
- `app/Models/Setting.php` - `ordered_imports`
- `app/Models/Survey.php` - `ordered_imports`
- `app/Models/User.php` - `ordered_imports`
- `app/Models/VisitorEvent.php` - `ordered_imports`
- `app/Models/VisitorStat.php` - `ordered_imports`

#### Services/Observers
- `app/Observers/PostObserver.php` - `unary_operator_spaces`, `not_operator_with_successor_space`
- `app/Services/Scan/ReportGeneratorService.php` - `single_quote`, `unary_operator_spaces`
- `app/Support/HomepagePayload.php` - `concat_space`, `ordered_imports`
- `app/Support/Imports/WordPressImporter.php` - `unary_operator_spaces`, `not_operator_with_successor_space`
- `app/Support/Integrations/SippSyncService.php` - `new_with_parentheses`, `unary_operator_spaces`

#### Bootstrap & Config
- `bootstrap/app.php` - `ordered_imports`
- `bootstrap/providers.php` - `fully_qualified_strict_types`, `single_line_after_imports`
- `database/seeders/DatabaseSeeder.php` - `fully_qualified_strict_types`, `concat_space`

#### Tests
- `tests/Feature/IntegrationSyncTest.php` - `heredoc_to_nowdoc`
- `tests/Feature/PublicApiTest.php` - `fully_qualified_strict_types`, `ordered_imports`

## Recommendations

1. **Run auto-fix:** Execute `./vendor/bin/pint --fix` to automatically fix most issues
2. **Focus on imports:** Most issues (21 files) are related to import ordering - easily fixable
3. **Add to CI:** Consider adding `./vendor/bin/pint --test` to pre-commit hooks

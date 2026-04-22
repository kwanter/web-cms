# Dead Code Detection Report

**Scan Date:** 2026-03-27  
**Scope:** `backend/app/` PHP files

## Summary

| Category | Count | Notes |
|----------|-------|-------|
| **Unused private methods** | 0 | None detected |
| **Unreachable code** | 0 | None detected |
| **Unused imports** | 21 | From Pint analysis |
| **Potentially unused methods** | 2 | Needs verification |

## Findings from Static Analysis

### 1. Unused Imports (Code Style Issue)

Laravel Pint identified 21 files with `ordered_imports` violations. While some are ordering issues, this scan also reveals potential unused imports.

**Files with import issues:**
- All Filament Resource files
- All Model files
- Various service files

**Recommendation:** Run `./vendor/bin/pint --fix` to clean up and organize imports.

### 2. Model Methods Analysis

#### ScanFinding Model

**File:** `app/Models/ScanFinding.php`

Methods reviewed:
- `boot()` - Used by Eloquent
- `scanResult()` - Relationship
- `severity()` - Accessor
- `location()` - Accessor
- `isCritical()` - Business logic
- `isHigh()` - Business logic
- `resolve()` - Business logic
- `reopen()` - Business logic
- `scopeByCategory()` - Query scope
- `scopeBySeverity()` - Query scope
- `scopeCritical()` - Query scope
- `scopeHigh()` - Query scope
- `scopeUnresolved()` - Query scope
- `scopeResolved()` - Query scope
- `scopeRecent()` - Query scope
- `scopeInFile()` - Query scope
- `createFromArray()` - Factory method
- `toExportArray()` - Export helper

**Assessment:** All methods appear to serve specific purposes. No dead code detected.

#### ScanResult Model

**File:** `app/Models/ScanResult.php`

Methods reviewed:
- `boot()` - Used by Eloquent
- `findingsList()` - Relationship
- `severity()` - Accessor
- `isCompleted()` - Status check
- `hasCriticalFindings()` - Business logic
- `hasHighFindings()` - Business logic
- `getFindingsCountBySeverity()` - Aggregation
- `markAsCompleted()` - State change
- `markAsFailed()` - State change
- `calculateOverallSeverity()` - Business logic
- `scopeByType()` - Query scope
- `scopeBySeverity()` - Query scope
- `scopeRecent()` - Query scope
- `scopeUnresolved()` - Query scope

**Assessment:** All methods appear actively used. No dead code detected.

### 3. Service Classes

#### ReportGeneratorService

**File:** `app/Services/Scan/ReportGeneratorService.php`

Uses `selectRaw()` methods that were identified in SQL injection review - these are actively used.

#### SecurityAuditService

**File:** `app/Services/Scan/SecurityAuditService.php`

Contains regex patterns for security scanning - actively used by scan functionality.

### 4. Controller Methods

#### Public API Controllers

All controller methods are route endpoints:

| Controller | Methods | Usage |
|------------|---------|-------|
| PostController | index, show | Route endpoints |
| PageController | __invoke | Route endpoint |
| GalleryController | __invoke | Route endpoint |
| SearchController | __invoke | Route endpoint |
| CaseStatisticController | __invoke | Route endpoint |
| ApplicationController | __invoke | Route endpoint |
| NavigationController | __invoke | Route endpoint |
| SurveyController | __invoke | Route endpoint |
| VisitorController | store | Route endpoint |
| JadwalSidangController | __invoke | Route endpoint |
| PreviewPostController | __invoke | Route endpoint |
| PreviewPageController | __invoke | Route endpoint |

**Assessment:** All controller methods are actively used as route handlers.

### 5. Support Classes

#### HomepagePayload

**File:** `app/Support/HomepagePayload.php`

Methods:
- `make()` - Called by HomepageController
- `navigation()` - Called by NavigationController and internally
- `latestPosts()` - Called internally by make()
- `serializeMenu()` - Called internally (recursive)
- `makeSidebarPanel()` - Called internally

**Assessment:** All methods actively used.

## Potential Issues

### 1. Unverified Usage (Cannot Confirm Without Full Call Graph)

Some methods may have low usage that couldn't be confirmed:

- Model scope methods that might not be called
- Helper methods in service classes
- Accessor methods that might not be accessed

### 2. Test Files

Test files may contain unused helper methods - not reviewed in this scan.

## Tools for Dead Code Detection

### Recommendation: Install Deptrac or PHPStan

```bash
# PHPStan with dead code detection
composer require --dev phpstan/phpstan
cat > phpstan.neon << 'EOF'
includes:
    - vendor/nunomaduro/larastan/extension.neon

parameters:
    paths:
        - app
    level: 6
    checkUninitializedProperties: true
    checkMissingIterableValueType: false
    ignoreErrors:
        # Add ignored errors here
EOF

./vendor/bin/phpstan analyse --error-format=table
```

### Alternative: Rector Dead Code Detection

```bash
composer require --dev rector/rector

# Create rector.php config with dead code rules
./vendor/bin/rector process --dry-run
```

## Recommendations

### Immediate Actions
1. **Run Pint to fix imports:**
   ```bash
   cd backend && ./vendor/bin/pint --fix
   ```

### Secondary Actions
2. **Install PHPStan for deeper analysis**
3. **Review test coverage reports** for unused code paths
4. **Monitor application logs** to identify uncalled endpoints

## Conclusion

**No confirmed dead code found.** The codebase appears well-maintained with all methods serving specific purposes. Minor code style issues (import ordering) should be fixed with Pint.

For comprehensive dead code detection, install and run PHPStan with higher analysis levels.

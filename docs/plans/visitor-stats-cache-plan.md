# Visitor stats cache fix

## Objective
Prevent visitor POST cache churn and repeated aggregate queries while keeping rollups fresh.

## Constraints
Preserve visitor tracking and public payload shape. Add a 300-second `visitor_stats:snapshot` cache; rollup must bypass it and refresh the cache. No frontend, scheduler, or unrelated invalidation changes.

## Affected files
- `backend/app/Support/Visitors/VisitorStatsService.php`
- `backend/app/Http/Controllers/Api/V1/Public/VisitorController.php`
- `backend/tests/Feature/VisitorTrackingTest.php`
- Directly relevant homepage/visitor tests only.

## Risks
Stale snapshot data is intentional for up to five minutes; rollup must always recalculate after new events. Cache key collisions must be avoided by using the dedicated key.

## Verification
Run the targeted visitor and directly relevant homepage tests before and after implementation. Confirm 202 persistence, homepage cache preservation, snapshot cache reuse, and fresh rollup persistence.

## Rollback
Revert the focused service/controller/test changes and remove this plan if needed.

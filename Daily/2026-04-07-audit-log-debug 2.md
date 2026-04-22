# Session Log: Audit Log Debugging (2026-04-07)

## Problem
Audit Log CMS page was showing "0 catatan aktivitas" (0 activity records) even though the backend API returned data.

## Root Cause
**API Response Format Mismatch**

Frontend expected paginated format:
```typescript
{ data: [...], meta: { total: 22 } }
```

Laravel actually returns raw array:
```typescript
[ {...}, {...}, {...} ]  // 22 items
```

## Solution
Fixed `page.tsx` to handle both formats:

```typescript
const data = await response.json();
if (Array.isArray(data)) {
  setLogs(data);
} else {
  setLogs(data.data || []);
}
```

## Related Issues Fixed
1. **Backend**: Post model wasn't registered with `AuditObserver` in `AppServiceProvider.php`
2. **Backend**: AuditLogController lacked generic `search` filter
3. **Backend**: AuditLogResource missing `user_name` flat field
4. **Frontend**: Type mismatch — `AdminAuditLog` type used wrong field names (`action` vs `action_type`, `model_type` vs `record_type`)
5. **Frontend**: API response parsing expected paginated object, got array

## Key Learnings
- Laravel's `JsonResource::collection()` with `paginate()` returns raw array, not `{data, meta}` object
- Always verify actual API response format vs expected format
- Debug: Check network tab AND console logs — both showed 200 success but parsing failed silently
- CMS Observer registration covers Post (which handles both posts AND pages via type_category)

## Files Changed
- `backend/app/Providers/AppServiceProvider.php`
- `backend/app/Http/Controllers/Api/V1/Admin/AuditLogController.php`
- `backend/app/Http/Resources/Api/V1/Admin/AuditLogResource.php`
- `frontend/src/lib/cms-admin-types.ts`
- `frontend/src/app/cms/dashboard/audit-logs/page.tsx`

---
Tags: #debugging #laravel #nextjs #audit-log #cms

# Audit Log CMS - Implementation Notes

## Overview
Audit logging for PN Tanah Grogot CMS tracks all content changes with:
- Timestamp
- User who made the change
- Action type (create/update/delete/login)
- Module affected (posts, pages, menus, auth, etc.)
- Record ID and type
- Changes JSON (detailed diff)
- IP address and user agent

## Architecture

### Backend Observer Pattern
```php
// AppServiceProvider.php
Post::observe(AuditObserver::class);  // Covers posts AND pages
Application::observe(AuditObserver::class);
Menu::observe(AuditObserver::class);
// etc.
```

### AuditObserver
Hooks into Eloquent events (created, updated, deleted) and delegates to `AuditLogger::log()`. Also clears `homepage:payload` cache.

### AuditLogger
Writes to `audit_logs` table with all context.

### Login Events
Logged separately via `Event::listen(Login::class)` in AppServiceProvider.

## API Response Format
**Important:** Laravel's `JsonResource::collection()` with `paginate()` returns **raw array**, not paginated object.

```json
[
  {
    "id": 21,
    "user_id": 1,
    "user_name": "Admin IT",
    "action_type": "create",
    "module": "posts",
    "record_type": "App\\Models\\Post",
    "record_id": 8,
    "changes_json": {"title": "Test"},
    "ip_address": "127.0.0.1",
    "created_at": "2026-04-06T22:52:00.000000Z"
  }
]
```

## Frontend Type
```typescript
type AdminAuditLog = {
  id: number;
  user_id: number | null;
  user_name: string | null;
  action_type: string;
  module: string | null;
  record_type: string | null;
  record_id: number | null;
  ip_address: string | null;
  user_agent: string | null;
  changes_json: Record<string, unknown> | null;
  created_at: string;
};
```

## Common Issues Fixed

### Issue: Empty audit log
**Cause:** API returns raw array, frontend expected `{data, meta}` paginated object.
**Fix:** Check `Array.isArray(data)` before parsing.

### Issue: Post/Page changes not logged
**Cause:** Post model not registered with AuditObserver.
**Fix:** Add `Post::observe(AuditObserver::class)` in AppServiceProvider.

### Issue: Frontend shows undefined fields
**Cause:** Field name mismatch (`action` vs `action_type`, `model_type` vs `record_type`).
**Fix:** Update AdminAuditLog type to match API response.

## Related Files
- `backend/app/Models/AuditLog.php`
- `backend/app/Observers/AuditObserver.php`
- `backend/app/Support/AuditLogger.php`
- `backend/app/Http/Controllers/Api/V1/Admin/AuditLogController.php`
- `backend/app/Http/Resources/Api/V1/Admin/AuditLogResource.php`
- `backend/app/Providers/AppServiceProvider.php`
- `frontend/src/app/cms/dashboard/audit-logs/page.tsx`

---
Tags: #audit-log #cms #implementation #backend #frontend

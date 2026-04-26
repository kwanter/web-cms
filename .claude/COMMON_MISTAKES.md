`★ Insight ─────────────────────────────────────`
Caveman compression: strip articles ("the", "a"), filler ("actually", "simply"), pleasantries. Fragments OK when unambiguous. Code/URLs/commands untouched — they compress themselves.
`─────────────────────────────────────────────────`

# Common Mistakes

**⚠️ CRITICAL — Read at session start (2 min saves 2 hours!)**

---

## Top 5 Critical Mistakes

### 1. Duplicate migration files causing SQLSTATE[42S01] table already exists

**Symptom**: `php artisan migrate` fails with `SQLSTATE[42S01] Table 'scan_results' already exists`
**Check**: `ls database/migrations/ | grep scan_results` — multiple files for same table
**Fix**: Remove duplicate migration files. Keep single migration per table. Run `php artisan migrate:fresh --seed` after cleanup.

**Why it happens**: Copy-paste from existing migrations without renaming table name inside file.

---

### 2. POST without CSRF token → 419 Page Expired

**Symptom**: Laravel returns 419 on POST/PUT/DELETE requests
**Check**: Form missing `@csrf` or API call missing `credentials: 'include'` with CSRF setup
**Fix**: Add `@csrf` in Blade forms. For JS API calls, call `/sanctum/csrf-cookie` first, then send with `credentials: 'include'` and `X-CSRF-TOKEN` header.

**Why it happens**: SPA mode requires explicit CSRF handshake before authenticated requests.

---

### 3. Route model binding broken by wrong parameter name

**Symptom**: 404 on edit pages for Gallery resources
**Check**: Route `->parameter('gallery', 'gallery_item')` mismatch with controller method
**Fix**: Ensure route parameter name matches what controller expects. Use explicit binding: `Route::put('/{gallery}', ...)->parameter('gallery', 'gallery_item')`

**Why it happens**: Default Laravel RMB uses first path param; custom bindings need explicit config.

---

### 4. Import order errors after ESLint --fix

**Symptom**: `import/order` violations after running `eslint --fix`
**Check**: `@/lib/*` imports placed before `@/components/ui/*`
**Fix**: ESLint alphabetical sort puts `"components"` after `"lib"` because `'c'` < `'l'`. Manually reorder or adjust ESLint rule order. Add block disable for test files.

---

### 5. Non-null assertion ignoring type errors in TypeScript

**Symptom**: Runtime errors on data that should never be null
**Check**: Code uses `data!.field` instead of proper null guards
**Fix**: Use optional chaining `data?.field` or explicit guards with fallback. Reserve `!` for truly impossible null states with comment explaining why.

---

**Update this file when:**
- Bug took >1 hour to debug
- Error could cause production issue
- Mistake repeated across sessions
- Pattern violates framework conventions

**Last Updated**: 2026-04-25
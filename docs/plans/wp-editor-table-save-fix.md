# WP Editor Table Save Fix Plan

## Symptom
Table inserted in new WP-like post/page editor appears initially, but after save/reload it becomes plain text/paragraphs instead of table HTML.

## Root-cause evidence
1. Frontend TipTap table extensions are registered in `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`:
   - `Table.configure({ resizable: true })`
   - `TableRow`
   - `TableHeader`
   - `TableCell`
2. Frontend sanitizer already allows table tags in `frontend/src/lib/sanitize-html.ts`:
   - `table`, `tbody`, `thead`, `tfoot`, `tr`, `th`, `td`
3. Backend `Post` model sanitizes every dirty `content` before DB save:
   - `backend/app/Models/Post.php`
   - `clean($post->content, 'post-content')`
4. Backend purifier profile `post-content` currently does NOT allow table tags:
   - `backend/config/purifier.php`
   - `HTML.Allowed` lacks `table`, `tbody`, `thead`, `tfoot`, `tr`, `th`, `td`, `caption`, `colgroup`, `col`
5. Therefore the backend strips table structure on save. Remaining cell text is auto-paragraphed by HTMLPurifier/TipTap, so table looks like text/paragraph after reload.

## Fix plan
1. Update backend purifier `post-content` allowlist to preserve safe table HTML:
   - allow `table[class|style]`
   - allow `tbody`, `thead`, `tfoot`
   - allow `tr[class|style]`
   - allow `th[colspan|rowspan|style]`
   - allow `td[colspan|rowspan|style]`
   - allow `caption`, `colgroup`, `col[span|style]`
2. Allow table-related safe CSS used by TipTap/user formatting:
   - `border`, `border-collapse`, `width`, `height`, `text-align`, `vertical-align`, `background-color`, `padding`
   - keep CSS bounded, no wildcard.
3. Add backend regression test:
   - create post/page with table HTML through model or API path
   - assert saved content still contains `<table>`, `<tr>`, `<th>`, `<td>`
   - assert unsafe tags still removed.
4. Verify locally:
   - targeted PHPUnit test
   - `php artisan test` if feasible
   - `php artisan config:clear` if needed because purifier config may be cached
   - frontend build only if frontend touched (expected no frontend change)
5. Browser QA after code fix:
   - insert table in `/cms/dashboard/posts/new`
   - save draft
   - reload edit page
   - confirm table remains editable table, not paragraphs.

## Expected touched files
- `backend/config/purifier.php`
- likely a new/updated backend test under `backend/tests/Feature` or `backend/tests/Unit`

## Non-goals
- Do not rewrite editor.
- Do not remove classic fallback routes.
- Do not bypass sanitizer entirely.

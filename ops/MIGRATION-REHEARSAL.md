# WordPress Migration Rehearsal

The importer is already available:

```bash
cd /var/www/web-cms/backend/current
php artisan wordpress:import /absolute/path/to/wordpress-export.xml
```

The `source` argument can also be a remote URL if the export is hosted elsewhere.

## Rehearsal Flow

1. Create a fresh database backup.
2. Prepare a staging database with the same schema as production.
3. Run the importer against a real WordPress export.
4. Record imported, skipped, and failed counts from the command output.
5. Re-run the importer against the same export to confirm idempotency.

## Parity Checklist

Verify these items against the WordPress source before approving cutover:

- total published posts per content type
- total pages
- representative slugs for `berita`, `pengumuman`, `prestasi`, `maklumat`, `lelang`, and `relaas`
- featured images and inline media references
- menu hierarchy and external links
- homepage hero/news/application content
- static page rendering for high-traffic informational pages

## Acceptance Criteria

- the first import completes without fatal errors
- the second import does not duplicate records
- public URLs still match the intended slugs
- media assets resolve from the Laravel `/storage` path or original external URLs
- navigation hierarchy matches the WordPress structure

## Cutover Guardrails

- Do not run the first import against production.
- Use staging to finalize the mapping and parity checklist.
- Only run production import after the restore drill and deployment smoke checks have both passed.

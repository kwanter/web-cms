# Private PDF Host Rehearsal (Operator Checklist)

**Scope:** Non-production T00 only. The operator runs these steps in cPanel File
Manager and a browser; the implementation team does not access the host. This
rehearsal does not authorize a release, production inventory, deployment, SQL
change, or migration. Read the approved PDF plan and ADR-0009 before starting.

## Before changing a host

- [ ] Obtain separate authorization for this specific non-production host and
  maintenance window. Freeze writes. Take a restorable snapshot of the relevant
  host configuration and disposable fixture files. Do not use a real document
  or change production data.
- [ ] Identify the effective API document root, actual `PUBLIC_DISK_ROOT`,
  `storage/app/private`, other storage aliases, and any frontend proxy origin in
  cPanel. Confirm the private root is outside **every** web-served root and
  alias; if not, stop. Record the layout: split-domain or `public_html` all-in.
  The `test.pn-tanahgrogot.go.id` / `api.pn-tanahgrogot.go.id` pair is a
  split-domain candidate, not evidence of an all-in host.
- [ ] Create a disposable physical PDF fixture under a permitted public
  `/storage/` path, a separate non-PDF fixture, and a misleading-extension PDF
  fixture. Record paths and SHA-256 hashes locally. Do not replace any
  existing file. Use fresh, uniquely named files to avoid cached responses.

## Prove the physical-file boundary

1. **RED (baseline):** Before installing a guard, request the disposable
   physical PDF by its direct API `/storage/{path}` URL and, if the proxy is
   configured, by its same-origin proxy URL. Record GET, HEAD, and a single
   `Range: bytes=0-4` result. Confirm the direct GET serves the known PDF
   fixture despite Laravel's existing-file rewrite bypass. Record non-PDF
   behavior too. Do not proceed if the baseline paths cannot be identified.
2. **Install a reversible storage-wide guard** using cPanel controls for the
   identified web-served tree **and every alias**. Record the rule/control
   identity and a screenshot. No untested `.htaccess` recipe is assumed to
   work on every Apache/LiteSpeed layout. Keep the guard active while any
   disposable public PDF bytes remain and during all deny checks.
3. **GREEN (before moving files):** Enumerate **every** alias host/path discovered
   in the pre-checks (document root aliases, subdomain docroots, symlinked
   storage paths) and repeat fresh direct and proxy GET, HEAD, and Range
   requests for both PDF fixture names on each of them, including the
   misleading extension. None may return PDF bytes or a `%PDF-` signature.
   Confirm that the non-PDF fixture is temporarily unavailable as expected. A
   403 or 404 alone is insufficient if a response body still includes PDF
   bytes; an alias that was not probed is not proven denied.
4. **Missing-file routing:** Only after step 3 passes, move **all** disposable
   PDF fixtures outside every web root via File Manager. Verify that no public
   fixture copy or alias remains. On this isolated host only, briefly lift
   the guard to check that the old `/storage/{path}` URL reaches the Laravel
   front controller rather than a static missing-file handler; then restore
   the guard before placing any PDF fixture back in the public tree. The old
   build need not authorize this fixture; record the route/response
   fingerprint, not an assumed 200. If zero public copies cannot be proven,
   do not lift the guard. Do not move real media in T00.
5. **Restore the rehearsal state** under the agreed non-production rollback
   procedure. Remove the disposable PDF fixtures and verify no copy remains;
   only then restore the original host configuration. Restoration is proven
   only by repeating direct and proxy GET, HEAD, and Range checks for the
   **non-PDF fixture** after the guard is lifted, and recording the
   side-by-side comparison with the step 1 baseline (status, `Content-Type`,
   Range behavior, digest). If a move or inventory leaves any uncertainty
   about public PDF copies, **keep the guard active** and escalate; never lift
   it just to restore service.

For each check, capture timestamp (with timezone), layout, exact fixture URL
class (direct/proxy; redact private host details if shared), method, Range
header, status, `Content-Type`, `Content-Length`, `Content-Range`,
`Cache-Control`, body SHA-256 or a recorded zero-PDF-signature result, and
the guard identity. Use browser Developer Tools on the designated host origin
for HEAD/Range if the address bar cannot send those requests. Do not record
cookies, secrets, signed previews, or real document bytes. A successful
response header without body verification is not evidence of denial.

## Stop conditions and handoff

- If denial of a still-physical PDF cannot be proven, stop **before any
  move**. If missing-file routing fails, stop; do not relax authorization.
- Record split-domain and all-in results separately. Without a controlled
  all-in host, dual-layout proof remains incomplete; do not mark T00/T14 done.
- Deliver the evidence to the implementation team for review. T00 evidence
  alone does not authorize T13's separate production **read-only** inventory,
  T14 host cutover rehearsal, production packaging, deployment, or migration.
  Normal non-PDF public access must be restored before an authorized release
  is declared complete.

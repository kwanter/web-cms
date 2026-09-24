# Private PDF Host Cutover Rehearsal

**Status: blocked.** This contract is not yet executable against production. It
requires Ticket-00 host evidence and an explicit, separate operator approval for
the controlled rehearsal. The implementation team does not access the host, and
no fixture data may substitute for the production inventory.

Related documents:

- [Private PDF host rehearsal (T00 checklist)](<repo-root>/ops/PDF_HOST_REHEARSAL.md) — the
  pre-migration host boundary proof.
- [cPanel deployment guide](<repo-root>/ops/CPANEL_DEPLOYMENT.md)
- [Environment matrix](<repo-root>/ops/ENVIRONMENT.md)

## 1. Purpose

Prove, per cPanel layout, that:

1. Laravel-only maintenance still serves a physical public PDF (baseline).
2. A host-level storage-wide deny removes every PDF byte class, including
   atypical extensions and aliases, while non-PDF behavior is understood.
3. After the deny is proven, Ticket-13 relocation can run against fixtures
   without leaving a public copy.
4. Removing the deny restores published, private, and preview reads, expired
   preview proofs stay denied, and the non-PDF baseline is intact, on both the
   direct and proxy URLs.
5. The release preflight refuses activation until every proof above is recorded
   for both layouts.

Both layouts named in the plan must be rehearsed separately:
`split-domain` and `public_html-all-in`. A single-layout rehearsal is
insufficient and must fail the preflight.

## 2. Evidence manifest (preflight input)

The operator records one redacted JSON manifest per rehearsal run. It is the
only input to the release gate; the gate never contacts a host.

```json
{
  "captured_at": "<ISO-8601 with timezone>",
  "operator": { "authorized": true, "name": "<operator identifier>" },
  "inventory": {
    "reconciled": true,
    "unresolved": [],
    "required_proxy_roots": ["attachments", "media"]
  },
  "layouts": [
    {
      "name": "split-domain",
      "deny_proof": {
        "verified": true,
        "normal_pdf_blocked": true,
        "atypical_extension_blocked": true,
        "alias_blocked": true,
        "non_pdf_baseline_restored": true
      },
      "proxy_deny_proof": { "verified": true },
      "routing_proof": { "verified": true, "reaches_laravel": true },
      "residual_public_pdf_bytes": 0,
      "unknown_paths": [],
      "proxy_roots_tested": ["attachments", "media"]
    },
    {
      "name": "public_html-all-in",
      "...": "same shape as the split-domain layout"
    }
  ]
}
```

Rules encoded by the gate:

| Field | Meaning | Refusal when |
|---|---|---|
| `captured_at` | ISO-8601 timestamp with timezone | missing/blank or not ISO-8601 with timezone (freshness itself is an operator control) |
| `operator.authorized` | Explicit approval for this rehearsal | not `true` |
| `inventory.reconciled` | Ticket-13 dry-run report reconciled | not `true` |
| `inventory.unresolved` | Quarantined/unexplained paths | non-empty |
| `layouts[].deny_proof.verified` | Deny installed and externally verified | not `true` |
| `deny_proof.normal_pdf_blocked` | Normal `.pdf` fixture returns no PDF bytes | not `true` |
| `deny_proof.atypical_extension_blocked` | Misleading-extension fixture blocked | not `true` |
| `deny_proof.alias_blocked` | Every alias host path blocked | not `true` |
| `deny_proof.non_pdf_baseline_restored` | Non-PDF behavior restored after the rehearsal | not `true` |
| `proxy_deny_proof.verified` | Same-origin proxy also denies PDF bytes | not `true` |
| `routing_proof.verified` + `.reaches_laravel` | Old URL reaches Laravel (no static handler) | not both `true` |
| `residual_public_pdf_bytes` | Bytes still served from any web root | not exactly `0` |
| `unknown_paths` | Paths neither inventoried nor explained | non-empty |
| `proxy_roots_tested` | Proxy roots exercised during the rehearsal | any required root missing |

**Never record** cookies, tokens, signed-preview query strings, or real document
bytes. Record body digests (SHA-256) or an explicit zero-PDF-signature result.

## 3. Rehearsal sequence

1. **Freeze** PDF writes for the maintenance window; take a restorable snapshot
   of the host configuration and disposable fixtures.
2. **RED baseline.** With only Laravel maintenance active, request the
   disposable physical PDF by direct `/storage/{path}` and by the same-origin
   proxy. Record GET/HEAD/`Range: bytes=0-4` status, `Content-Type`,
   `Content-Length`, `Content-Range`, `Cache-Control`, and the body digest; the
   PDF must be served, proving the physical-file boundary. Capture the non-PDF
   baseline in the same run.
3. **GREEN deny.** Install the reversible storage-wide guard for the web-served
   tree **and every alias**. Re-request the normal fixture, the
   atypical-extension fixture, the alias path, and the non-PDF fixture. No PDF
   byte class may be served; a 403/404 without body verification is not proof.
4. **Failed-move injection.** Attempt a fixture move that must fail (e.g. read-only
   destination). Verify the deny is still active and that restoring public
   service at this point fails the rehearsal: no PDF bytes may become readable.
5. **Ticket-13 rehearsal.** With the deny proven and writes frozen, run the
   Ticket-13 `--dry-run` for the isolated tool artifact, reconcile its report and
   aliases, then apply it **scoped to the disposable fixtures only** with
   repeatable `--include-path` prefixes (for example
   `--include-path=media/fixtures --include-path=attachments/fixtures`).
   Without `--include-path`, apply processes the entire configured public root
   and must not be used on this host. Confirm zero public PDF copies remain
   under the scoped prefixes and quarantine the unresolved files privately.
   A production cutover is a separate, explicitly approved operation that runs
   unscoped.
6. **Restore reads.** Remove the deny and immediately verify published, private,
   and preview PDF reads on both direct and proxy URLs, record that an
   **expired preview proof is denied** (no bytes, bodyless refusal) on both
   URLs, and compare the non-PDF baseline digest against step 2.
7. **Recovery.** If any check fails, re-enable the deny and keep the release in
   maintenance. Never lift the guard merely to restore service, and never restore
   old public PDF bytes as a rollback.

## 4. Release preflight gate

The gate refuses production activation unless the manifest above proves every
check for both layouts:

```bash
cd backend
php artisan media:pdf-cutover-preflight --manifest=/path/to/cutover-evidence.json
```

- Exit `0` only when no refusal is recorded.
- Exit `1` with a JSON `refusals[]` list otherwise; each entry has `scope`,
  `reason`, and `layout`. Refusal reasons are the table in section 2 plus
  `manifest_missing`, `manifest_invalid`, `evidence_timestamp_missing`,
  `evidence_timestamp_invalid`, `layout_evidence_missing`,
  `duplicate_layout_evidence`, `layout_failed`, `inventory_evidence_missing`,
  `proxy_roots_mismatch` (the manifest must declare exactly
  `["attachments", "media"]`), and `untested_proxy_root:<root>`.
- The gate is a decision surface only: it does not install host rules, move
  bytes, or contact the host.

Rehearse the gate itself with two evidence sets before the real run: an
incomplete set (must refuse) and a complete set (must pass). A gate that passes
without per-layout proof is a release blocker.

## 5. Boundaries

- Host rules stay rehearsal fixtures until a separately approved production
  cutover; do not propose a deployable host-rule change without per-layout proof
  and operator approval.
- Do not change the sealed Updater or its cutover controls for this rehearsal.
- Keep this runbook free of host secrets, credentials, and production logs.
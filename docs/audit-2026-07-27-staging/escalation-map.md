# Staging-to-Production Escalation Map

**Status:** Partial. Shared backend adjacency is context, not an automatic severity increase.

## Architecture boundary

```mermaid
flowchart LR
    Internet --> Test[Staging frontend: test.pn-tanahgrogot.go.id]
    Internet --> Root[Production frontend: pn-tanahgrogot.go.id]
    Test -->|signed public reads| API[Production Laravel API]
    Root -->|signed public reads| API
    Admin[Authenticated admin browser] -->|Sanctum + CSRF| API
    API --> DB[(Production database)]
    API --> Net[Backend-reachable network]
```

`test.` is a second frontend. It has no separate database. No sibling subdomains were assessed or identified in recorded evidence.

## Confirmed production-impact paths

### E-01 — Compromised `admin_it` account to backend outbound request

1. Attacker obtains an active `admin_it` session.
2. Attacker saves an arbitrary RSS source URL through system settings.
3. Manual synchronization or the hourly scheduler invokes `RssSyncService`.
4. Production backend sends the outbound request from its own network context.

**New production access:** Yes. The attacker gains the backend server’s network reachability.

**Finding:** STG-01, P3 Medium.

### E-02 — Authorized editor changes content resource type

1. Authorized editor updates a post or page they may edit.
2. Request includes the opposite `post_type`.
3. Shared update request accepts it and controller mass-updates the record.
4. Production content moves across post/page route boundaries.

**New production access:** No. This is an integrity-boundary failure within existing editor permissions. Changing `post_type` does not bypass the publication `status` gate, but it can unexpectedly expose an already-published record on different routes.

**Finding:** STG-02, P3 Medium.


## Staging-specific paths pending proof

### E-P1 — Runtime HMAC credential exposure on staging host

- Operator states `BACKEND_API_SHARED_SECRET` is absent; host proof is pending.
- If absent, live Node refreshes should fail signed public reads unless the process uses another credential source or serves only stale ISR output.
- If present, a staging host compromise could expose a credential accepted by the shared backend.
- `BACKEND_API_BUILD_SHARED_SECRET` should not exist in the deployed runtime process.

**Required proof:** Presence-only host output, never credential values.

### E-P2 — Parent-domain session cookie interaction

- Known origins are root, `test.`, and `api.` only.
- Parent-domain scope may be required for the Sanctum SPA design.
- A practical escalation requires a separate browser injection or cookie-overwrite primitive on one known origin. None was proven in this assessment.

**Required proof:** Effective Set-Cookie attributes and authenticated browser behavior.

## Updater trust boundaries

Updater candidates are not staging-origin escalation paths.

1. Release publisher trust and updater administrator action are separate preconditions.
2. `RunSystemUpdate` verifies downloaded bytes against the release checksum and prechecks unsafe archive member names.
3. Member type/link-target checks are incomplete (UPD-C1).
4. Release asset name normalization is incomplete (UPD-C2).
5. GitHub publisher identity is trusted without an independent project signing key (UPD-C3 trust assumption).

A public staging visitor cannot publish a release or trigger installation through these paths.

## Rejected escalation claims

- Shared backend adjacency alone does not make every staging issue P1.
- `server_time` is intentional clock-skew support for signed requests, not sensitive disclosure.
- No project-owned SQL injection path was found.
- No request-controlled MediaFile storage-path traversal was found.
- GitHub account compromise is a supply-chain trust assumption unless independent signing is a stated requirement.

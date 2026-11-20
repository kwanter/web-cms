# Credential Rotation Runbook — 2026-11-20 Exposure

Operator runbook for the credentials exposed by the tracked `database-updated.sql`
dump. Audit: `docs/audit-2026-11-20/security-remediation.md`; plan:
`plan-security-remediation-2026-11-20.md` (Task 2).

## Scope and urgency

The dump is committed to git and still in the history of every existing clone;
treat as compromised right now: the Google API key (`settings.youtube_api_key`),
the SIPP key (`settings.sipp_api_key`), the admin_it password (NIP
`199309172020121010`), the staff_humas password (NIP `199002152015021001`), and
the `office-sync` Sanctum token (`personal_access_tokens.token`).

Bcrypt hashes are not reversible, but the NIPs are public and cost-12 hashes are
offline-crackable: rotate the passwords too. **Rotation does not wait for the
history purge** — purging removes the copy, it does not un-leak the value.
Never paste a secret value into this file, the evidence table, or a commit.

## Rotation order

### 1. Google API key (`youtube_api_key`)

1. Create a replacement key in Google Cloud Console, restricted to the YouTube
   Data API v3 API and to the production backend egress IP (IP restriction).
2. Update the setting: CMS `/cms/dashboard/settings` → "YouTube API Key"
   (admin_it only), or `PUT /api/v1/admin/settings`; Filament SiteSettings
   (`/admin`) has no `youtube_api_key` field.
3. Delete the old key in Google Cloud Console.
4. Verify with `php artisan integrations:sync-youtube`, then read the last
   `integration_runs` row for `integration_name = 'youtube'`: expect `status =
   'success'` and no "YouTube Data API sync failed" warning in
   `storage/logs/laravel*.log` — the service falls back to the XML feed, so a
   successful run proves nothing.

### 2. SIPP integration key (`sipp_api_key`)

1. Request a reissued key from the SIPP owner.
2. Update the setting: CMS `/cms/dashboard/settings` → "SIPP API Key", or
   `PUT /api/v1/admin/settings`; Filament SiteSettings (`/admin`) has no
   `sipp_api_key` field.
3. Update the runner's own copy in `/opt/web-cms-runner/sipp-push.env`
   (`SIPP_API_KEY`, mode `600`, owner `sipprunner`); it never reads the setting.
4. Verify the new key with `POST /api/v1/admin/sipp-schedules/ping`:
   `key.valid: true` on HTTP 200, HTTP 401 with `key.valid: false` when the
   provider rejects it.
5. Verify the sync with `php artisan integrations:sync-sipp`, then read the
   `sipp` and `sipp_stats` run rows. Ask the SIPP owner to confirm the old key
   is rejected upstream.

### 3. Admin and staff passwords

1. Cut access first: set `is_active = false` for both accounts (admin_it NIP
   `199309172020121010`, staff_humas NIP `199002152015021001`); login is refused
   and `RequireAdminRole` rejects every admin API call, so old sessions go
   inert. `PUT /api/v1/admin/users/{id}` refuses to deactivate the acting
   user's own account — use a second admin_it or SQL.
2. Reset both passwords as admin_it: CMS `/cms/dashboard/users/{id}/edit` or
   `PUT /api/v1/admin/users/{id}` with `{"password": "…"}`. Both need the
   admin_it session cookie plus `X-XSRF-TOKEN`; Filament has no user editor.
3. Confirm no session survives: `SELECT COUNT(s.id) FROM sessions s JOIN users u
   ON u.id = s.user_id WHERE u.nip IN ('199309172020121010', '199002152015021001')`
   must return 0. Production runs `SESSION_DRIVER=file`, so the `sessions` table
   is not the store there — the `is_active` gate from step 1 makes stale
   sessions inert.
4. Re-activate both accounts, then confirm the old password fails: `POST
   /api/v1/auth/login` answers `422` for the old password.

### 4. `office-sync` Sanctum token

1. Revoke the exposed token — deleting its `personal_access_tokens` row is the
   revocation. Find it with the query in `ops/SIPP-PUSH.md` (`name =
   'office-sync'`), then delete that row, or run `php artisan tinker` and
   execute `$user->tokens()->where('name', 'office-sync')->delete();`.
2. Reissue only if the office runner still needs one: `POST
   /api/v1/admin/sipp-schedules/push-token`, or `php artisan sipp:push-token
   <NIP>` on production; the plaintext is shown once, so update `SIPP_PUSH_TOKEN`
   in `/opt/web-cms-runner/sipp-push.env` and run the wrapper once by hand.
3. Confirm the old plaintext is rejected: `GET /api/v1/admin/sipp-schedules`
   with the old token answers `401` — the same signature as an expired token.

## Evidence table

| Credential | Rotated at (WITA) | Rotated by | Old value revoked (yes/no) | Verification command | Result hash |
|---|---|---|---|---|---|
| Google API key (`youtube_api_key`) | | | | `php artisan integrations:sync-youtube` + `integration_runs` | |
| SIPP key (`sipp_api_key`) | | | | `POST /api/v1/admin/sipp-schedules/ping` | |
| admin_it password (NIP `199309172020121010`) | | | | `POST /api/v1/auth/login` with the old password | |
| staff_humas password (NIP `199002152015021001`) | | | | `POST /api/v1/auth/login` with the old password | |
| `office-sync` Sanctum token | | | | `GET /api/v1/admin/sipp-schedules` with the old token | |

"Result hash" is a SHA-256 of the verification output, never the secret itself
(`… | sha256sum`). Fill the table as each credential is done, then commit it.

## Rollback and blast radius

| Credential | Consumer | Node restart |
|---|---|---|
| Google API key | backend YouTube sync (`is_public = 0`, never sent to the browser) | no |
| SIPP key | backend SIPP sync plus the office runner's own env copy | no |
| Passwords | the two accounts and their sessions | no |
| `office-sync` token | the office runner only; not reissuing is the safe default | no |

No Node frontend restart is needed: every credential above is a database setting
or a server-side row read per request by the backend.

The public API shared secret is a different credential. `API_SHARED_SECRET` and
`BACKEND_API_SHARED_SECRET` are not exposed by this dump and must not be touched
here; rotating them is the coordinated change described in `ops/ENVIRONMENT.md`.

Rollback restores service, it does not revive an exposed value: pause a broken
integration through `integration_toggles` and re-run the sync with the new key.

## References

- `plan-security-remediation-2026-11-20.md` (Task 2 — rotate every credential)
- `docs/audit-2026-11-20/security-remediation.md` (findings and residual risk)
- `ops/ENVIRONMENT.md` (secret inventory, session driver, blast radius)
- `ops/SIPP-PUSH.md` (runner setup, token issuance, 401 signatures)

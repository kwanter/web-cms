# Security Remediation: 2026-11-24 Assessment Findings

Branch: `feature/security-remediation-2026-11-24`.
Baseline commit: `c591aa97` (`VERSION` 1.22.6).

## Outcome

| ID | Severity | Status | Summary |
|---|---|---|---|
| SEC-01 | High | Fixed | Blocked Sanctum PATs on interactive SPA auth/admin routes (`session.only`); enforced literal `sipp:push:long-lived` PAT ability on stateless push-import routes (`sipp.push.ability`). |
| SEC-02 | High | Pending ops | Credential rotation evidence in `ops/SECURITY-ROTATION-2026-11-20.md` remains blank and `refs/pull/*` blobs remain cached on GitHub; execute after deploying SEC-01 and SEC-03. |
| SEC-03 | Medium | Fixed | `AuditLogger` redacts `Setting.value` for sensitive setting keys (`key`, `secret`, `token`, `password` at word/underscore boundaries, preserving `theme_tokens`) and adds `api_key` to `REDACTED_KEYS`. Added deploy-time scrub migration `2026_11_24_000001_redact_secret_setting_audit_logs.php`. |
| SEC-04 | Medium | Fixed | `ChangePasswordController` requires `current_password:web` and revokes non-push PATs; Sanctum `AuthenticateSession` appended to `web` to invalidate other sessions on `SESSION_DRIVER=file`; `MeController` rejects inactive users (`401` + session invalidation); `UserController` revokes tokens on deactivation, demotion, and password reset; frontend password form updated. |
| SEC-05 | Medium | Fixed | Scoped `MediaFilePolicy::trash` to uploader or `admin_it` (matching `update` and `bulkTrash`). |
| SEC-06 | Medium | Fixed | `ArtifactVerifier` rejects hardlink (`h`) members in `exec` path and uses `gzopen`/`gzread`/`gzclose` in pure-PHP header scanner with GNU `'L'` long-name support, octal size checks, and truncated-stream rejection (within `UpdaterLocRatchetTest` 12,540 LOC baseline). |
| SEC-07 | Low | Fixed | Bounded `hitsByIp` map in `frontend/src/app/api/visitors/route.ts` to 10,000 entries with throttled 10s stale pruning and LRU eviction. |
| SEC-08 | Low | Fixed | Replaced detached `div.innerHTML` parsing in `WpTabsInvariants` with inert `DOMParser().parseFromString(..., "text/html").body`. |
| SEC-09 | Low | Fixed | Capped bulk media download to 50 IDs and 250 MB cumulative bytes; tightened `SurveyController::link_detail`, `GalleryController::embed_url`, and `YoutubeSyncService` video ID / thumbnail validation. |
| SEC-10 | Info | Accepted / tracked | `script-src 'unsafe-inline'` remains deferred to ADR-004 nonce CSP; production deps report 0 advisories (`composer audit --no-dev`, `npm audit --omit=dev`). |

## Independent Review Findings Applied

An independent `reviewer` pass inspected the full diff and raised actionable findings, all resolved prior to commit:

- `ArtifactVerifier::assertNoUnsafeMemberTypesViaHeader` rejected GNU tar `'L'` (`././@LongLink`) headers emitted for paths >100 chars by GNU `tar` on CI runners, ignored non-octal size strings, and exited silently on truncated streams. Allowed `'L'`, validated `/^[0-7]*$/` sizes, and added truncated-stream rejection.
- `RequireSippPushAbility` previously used `$user->tokenCan()`, which treats `['*']` as a wildcard. Switched to literal `in_array(SippPushToken::ABILITY, (array) $token->abilities, true)`.
- `SurveyController` `link_detail` regex accepted `"/\\evil.com"`, `"https://"`, and whitespace/newlines. Tightened to reject backslashes/control chars/whitespace and validate `http(s)` URLs via `filter_var(..., FILTER_VALIDATE_URL)` or clean single-slash relative paths.
- `MeController` returned `200` on `GET /api/v1/auth/user` for deactivated accounts on `SESSION_DRIVER=file`. Now logs out, invalidates the session, and returns `401`.
- `AuditLogger::isSensitiveSettingKey` matched `token` inside non-secret `theme_tokens`. Restricted to word/underscore boundaries (`/(?:^|_)(?:key|secret|token|password)(?:_|$)/i`).
- `/api/visitors` rate limiter throttles full-map pruning (`10s`) and promotes active entries via LRU delete-before-set.
- Updated `MediaFilePolicy` docblock to accurately describe `restore` vs `trash` tiers, and added regression tests for every fix.

## Verification

Run on the working tree after all code and review fixes:

| Command | Result |
|---|---|
| `cd backend && ./vendor/bin/pint --test` | Passed |
| `cd backend && composer analyse` | `[OK] No errors` (295 files) |
| `cd backend && composer test` | 1,756 passed (9,974 assertions) |
| `cd frontend && npm run typecheck` | Passed |
| `cd frontend && npm run lint` | Passed |
| `cd frontend && npm run test` | 181 files, 1,866 passed |
| `cd frontend && npm run check:client-boundary` | OK (169 static files) |
| `cd frontend && npm run check:isr-manifest` | OK |
| `cd frontend && CI=1 CI_ALLOW_EMPTY_CMS_PRERENDER=1 npm run build:validation` | Passed |
| `bash ops/scripts/check-tracked-secrets.sh` | Clean (1,569 paths) |

## Operational Deployment Notes

1. Deploy this release and run `php artisan migrate --force` (or `ops/bootstrap/migrate.php` on terminal-less cPanel) to execute `2026_11_24_000001_redact_secret_setting_audit_logs.php`, scrubbing historical plaintext secret setting values from `audit_logs`.
2. Execute `ops/SECURITY-ROTATION-2026-11-20.md` in full (rotate `youtube_api_key`, `sipp_api_key`, both admin passwords, and revoke/reissue `office-sync` Sanctum token), fill the evidence table, and request GitHub Support purge of cached `refs/pull/*` objects.
3. Because `ChangePasswordController` now requires `current_password` and the frontend password page sends it, deploy backend and frontend together.

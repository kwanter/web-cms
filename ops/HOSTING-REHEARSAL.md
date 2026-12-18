# Hosting Rehearsal Checklist — CMS Origin Isolation

Executable rehearsal for the split public/CMS topology on real hosting
(Share content: real DNS, real TLS, real cPanel/Apache edge) **before** any
production cutover approval. Companion to
[CMS origin isolation cutover](CPANEL_DEPLOYMENT.md#cms-origin-isolation-cutover)
and the release-gate record in `plan-cms-origin-isolation-2026-10-19.md`.

## What this proves (and does not)

Proves, on the real edge: DNS/TLS for all four origins, Host-header and HTTPS
scheme preservation, effective CSP intersection, unknown-host denial, the full
browser auth/cookie boundary, signed previews, private PDF delivery, and
updater smoke inputs.

Does **not** include: production session revocation, legacy-cookie cleanup,
public DNS cutover of existing records, or deployment of the live release.
Those are separate operator-approved actions in the cutover runbook. Nothing in
this file deletes sessions, rotates keys, or changes live configuration.

## Modes

| Mode | Target | Use when |
| --- | --- | --- |
| A — staging tree (recommended) | Test subdomains with their own Laravel + Node installs | You want zero risk to the live site |
| B — live pre-cutover | Production tree after the new release is staged but before public DNS/cookie cutover | The staging tree does not exist and the operator accepts touching the live tree during a maintenance window |

All examples use Mode A placeholders. Substitute once at the top of your
run notes and keep the values out of screenshots:

```text
RHE_PUBLIC=https://test.pn-tanahgrogot.go.id
RHE_CMS=https://test-admin.pn-tanahgrogot.go.id
RHE_PUBLIC_API=https://test-api.pn-tanahgrogot.go.id
RHE_CMS_API=https://test-api-admin.pn-tanahgrogot.go.id
```

Mode B uses the production origins instead and additionally requires: CMS
traffic freeze, **no active updater nonce**, completed backups, and a signed
recovery note **before** step 1.

## 0. Preconditions

- [ ] Release candidate built by `npm run build:release` (receipt recorded) and
      `bash ops/scripts/cpanel-package.test.sh <archive>` passes with the four
      selected origins exported explicitly.
- [ ] `backend` deployment staged (Mode A: separate install; Mode B: staged per
      the updater/deploy runbook) with `ops/cpanel.env.template` filled in;
      `SESSION_DRIVER=file` confirmed, `backend/.env` is the source of truth.
- [ ] `php artisan auth:doctor` exits 0 on the staged backend (console-exempt
      checks are enforced again on the first web request — step C2 proves it).
- [ ] `php artisan updater:doctor` exits 0 if `UPDATER_ENABLED=true`.
- [ ] Backups exist and are restorable: code tree, `backend/.env` copy, database
      dump, and a note of the current Node.js app root/startup file.
- [ ] Operator note records: date, operator, mode, all four origins, TLS
      issuer, and the frozen-traffic decision (Mode B only).

## A. DNS and TLS

- [ ] Create/verify the four DNS records (A/CNAME per hosting guidance).
- [ ] Issue/renew certificates (AutoSSL/Let's Encrypt) covering all four names.

Verify (from an external network, not the server itself):

```bash
for h in "$RHE_PUBLIC" "$RHE_CMS" "$RHE_PUBLIC_API" "$RHE_CMS_API"; do
  curl -sS -o /dev/null -w "$h -> %{http_code} tls=%{ssl_verify_result}\n" "$h/"
done
echo | openssl s_client -connect test-admin.pn-tanahgrogot.go.id:443 \
  -servername test-admin.pn-tanahgrogot.go.id 2>/dev/null \
  | openssl x509 -noout -subject -ext subjectAltName
```

Expected: every origin answers (200/302/404 are all fine at this stage),
`ssl_verify_result=0`, certificate SANs list all four hostnames.

- [ ] Record TLS issuer and SANs in the operator note.

## B. Edge wiring (cPanel/Apache)

- [ ] Public + CMS frontend subdomains point at the **same** Node.js app root
      (one process, one build). Backend subdomains point at `backend/public`.
- [ ] No proxy rule rewrites `Host` and no `X-Forwarded-Host` injection:
      Laravel deliberately ignores forwarded hosts; the original Host must
      arrive intact.
- [ ] HTTPS terminates at Apache and Laravel sees the real scheme (no scheme
      spoofing required from the client).

Verify Host/scheme preservation with a signed public read (the signature binds
scheme+host+path, so a successful `200` is the proof):

```bash
# From the staged backend directory, generate a one-off signed probe URL:
php artisan tinker --execute='
  echo Illuminate\Support\Facades\URL::temporarySignedRoute(
    "api.v1.public.previews.posts", now()->addMinutes(5), ["post" => 1]);'
# Then, from outside:
curl -sS -o /dev/null -w "%{http_code}\n" "<signed-url-from-above>"
```

Expected: `200` (a draft `post id 1` may 404 the resource but the signature
must not be the failure; `403` = scheme/host drifted, `401` = HMAC problem).
A `404` here still proves scheme+host; note the id used.

- [ ] Unknown host denial at the edge: request a random hostname that resolves
      to the same server; expect `404` from the Next middleware and no cookie
      processing:

```bash
curl -sS -o /dev/null -w "%{http_code}\n" \
  -H "Host: unknown.example.test" "https://<server-ip>:443/"
```

Expected: `404`.

## C. Functional matrix (browser + curl)

Run with a fresh browser profile AND (second pass) a profile pre-seeded with
legacy cookies `web-cms-session` / `XSRF-TOKEN` on the public parent domain.
Record pass/fail per line in the results table at the bottom.

- [ ] C1 Public homepage `200`; article page renders; no mixed-content warnings
      (DevTools console clean).
- [ ] C2 Backend rejects misalignment loudly: with the staged `.env` valid,
      `curl -sS -o /dev/null -w "%{http_code}" "$RHE_PUBLIC_API/up"` is `200`;
      then confirm the first CMS API web request is **not** a 500 (a 500 here
      means `auth:doctor` was skipped and production bootstrap validation
      failed — stop and fix config before anything else).
- [ ] C3 Shared health: `"$RHE_PUBLIC/api/health"` and `"$RHE_CMS/api/health"`
      both `200` (same Next process).
- [ ] C4 CMS-only surface isolation: `"$RHE_CMS/api/public/health"` is `404`;
      `"$RHE_PUBLIC_API/api/v1/auth/user"` is `404`.
- [ ] C5 Real CMS login (staging account) reaches `/cms/dashboard`; DevTools
      shows `web-cms-admin-session` with `Secure`, `HttpOnly`, `SameSite=Lax`,
      host-only on `admin-api.<test-domain>` (empty Domain attribute) and **no**
      CMS cookie on public hosts.
- [ ] C6 Origin enforcement: from a browser console on the public host,
      `fetch("$RHE_CMS_API/api/v1/auth/user", {credentials:"include"})` fails
      (`403`); the same call from the CMS dashboard succeeds (`200`).
- [ ] C7 CSRF: `/api/v1/auth/csrf-token` returns JSON on `CMS_FRONTEND_URL`
      Origin; any authenticated browser POST without `X-CSRF-TOKEN` returns
      `419`.
- [ ] C8 Public→CMS navigation: `"$RHE_PUBLIC/cms/…"` answers `307` with
      `Cache-Control: private, no-store` and preserves the query string; the
      stable `www` redirect (if used) stays `308`.
- [ ] C9 Signed preview: generate a signed URL for a draft post on the staged
      backend; `"$RHE_PUBLIC/preview/posts/<id>?expires=…&signature=…"` renders
      `200`; tampering the signature gives `404`.
- [ ] C10 Private PDF: `/storage/attachments/<file>.pdf` with a valid preview
      proof streams `200` `application/pdf` with `Content-Disposition: inline`,
      `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`;
      without proof it is `404`; the proof must not open a different path.
- [ ] C11 CSP intersection: public responses carry a policy that permits the
      translation provider **only if** that feature is enabled; CMS responses
      never include the translator and never include `'unsafe-eval'`; the CMS
      policy allows exactly `https://admin-api.<domain>` on `connect-src`.
- [ ] C12 Media: public images load from `https://api.<domain>/storage/…`
      (never from the CMS API host); one representative video/PDF/document
      opens.
- [ ] C13 Updater smoke inputs: with `UPDATER_ENABLED=true`, verify
      `"$RHE_PUBLIC"` homepage contains the configured
      `UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER` string and
      `"$RHE_PUBLIC/assets/pn-tanah-grogot-logo.png"` returns `200` directly
      (no redirect).

## D. Results record and gate

Fill in and store with the release record (no cookies, tokens, or session IDs):

| Check | Result | Evidence (code/issuer/URL host only) |
| --- | --- | --- |
| A TLS issuer/SANs | | |
| B Signed probe scheme/host | | |
| B Unknown host | | |
| C1–C13 | | |

**Abort criteria:** any failure in C2, C5–C7, C8, C9, C10, or C11 stops the
release. Do not "fix" failures by weakening cookies, CORS, CSP, or by switching
session drivers. Fix configuration or code, rebuild, repeat from section C.

**After a pass:** this checklist satisfies the rehearsal portion of Ticket-018.
Remaining release gates are the operator approvals listed in the cutover
runbook (session revocation, legacy-cookie cleanup, DNS cutover, deployment).

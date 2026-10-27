# Profile and Logo Image Sources

## Goal

Allow administrators to select personnel photos from the media library and to
upload WBK and WBBM logos directly from site settings.

## Requirements

1. Profile creation and editing offer both a local upload and an existing image
   selected from Berkas. Selecting one replaces the other selection.
2. A selected library image is validated by the backend and copied to
   profile-owned storage when the profile is saved. Deleting or replacing a
   profile must not delete the original library image. Existing profile uploads
   and the centered 3:4 preview remain supported.
3. Accept the existing profile image formats and size limit for either source.
   Reject a missing, inaccessible, deleted, invalid, or oversized library image
   without changing the saved profile. Clean up a newly created copy if saving
   the profile fails.
4. WBK and WBBM settings offer direct image upload in addition to the existing
   Berkas picker. Direct uploads use the existing media upload mechanism, and
   the resulting image is selected for the relevant setting. The setting is
   persisted only when the administrator saves settings.
5. Upload failures retain the prior setting and provide an actionable error.
   Prevent overlapping uploads from overwriting a newer selection or a different
   logo. A blank logo remains hidden on the public site.
6. Preserve existing authentication, role restrictions, asset validation,
   error handling, and unrelated settings. No production data or existing
   uploaded media is modified during verification.

## Verification

- Backend tests cover both image sources, validation, failure cleanup,
  replacement, profile deletion, and original library file preservation.
- Frontend tests cover create and edit, source switching, preview, failed and
  overlapping uploads, settings save, and empty logos.
- Run relevant backend and frontend suites, typecheck, lint, and a validation
  build. Verify desktop and mobile behavior in an isolated local environment.

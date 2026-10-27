# Slider Editor and Personnel Profile Presentation

## Scope

Improve the CMS slide editor presentation and make personnel profile editing
discoverable. Display personnel photos in a consistent portrait frame.

## Requirements

1. Present the slide editor in two columns on desktop: slide content and
   optional link on the left, image and publishing controls on the right. Stack
   the sections on narrow screens.
2. Preserve existing slide fields, media-library selection, validation, error
   handling, dirty-state protection, permissions, and create/edit behavior.
3. Display personnel photos in a centered 3:4 portrait frame using cover
   cropping in the CMS preview and public sidebar. Do not modify uploaded files.
4. Add a visible Edit action beside Delete for each personnel profile, linking
   to the existing editor. Preserve the existing name link and delete flow.
5. Keep forms and actions keyboard accessible, with existing labels and error
   messages preserved. Maintain readable layouts at mobile widths.
6. Remove the duplicate contact widget from the home screen while retaining
   contact information in the shared footer.
7. Place configured WBK and WBBM logos after the social links in the utility
   bar. Missing or failed logos must remain hidden.

## Verification

- Test slider creation, editing, validation, media selection, and responsive
  layout without changing API payloads.
- Test that each profile Edit action targets its own existing edit route and
  Delete remains available.
- Test the 3:4 cover presentation for CMS previews and both public profile
  categories. Verify the original upload is not transformed.
- Test that the home contact widget is absent, footer behavior is unchanged,
  and optional integrity logos follow social links.
- Run relevant frontend tests, typecheck, lint, and a build. Inspect desktop
  and mobile rendering where a local browser is available.

## Non-goals

- New API, database schema, image upload workflow, image-processing service, or
  changes to profile authorization.

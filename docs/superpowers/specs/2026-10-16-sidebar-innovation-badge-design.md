# Sidebar Innovation Badge Visibility

## Approved Scope

Hide the `Inovasi Internal` category badge in the homepage innovation sidebar.
Keep the application's stored category unchanged. Continue displaying other
category badges, the banner image, title, description, destination link, and
carousel behavior. Do not change the homepage service carousel.

## Approach

Apply the visibility condition inside `InnovationBannerSlider`, where the
active item's badge is rendered. Do not modify the shared category mapper or
API response: those are also used outside this sidebar.

The existing mapper maps `inovasi_internal` to `Inovasi Internal`. Suppress
that exact badge value only. Other badges and missing badges retain their
existing rendering behavior. Preserve commit `b60eaecb`'s single-banner
navigation behavior.

## Alternatives

- Hiding all sidebar badges would exceed the approved scope.
- Changing the application's category would alter CMS classification.
- Changing the shared mapper would affect other application displays.

## Verification

Add a failing component regression test before the production edit. Assert
that `Inovasi Internal` is absent while the title, description, image, and link
remain. Assert that another category badge still renders. Run the component
tests, changed-file ESLint, and TypeScript checking. Do not edit unrelated
Prestasi or PDF work in the shared checkout.

## Delivery

No migration, API contract change, release version bump, push, or package
rebuild is included. Deployment requires rebuilding the frontend later.

# SK 127 Public Website Redesign Contract

## Approval and scope

The user approved the Lampiran II desktop/mobile wireframes, then the visual
direction represented by `mockup-sk-127.html`, followed by the implementation
sequence and production source changes. Approval does not authorize deployment.

The change covers the public homepage, news and announcement details, listing
continuity, and shared public navigation and supporting information. The CMS
admin interface, Laravel API, deployment subsystem and SQL operations are outside
the implementation scope.

## Visual decisions

- Use `#9a2109` for the public template background to reflect the supplied SK.
- Keep reading surfaces light, with restrained solid colors and minimal shadows.
- Preserve the existing court identity assets and display/reading font families.
- Separate institutional identity from navigation to clarify the page hierarchy.
- Show configured service links simultaneously so services are discoverable
  without waiting for a rotating carousel.
- Use independent news and announcement sections instead of mutually exclusive
  topic tabs for those two content categories.
- Reflow supporting information after the article on small screens instead of
  removing it. Preserve the full configured content and existing footer links.
- Keep motion limited to interaction feedback and respect reduced-motion settings.

## Functional acceptance

1. All configured service destinations remain usable with correct internal and
   external navigation behavior; no placeholder destination is introduced.
2. Homepage order follows banner, service grid, maklumat, news, announcements,
   RSS, schedule and media, followed by contact information. Existing configured
   content outside those blocks remains accessible.
3. News capacity is six cards with three columns on wide screens and a single
   readable column on narrow screens; fewer records do not create fake entries.
4. News and announcement details use consistent banner/service access and retain
   article content, captions, attachments, related content and supporting links.
5. Listings preserve pagination and the featured-only nonempty case.
6. Keyboard focus is visible, menu controls remain operable, touch targets are
   at least 44 CSS pixels, and layouts reflow without horizontal page overflow.
7. Existing draft-preview isolation, translation, PDF controls, HTML sanitization,
   signed server reads, ISR and server/client boundaries remain unchanged.
8. Public styling does not alter the CMS admin presentation.

## Data integrity and remaining institutional dependencies

The HTML mockup is visual evidence, not production source or a compliance
certificate. Its sample seal, placeholder chips, stub forms, abbreviated mobile
content and inactive links must not be copied into the live application.

Only verified configured data may establish awards, personnel identities, service
hours, survey results, publication dates, RSS entries and visitor counts. Missing
data uses contextual empty states or conditional omission, never invented values.

WBK/WBBM status, PT RSS configuration, signed IKM/IPAK documents and survey
follow-up information, as well as captions/interpreter availability in official
videos, remain institutional content dependencies. This frontend change does not
invent new API fields or declare those obligations satisfied.

## Verification evidence required

- Meaningful failing regression tests before each functional production change.
- Passing focused and complete frontend tests, type checking and linting.
- Client-boundary checks and a validation build, with artifact-dependent checks
  applied only to compatible outputs and limitations explicitly reported.
- Runtime browser checks on home, detail and listing pages at desktop and mobile
  widths, including menu, keyboard, attachments and overflow behavior.
- Independent review of the final diff and preservation of unrelated local SQL
  changes. Record concrete remaining blockers rather than claiming completion.

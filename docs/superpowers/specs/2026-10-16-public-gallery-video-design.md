# Public Gallery Video Playback Design

## Goal

Make uploaded video items in the public gallery visibly playable and remove
the unwanted gallery subtitle, “Dokumentasi kegiatan dan media pengadilan.”

## Current Behavior and Cause

The admin gallery upload stores uploaded media through `media_file_id`. The
public gallery query does not eager-load that relation, and
`PublicGalleryItemResource` serializes the raw `file_path` column, which is
null for newly uploaded media. The frontend consequently uses its generic
fallback image. Even when a thumbnail exists, `GalleryViewer` renders only an
image and links to `embed_url`; uploaded videos have no `embed_url` and no
video source reaches a player.

The public gallery mapper also hard-codes the subtitle in its `description`
field. The shared screen intro already hides an absent description.

## Design

1. Eager-load `GalleryItem.mediaFile` in the public gallery query.
2. Add an additive `file_url` string to the public gallery resource, sourced
   from the model's existing URL accessor (empty string when no file exists).
   Keep `file_path` unchanged for existing API clients. The frontend type keeps
   this field optional during deployment so older cached response envelopes
   remain valid while their cache entries expire.
3. Extend the frontend API/card types and mapper with a separate optional
   `videoSrc`. Use `thumbnail_path` only as a poster; if absent, use the
   existing gallery fallback image rather than passing a video URL to
   `next/image`.
4. Make uploaded-video cards buttons. Clicking opens the existing accessible
   dialog with a native `<video controls preload="metadata">`; closing the
   dialog unmounts the player and stops playback. Preserve the current
   YouTube-embed link behavior and image-card behavior.
5. Add `media-src 'self'` plus the exact configured browser backend origin to
   the Content Security Policy. Do not add a wildcard media source.
6. Omit the gallery `description` so the subtitle is not rendered.

## Alternatives Considered

- **Open the uploaded video URL in a new tab:** less code, but loses the
  gallery context and gives inconsistent browser-native navigation.
- **Render every video inline in the card grid:** discoverable, but increases
  page weight and makes a media grid noisy. Rejected in favor of the requested
  thumbnail-then-click interaction.

## Verification

- Backend feature test: public gallery exposes the linked uploaded file URL
  while retaining the existing `file_path` field and legacy behavior.
- Frontend mapper tests: uploaded videos get a video source, thumbnails remain
  images, and missing thumbnails use a fallback image.
- Component tests: uploaded video opens a dialog with native controls; image
  and YouTube items retain their behavior.
- CSP tests: allow the configured backend origin for media, retain `'self'`,
  and do not permit arbitrary HTTPS origins.
- Confirm the gallery screen no longer renders the subtitle.

## Scope and Risks

The API addition is backward-compatible but changes the public wire contract;
update its contract snapshot/schema tests. The CSP expansion is limited to the
configured backend origin and `'self'`, matching the supported public-storage
URL configuration. A custom third-party storage/CDN origin remains blocked by
design and requires a separately scoped CSP change. External video hosts
remain blocked as media sources; YouTube embeds continue using their existing
link behavior.

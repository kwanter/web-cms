# Plan: Debug Gallery Media Sync Toggle

Date: 2026-04-12

## Objective
The per-media sync toggle (★ button) is not working when user toggles media to sync to galeri.

## Root Cause (likely)

**Double sync problem**: `handleToggleMediaSync` sends `PUT admin/posts/{id}/media/{id}` with `{ sync_to_gallery: true }`. The backend:

1. Updates the media's `sync_to_gallery` to `true` ✅
2. Calls `SyncPostGalleryAction::execute($post->fresh())` → creates gallery item ✅
3. **But** `SyncPostGalleryAction` also has a gate: if `$post->sync_to_gallery !== true` OR `$post->status !== 'published'`, it **deletes all gallery items** and returns.

So if the post-level "Tampilkan di Galeri" is OFF, or the post is still a draft, individual media toggles are silently ignored — the action creates then immediately deletes the gallery item.

Additionally, `$post->fresh()` is called but the media update happens on the `PostMedia` model, not the `Post` model. The `fresh()` call reloads the post from DB but the post's own `sync_to_gallery` field hasn't changed — only the media's. So the gate check uses stale post-level state.

## Hypotheses (ranked)

### H1: Post-level sync gate blocks per-media sync (most likely)
- User has post-level "Tampilkan di Galeri" unchecked
- Individual ★ toggles trigger sync, but `SyncPostGalleryAction` returns early
- Gallery item is never created

### H2: Post status is draft, not published
- Same gate: `$post->status !== 'published'` causes early return
- User editing draft post can't toggle media to gallery

### H3: `whereNotIn('id', [])` edge case
- If ALL media are untoggled, `$syncedIds` is empty
- `whereNotIn('id', [])` may generate `WHERE 0=1`, deleting nothing
- Not the "toggle on" bug but a separate edge case to fix

## Debug Steps

### Step 1: Verify the API endpoint works in isolation
```bash
# First, find a published post with sync_to_gallery=true
php artisan tinker
$post = Post::where('post_type', 'post')->where('status', 'published')->where('sync_to_gallery', true)->first();
$media = $post->media()->first();
# Check current state
$media->sync_to_gallery;
# Count gallery items
GalleryItem::where('source_post_id', $post->id)->count();
```

### Step 2: Test the full toggle flow via tinker
```bash
php artisan tinker
# Toggle a media ON
$media = PostMedia::first();
$media->update(['sync_to_gallery' => true]);
$post = $media->post;
app(SyncPostGalleryAction::class)->execute($post->fresh());
GalleryItem::where('source_post_id', $post->id)->count();
# Check if post-level sync is enabled
$post->sync_to_gallery;
$post->status;
```

### Step 3: Test with post-level sync OFF
```bash
# Set post-level sync OFF but media sync ON
$post->update(['sync_to_gallery' => false]);
$media->update(['sync_to_gallery' => true]);
app(SyncPostGalleryAction::class)->execute($post->fresh());
# This should delete everything — confirming H1
GalleryItem::where('source_post_id', $post->id)->count();
```

### Step 4: Check frontend error handling
- Open browser DevTools → Network tab
- Click ★ button on a media item
- Check if the PUT request returns 200 or an error
- Check the response body for gallery items created

### Step 5: Fix — decide approach
Depending on which hypothesis is confirmed:

**If H1/H2**: Remove the post-level gate from per-media sync. The action should respect individual media flags regardless of post-level toggle. OR: show a warning in the frontend that post-level sync must be enabled first.

**If H3**: Handle empty `$syncedIds` by deleting all post gallery items when no media is synced.

## Affected Files
- `backend/app/Actions/SyncPostGalleryAction.php` — likely needs logic change
- `frontend/src/components/cms/post-editor.tsx` — may need UX hint about post-level gate

## Out of Scope
- Changing the post-level sync toggle itself
- Gallery CRUD page (separate from post-media sync)
- Physical file deletion

## Progress
- [x] Step 1: Verified DB state — only 1/8 posts has post-level sync enabled
- [x] Step 2: Confirmed H1 — post-level sync OFF blocks per-media toggles (gallery count → 0)
- [x] Step 3: Fixed `SyncPostGalleryAction` — removed `$post->sync_to_gallery` gate, kept status/type gates
- [x] Step 4: 10 tests passing (3 new: post-sync-off, draft, page-type), 86 total, no regressions

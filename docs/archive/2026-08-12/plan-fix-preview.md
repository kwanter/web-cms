# Plan: Fix Pratinjau (Preview) Feature

**Date:** 2026-04-06
**Issue:** Preview opens JSON data instead of rendered HTML page

## Root Cause

The backend `PostController::preview()` and `PageController::preview()` return a signed URL to the backend API endpoint (`api.v1.public.previews.posts`), which returns JSON. The frontend preview pages at `/preview/posts/[id]` exist but aren't being used.

## Current Flow (Broken)
1. User clicks "Pratinjau" in editor
2. `adminPreview()` calls backend `/admin/posts/{id}/preview`
3. Backend returns `{ preview_url: "http://localhost:8000/api/v1/public/previews/posts/123?signature=..." }`
4. User opens this URL → sees JSON response

## Expected Flow
1. User clicks "Pratinjau" in editor
2. Backend returns frontend preview URL
3. User opens frontend URL → sees rendered HTML page

## Fixes Needed

### Backend Changes

**PostController.php** - Already fixed in previous step
- Generate frontend URL with signature
- Return frontend URL instead of API URL

**PageController.php** - Needs same fix
- Similar changes to PostController

### Files to Modify

1. `/backend/app/Http/Controllers/Api/V1/Admin/PostController.php` ✅ (done)
2. `/backend/app/Http/Controllers/Api/V1/Admin/PageController.php` - needs fix
3. Verify frontend routes exist for preview pages

### Verification
- Test preview in posts editor
- Test preview in pages editor
- Verify signature validation works on frontend pages

## Status
- Post preview: Fixed
- Page preview: Needs fix

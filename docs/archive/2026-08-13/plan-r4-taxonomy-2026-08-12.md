# Plan B: Taxonomy — wire into CRUD (review item 3)

From Round-4 review finding F9. The relational taxonomy tables exist (C1), are tested, and the importer syncs to them — but no API path reads or writes them. CMS editors cannot categorize or tag posts.

## Decision: wire in (recommended over revert)

**Rationale**: the infrastructure is built and tested (`categories`/`tags` tables, `Category`/`Tag` models, `Post::categories()/tags()/syncTaxonomy()`, pivot tables, `TaxonomyTest`). Reverting means deleting working, tested code. Wiring it in delivers the categorization feature the CMS needs. The work is additive: resource fields, request validation, controller calls, frontend types + UI.

**Alternative (revert)**: if categorization is not needed, delete the taxonomy tables, models, relations, `syncTaxonomy`, importer mirror, and tests. ~200 LOC deleted, feature abandoned. Not recommended.

## Affected areas

Backend:
- `app/Http/Resources/Api/V1/Admin/PostResource.php` — add `categories`/`tags` to output
- `app/Http/Requests/Api/V1/Admin/StorePostRequest.php` + `UpdatePostRequest.php` — add `categories`/`tags` array fields
- `app/Http/Controllers/Api/V1/Admin/PostController.php` — call `syncTaxonomy()` in `store`/`update`
- `app/Http/Controllers/Api/V1/Public/PostController.php` — add category/tag filter params
- `app/Http/Resources/Api/V1/Public/PostResource.php` (if exists) — expose categories/tags on public reads
- Contract tests — update wire shapes

Frontend:
- `src/lib/cms-types.ts` + `cms-admin-types.ts` — add category/tag types
- Post editor UI — add category/tag input fields
- Public listing pages — add category filter

## Steps

### B1 — Backend: wire taxonomy into admin CRUD
1. `StorePostRequest`/`UpdatePostRequest`: add `'categories' => ['nullable', 'array'], 'categories.*' => ['string', 'max:100'], 'tags' => ['nullable', 'array'], 'tags.*' => ['string', 'max:100']`.
2. `PostController::store`: after `$post = Post::create(...)`, call `$post->syncTaxonomy($validated['categories'] ?? [], $validated['tags'] ?? [])`.
3. `PostController::update`: same, using the update data.
4. `PostResource`: add `'categories' => $this->whenLoaded('categories', fn () => $this->categories->pluck('name')), 'tags' => $this->whenLoaded('tags', fn () => $this->tags->pluck('name'))`. Eager-load both in controller queries.

### B2 — Backend: public read path
1. Check if a public `PostResource` exists separately. If the admin resource is shared, the `whenLoaded` guard already protects public reads (categories won't be loaded on public path unless explicitly added).
2. `PublicPostController::index`: add `->when($request->filled('category'), fn ($q) => $q->whereHas('categories', fn ($q) => $q->where('name', $request->string('category'))))` filter.
3. Expose categories/tags on public post detail reads for display (tags list, related-posts-by-category).

### B3 — Contract tests
1. Update `AdminPostContractTest` / `PublicWireShapeSnapshotTest` to include `categories`/`tags` in expected shapes (admin path) and verify public path behavior.
2. Add a test: create post with categories via admin API → assert they're returned and queryable.

### B4 — Frontend types + UI
1. `cms-admin-types.ts`: add `categories?: string[]` and `tags?: string[]` to `AdminPost`.
2. `cms-types.ts`: add `categories?: string[]` and `tags?: string[]` to public post type.
3. WP editor / post form: add tag input (comma-separated or chip input) and category select. Keep simple — string arrays, no autocomplete initially.
4. Public listing pages: add category filter chips (driven by existing `type_category` enum values + new relational categories).

## Notes / Constraints

- `type_category` (the enum column) stays as-is for backwards compatibility — it's the primary content-type filter. Relational categories are additive.
- Category names from the importer are slug-form (`'berita'`, `'kegiatan'`); new categories from the editor UI will be display names (`'Berita'`). `syncTaxonomy` does `firstOrCreate(['name' => ...])`, so these won't collide unless exact-cased.
- Frontend UI is the largest chunk — consider whether a tag input component already exists (shadcn has patterns for this).

## Out of scope

- Autocomplete/typeahead for categories (add later if needed).
- Category management CRUD page (add/delete/rename categories outside the post context).
- Migration of `type_category` enum values into relational categories.

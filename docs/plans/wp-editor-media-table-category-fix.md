     1|# WP-like Editor Fix Plan: Category Dropdown, Table, Media, Gallery
     2|
     3|Date: 2026-05-15
     4|Repo: /Users/macbook/Developer/php/web-cms
     5|Scope: additive new wp-editor only; keep old post/page editors untouched.
     6|
     7|## Problems found
     8|
     9|1. Post category is free-text input
    10|   - File: frontend/src/components/cms/wp-editor/sidebar/post-settings.tsx
    11|   - Current: <Input value={document.typeCategory} ... />
    12|   - Expected: dropdown like existing post editor.
    13|   - Existing canonical options in old editor:
    14|     - berita
    15|     - pengumuman
    16|     - artikel
    17|     - liputan
    18|     - kegiatan
    19|     - prestasi
    20|     - ucapan
    21|     - relaas
    22|     - maklumat
    23|     - lelang
    24|
    25|2. Table insert missing
    26|   - File: frontend/src/components/cms/wp-editor/wp-block-canvas.tsx
    27|   - Current TipTap extensions: StarterKit, Image, Youtube, Placeholder only.
    28|   - Package already installed:
    29|     - @tiptap/extension-table
    30|     - @tiptap/extension-table-row
    31|     - @tiptap/extension-table-header
    32|     - @tiptap/extension-table-cell
    33|   - Existing old editor already uses insertTable/add row/add col/delete table.
    34|
    35|3. Image insert is URL prompt only
    36|   - File: frontend/src/components/cms/wp-editor/wp-slash-inserter.tsx
    37|   - Current: window.prompt("URL gambar") then setImage.
    38|   - Expected: WordPress-like media upload/library picker.
    39|   - Existing APIs/components available:
    40|     - adminUploadImage(file)
    41|     - adminUploadAttachment(file)
    42|     - adminUploadPostMedia(postId, file)
    43|     - resolveAdminAssetUrl(path)
    44|     - MediaLibraryBrowser
    45|     - AttachmentDialog patterns in old RichTextEditor
    46|
    47|4. Gallery insert missing
    48|   - No gallery node/block in wp-editor.
    49|   - Low-risk v1: insert static HTML block compatible with frontend rendering:
    50|     <figure class="wp-block-gallery columns-N"> ... images ... </figure>
    51|   - Later v2: custom TipTap node + React NodeView.
    52|
    53|5. Visible dead controls
    54|   - wp-editor-topbar Inserter/List View buttons have no action.
    55|   - wp-editor-sidebar block settings says not implemented.
    56|   - featured-image-panel says "Media picker menyusul. Paste path dulu."
    57|   - These look broken to user.
    58|
    59|6. Save status bug for new docs
    60|   - File: frontend/src/components/cms/wp-editor/use-wp-editor-document.ts
    61|   - Current: saveState: loadingKey ? saveState : "idle"
    62|   - New documents always display idle even when dirty/saving/error.
    63|   - Fix: return saveState always.
    64|
    65|7. Sanitizer table/gallery support partial
    66|   - frontend/src/lib/sanitize-html.ts includes table/tbody but misses thead/tr/th/td/figure/figcaption.
    67|   - Need add these tags/attrs so saved table/gallery HTML survives preview/render.
    68|
    69|## Implementation plan
    70|
    71|### Batch 2A — stabilize obvious broken UI
    72|1. Fix save state:
    73|   - frontend/src/components/cms/wp-editor/use-wp-editor-document.ts
    74|   - return actual saveState.
    75|
    76|2. Category dropdown:
    77|   - Add shared WP_POST_CATEGORY_OPTIONS const.
    78|   - Replace Input with Select in post-settings.tsx.
    79|   - Keep default "berita".
    80|   - Page editor remains no category.
    81|
    82|3. Disable or wire dead controls:
    83|   - Topbar Inserter button focuses canvas/scrolls quick inserter or hide if not needed.
    84|   - List View disabled with title "Belum tersedia" until block tree exists.
    85|   - Remove "Media picker menyusul" copy after feature image picker added.
    86|
    87|### Batch 2B — table block
    88|4. Register TipTap table extensions in wp-block-canvas.tsx:
    89|   - Table.configure({ resizable: true })
    90|   - TableRow
    91|   - TableHeader
    92|   - TableCell
    93|
    94|5. Add table controls:
    95|   - Quick inserter button: insert 3x3 table with header.
    96|   - Inline toolbar button: insert table.
    97|   - If cursor inside table: add row before/after, add col before/after, toggle header row, delete table.
    98|
    99|6. Add CSS/classes for table display:
   100|   - Use prose table styling + border classes via editor CSS wrapper.
   101|   - Ensure saved HTML visible in public content.
   102|
   103|### Batch 2C — image/media insert
   104|7. Create wp-editor media dialog component:
   105|   - frontend/src/components/cms/wp-editor/wp-media-insert-dialog.tsx
   106|   - Tabs:
   107|     - Upload: file input -> adminUploadImage/adminUploadPostMedia if doc id exists
   108|     - Media Library: reuse MediaLibraryBrowser filterType="image"
   109|     - URL: fallback external image URL
   110|   - Fields:
   111|     - alt text
   112|     - caption optional
   113|   - Insert single image:
   114|     - editor.chain().focus().setImage({ src, alt }).run()
   115|     - optional caption v1: insert figure HTML via insertContent.
   116|
   117|8. Wire image insert:
   118|   - WpBlockCanvas owns dialog open state and insert callback.
   119|   - WpSlashInserter receives onInsertImage/onInsertGallery callbacks instead of window.prompt.
   120|   - Inline toolbar gets image button.
   121|
   122|### Batch 2D — gallery insert
   123|9. Add wp-gallery-insert-dialog.tsx:
   124|   - Reuse MediaLibraryBrowser with multi-select if feasible.
   125|   - If MediaLibraryBrowser is single-select only, v1 approach:
   126|     - allow selecting one by one into staged selectedImages[]
   127|     - Upload multiple via input[multiple]
   128|   - Gallery settings:
   129|     - columns: 2/3/4
   130|     - image size: full/medium thumbnail if available
   131|
   132|10. Insert gallery HTML:
   133|   - editor.chain().focus().insertContent(`
   134|     <figure class="wp-block-gallery columns-3">
   135|       <figure class="wp-block-image"><img src="..." alt="..." /></figure>
   136|       ...
   137|     </figure>
   138|   `).run()
   139|
   140|### Batch 2E — sanitizer + validation
   141|11. Update frontend sanitizer allow tags:
   142|   - figure
   143|   - figcaption
   144|   - thead
   145|   - tfoot
   146|   - tr
   147|   - th
   148|   - td
   149|
   150|12. Check backend sanitization if present:
   151|   - Search backend for sanitize/HTMLPurifier/strip_tags/content validation.
   152|   - Add same tags only if backend strips them.
   153|
   154|13. Tests/checks:
   155|   - targeted ESLint wp-editor routes/components.
   156|   - npm run build with Python .next removal workaround.
   157|   - Browser smoke via Playwright/Chrome:
   158|     - open new post WP editor
   159|     - category dropdown changes value
   160|     - insert table -> HTML contains table/tr/td
   161|     - upload/select image -> image appears
   162|     - insert gallery -> figure.wp-block-gallery appears
   163|     - save draft -> no validation error
   164|
   165|
### Batch 2F — make new WP editor the default add/edit UI
14. Switch default add/edit routes to WP editor:
   - `/cms/dashboard/posts/new` → render WP editor
   - `/cms/dashboard/posts/[id]/edit` → render WP editor
   - `/cms/dashboard/pages/new` → render WP editor
   - `/cms/dashboard/pages/[id]/edit` → render WP editor

15. Preserve old editor as fallback, not deleted:
   - Move/copy old route entrypoints to legacy routes, e.g.
     - `/cms/dashboard/posts/new-classic`
     - `/cms/dashboard/posts/[id]/edit-classic`
     - `/cms/dashboard/pages/new-classic`
     - `/cms/dashboard/pages/[id]/edit-classic`
   - Do not modify/delete `post-editor.tsx` or `page-editor.tsx`.

16. Update buttons/links if needed:
   - Dashboard/list "Tambah" and "Edit" should point to default `/new` and `/edit` paths.
   - Add optional "Classic editor" link only where useful.

## Acceptance criteria
   166|
   167|- Post category is Select/dropdown, not text input.
   168|- Table insert works from quick inserter/toolbar.
   169|- Table edit controls work when cursor in table.
   170|- Image insert supports Upload, Media Library, URL.
   171|- Gallery insert supports multiple images and column choice.
   172|- Featured image no longer requires manual path paste.
   173|- New post/page WP editor save state shows dirty/saving/saved/error correctly.
   174|- Default post/page add/edit routes use the new WP editor.
- Existing old post/page editors remain unchanged and remain reachable through classic fallback routes.
   175|- Targeted lint + build pass.
   176|
   177|## Risk notes
   178|
   179|- Media library browser may be single-select only; gallery dialog may need staged multi-select wrapper.
   180|- Unsaved post/page cannot use tracked adminUploadPostMedia; fallback adminUploadImage/adminUploadAttachment OK, but cleanup tracking only after saved doc exists.
   181|- Backend may sanitize table/gallery tags; verify before final.
   182|
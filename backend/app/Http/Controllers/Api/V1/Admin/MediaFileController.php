<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\BulkFavoriteRequest;
use App\Http\Requests\Api\V1\Admin\BulkRenameRequest;
use App\Http\Requests\Api\V1\Admin\BulkRestoreRequest;
use App\Http\Requests\Api\V1\Admin\BulkTrashRequest;
use App\Http\Requests\Api\V1\Admin\RenameMediaFileRequest;
use App\Http\Requests\Api\V1\Admin\ReplaceMediaFileRequest;
use App\Http\Requests\Api\V1\Admin\UpdateMediaFileRequest;
use App\Http\Resources\Api\V1\Admin\MediaFileResource;
use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Support\LikePattern;
use App\Support\Media\MediaUsageResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class MediaFileController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $query = MediaFile::with('uploader:id,name');

        $type = $request->query('type');
        if ($type === 'file') {
            // Non-image, non-video files (documents, archives, audio, etc.) — used by the editor's Perpustakaan tab
            $query->whereNot(fn ($q) => $q->where('mime_type', 'like', 'image/%')
                ->orWhere('mime_type', 'like', 'video/%'));
        } elseif ($type) {
            $query->where('mime_type', 'like', match ($type) {
                'image' => 'image/%',
                'video' => 'video/%',
                'pdf' => 'application/pdf',
                'document' => 'application/%',
                default => LikePattern::contains((string) $type),
            });
        }

        $search = $request->query('search');
        if ($search) {
            $query->where('original_name', 'like', LikePattern::contains((string) $search));
        }

        $perPage = min($request->query('per_page', 24), 100);
        $files = $query->latest()->paginate($perPage);

        return MediaFileResource::collection($files);
    }

    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'file' => [
                'required',
                'file',
                'max:51200',
                'mimes:jpg,jpeg,png,gif,webp,mp4,mpeg,avi,mov,pdf,doc,docx,xls,xlsx,ppt,pptx,zip,rar,7z,txt,csv,mp3,ogg,wav',
                // Defense-in-depth: cross-check the real MIME detected from file
                // content, not just the client extension. SVG is intentionally
                // excluded — SVG can carry <script> and would be served inline.
                // Polyglot files whose actual content-type isn't in this set are
                // rejected even if their extension is allowed.
                'mimetypes:image/jpeg,image/png,image/gif,image/webp,video/mp4,video/mpeg,video/x-msvideo,video/quicktime,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/zip,application/x-rar-compressed,application/x-7z-compressed,text/plain,text/csv,audio/mpeg,audio/ogg,audio/wav',
            ],
            'alt_text' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:1000'],
            'sync_to_gallery' => ['nullable', 'boolean'],
            'gallery_title' => ['nullable', 'string', 'max:255'],
        ]);

        /** @var UploadedFile $file */
        $file = $request->file('file');

        // Hardcode 'public' (which respects PUBLIC_DISK_ROOT) rather than
        // falling back to 'local' if FILESYSTEM_DISK is unset. A 'local'
        // fallback would write uploads to a non-web-served directory while
        // the returned /storage/{path} URL 404s — silent breakage on cPanel.
        $disk = config('filesystems.default', 'public');
        $subdir = Str::random(8);
        $directory = "media/{$subdir}/".date('Y/m');
        $path = $file->store($directory, $disk);

        $syncToGallery = $request->boolean('sync_to_gallery');

        $result = DB::transaction(function () use ($file, $disk, $path, $request, $syncToGallery) {
            $mediaFile = MediaFile::create([
                'filename' => basename($path),
                'original_name' => $file->getClientOriginalName(),
                'mime_type' => $file->getMimeType(),
                'size' => $file->getSize(),
                'disk' => $disk,
                'path' => $path,
                'uploaded_by' => $request->user()->id,
                'alt_text' => $request->input('alt_text'),
                'description' => $request->input('description'),
            ]);

            if ($syncToGallery) {
                $mimeType = $file->getMimeType();
                $mediaType = str_starts_with($mimeType, 'video/') ? 'video_upload' : 'image';
                $galleryTitle = $request->input('gallery_title') ?: $file->getClientOriginalName();

                GalleryItem::create([
                    'title' => $galleryTitle,
                    'media_type' => $mediaType,
                    'is_active' => true,
                    'is_featured' => false,
                    'published_at' => now(),
                    'sort_order' => 0,
                    'media_file_id' => $mediaFile->id,
                ]);
            }

            return $mediaFile;
        });

        return response()->json($result->load('uploader:id,name'), Response::HTTP_CREATED);
    }

    public function show(MediaFile $mediaFile): JsonResponse
    {
        return response()->json($mediaFile->load('uploader:id,name'));
    }

    public function usage(MediaFile $mediaFile): JsonResponse
    {
        $resolver = app(MediaUsageResolver::class);
        $mediaFile->load(['collections', 'uploader:id,name']);

        // Scope the query at the DB layer so memory scales with the number
        // of referencing posts, not the total post count. whereJsonContains
        // works on MySQL/MariaDB/Postgres but returns no rows on SQLite, so
        // fall back to a LIKE match there (tests run on SQLite).
        $posts = $resolver->referencingPosts($mediaFile->id)
            ->map(fn ($post) => ['id' => $post->id, 'title' => $post->title, 'post_type' => $post->post_type]);

        // Get pages using this file (subset of posts filtered by type)
        $pages = $posts->filter(fn ($post) => ($post['post_type'] ?? '') === 'page');
        $collections = $mediaFile->collections->map(fn ($col) => ['id' => $col->id, 'name' => $col->name]);

        $totalReferences = $posts->count() + $collections->count();

        return response()->json([
            'file' => $mediaFile,
            'usage' => [
                'posts' => $posts->values(),
                'pages' => $pages->values(),
                'collections' => $collections,
            ],
            'total_references' => $totalReferences,
            'safe_to_delete' => $resolver->isSafeToDelete($mediaFile),
        ]);
    }

    public function update(UpdateMediaFileRequest $request, MediaFile $mediaFile): JsonResponse
    {
        Gate::authorize('update', $mediaFile);

        $mediaFile->update($request->validated());

        return response()->json($mediaFile->load('uploader:id,name'));
    }

    public function destroy(MediaFile $mediaFile): JsonResponse
    {
        $this->authorize('delete', $mediaFile);

        $resolver = app(MediaUsageResolver::class);
        if (! $resolver->isSafeToDelete($mediaFile)) {
            return response()->json([
                'message' => 'Cannot delete a media file that is still referenced by posts or collections.',
                'safe_to_delete' => false,
                'total_references' => $resolver->totalReferences($mediaFile),
            ], 422);
        }

        DB::transaction(function () use ($mediaFile) {
            if (Storage::disk($mediaFile->disk)->exists($mediaFile->path)) {
                Storage::disk($mediaFile->disk)->delete($mediaFile->path);
            }
            $mediaFile->delete();
        });

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    public function bulkDelete(Request $request): JsonResponse
    {
        $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
        ]);

        $this->authorize('bulkDelete', MediaFile::class);

        $resolver = app(MediaUsageResolver::class);
        $files = MediaFile::whereIn('id', $request->input('ids'))->get();

        foreach ($files as $file) {
            // Defense-in-depth: per-file delete check. The bulkDelete ability
            // above already restricts to admin_it, but the per-file gate is
            // the boundary that protects cross-user files if the ability is
            // ever relaxed. Must be `delete`, not `restore` (historical typo).
            Gate::authorize('delete', $file);
        }

        $protected = $files->filter(fn ($file) => ! $resolver->isSafeToDelete($file));
        $deletable = $files->reject(fn ($file) => ! $resolver->isSafeToDelete($file));

        DB::transaction(function () use ($deletable) {
            foreach ($deletable as $file) {
                if (Storage::disk($file->disk)->exists($file->path)) {
                    Storage::disk($file->disk)->delete($file->path);
                }
                $file->delete();
            }
        });

        return response()->json([
            'deleted' => $deletable->count(),
            'protected' => $protected->pluck('id')->values(),
        ]);
    }

    public function stats(): JsonResponse
    {
        $stats = MediaFile::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(size) as total_size,
                COUNT(CASE WHEN mime_type LIKE 'image/%' THEN 1 END) as images,
                COUNT(CASE WHEN mime_type LIKE 'video/%' THEN 1 END) as videos,
                COUNT(CASE WHEN mime_type = 'application/pdf' THEN 1 END) as pdfs,
                COUNT(CASE WHEN mime_type NOT LIKE 'image/%' AND mime_type NOT LIKE 'video/%' AND mime_type != 'application/pdf' THEN 1 END) as documents
            ")
            ->first();

        $trashStats = MediaFile::onlyTrashed()
            ->selectRaw('
                COUNT(*) as trash_count,
                COUNT(CASE WHEN trash_expires_at <= ? THEN 1 END) as expiring_soon
            ', [now()->addDays(7)])
            ->first();

        return response()->json(array_merge($stats->toArray(), $trashStats->toArray()));
    }

    public function trash(MediaFile $mediaFile): JsonResponse
    {
        Gate::authorize('trash', $mediaFile);

        $resolver = app(MediaUsageResolver::class);
        if ($resolver->isUsed($mediaFile)) {
            return response()->json([
                'message' => 'Cannot trash a media file that is still referenced by posts or collections.',
                'safe_to_delete' => false,
                'total_references' => $resolver->totalReferences($mediaFile),
            ], 422);
        }

        $mediaFile->update([
            'deleted_at' => now(),
            'trash_expires_at' => now()->addDays(30),
        ]);

        return response()->json($mediaFile->fresh());
    }

    public function restore(MediaFile $mediaFile): JsonResponse
    {
        Gate::authorize('restore', $mediaFile);

        $mediaFile->update([
            'deleted_at' => null,
            'trash_expires_at' => null,
        ]);

        return response()->json($mediaFile->fresh()->load('uploader:id,name'));
    }

    public function bulkRestore(BulkRestoreRequest $request): JsonResponse
    {
        $files = MediaFile::onlyTrashed()
            ->whereIn('id', $request->input('ids'))
            ->get();

        foreach ($files as $file) {
            Gate::authorize('restore', $file);
        }

        DB::transaction(function () use ($files) {
            foreach ($files as $file) {
                $file->update([
                    'deleted_at' => null,
                    'trash_expires_at' => null,
                ]);
            }
        });

        return response()->json([
            'message' => 'Files restored',
            'restored' => $files->count(),
        ]);
    }

    public function getTrash(Request $request): AnonymousResourceCollection
    {
        $query = MediaFile::onlyTrashed()->with('uploader:id,name');

        // Apply same filters as index()
        $type = $request->query('type');
        if ($type === 'file') {
            $query->whereNot(fn ($q) => $q->where('mime_type', 'like', 'image/%')
                ->orWhere('mime_type', 'like', 'video/%'));
        } elseif ($type) {
            $query->where('mime_type', 'like', match ($type) {
                'image' => 'image/%',
                'video' => 'video/%',
                'pdf' => 'application/pdf',
                'document' => 'application/%',
                default => LikePattern::contains((string) $type),
            });
        }

        $search = $request->query('search');
        if ($search) {
            $query->where('original_name', 'like', LikePattern::contains((string) $search));
        }

        $perPage = min($request->query('per_page', 24), 100);
        $files = $query->latest('deleted_at')->paginate($perPage);

        return MediaFileResource::collection($files);
    }

    public function emptyTrash(): JsonResponse
    {
        Gate::authorize('bulkDelete', MediaFile::class);

        $expiredFiles = MediaFile::onlyTrashed()
            ->where('trash_expires_at', '<', now())
            ->get();

        $resolver = app(MediaUsageResolver::class);
        $protected = $expiredFiles->filter(fn ($file) => $resolver->isUsed($file));
        $deletable = $expiredFiles->reject(fn ($file) => $resolver->isUsed($file));

        $count = DB::transaction(function () use ($deletable) {
            $deleted = 0;
            foreach ($deletable as $file) {
                if (Storage::disk($file->disk)->exists($file->path)) {
                    Storage::disk($file->disk)->delete($file->path);
                }
                $file->forceDelete();
                $deleted++;
            }

            return $deleted;
        });

        return response()->json([
            'deleted' => $count,
            'protected' => $protected->pluck('id')->values(),
        ]);
    }

    public function bulkFavorite(BulkFavoriteRequest $request): JsonResponse
    {
        // Per-file authorization: staff_humas can only favorite their own
        // uploads; admin_it retains cross-user capability via the update
        // policy (owner-or-admin_it). Without this, the bulk query would
        // mutate any media id supplied by the client.
        $files = MediaFile::whereIn('id', $request->input('ids'))->get();
        $authorized = $files->filter(fn ($file) => Gate::allows('update', $file));

        if ($authorized->isEmpty()) {
            return response()->json(['message' => 'No selected files may be modified by this account.'], 403);
        }

        MediaFile::whereIn('id', $authorized->pluck('id'))
            ->update(['is_favorite' => $request->input('is_favorite')]);

        return response()->json([
            'message' => 'Favorites updated',
            'updated' => $authorized->count(),
        ]);
    }

    public function bulkTrash(BulkTrashRequest $request): JsonResponse
    {
        // Per-file authorization: same owner-or-admin_it boundary as
        // bulkFavorite. Trashing is a soft-delete and must respect ownership.
        $files = MediaFile::whereIn('id', $request->input('ids'))->get();
        $authorized = $files->filter(fn ($file) => Gate::allows('update', $file));

        if ($authorized->isEmpty()) {
            return response()->json(['message' => 'No selected files may be modified by this account.'], 403);
        }

        $resolver = app(MediaUsageResolver::class);
        $protected = $authorized->filter(fn ($file) => $resolver->isUsed($file));
        $trashable = $authorized->reject(fn ($file) => $resolver->isUsed($file));

        MediaFile::whereIn('id', $trashable->pluck('id'))
            ->update([
                'deleted_at' => now(),
                'trash_expires_at' => now()->addDays(30),
            ]);

        return response()->json([
            'message' => 'Files moved to trash',
            'trashed' => $trashable->count(),
            'protected' => $protected->pluck('id')->values(),
        ]);
    }

    public function bulkDownload(Request $request): Response
    {
        $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer', 'exists:media_files,id'],
        ]);

        $files = MediaFile::whereIn('id', $request->input('ids'))->get();

        if ($files->isEmpty()) {
            return response()->json(['message' => 'No files selected.'], 422);
        }

        // Per-file authorization for bulk ZIP export: owner-or-admin_it via
        // the update policy. This is intentionally stricter than single-file
        // download() — bulk export aggregates many files at once and is the
        // higher-risk exfiltration path. See download() for the single-file
        // behavior, which remains broader by design.
        $authorized = $files->filter(fn ($file) => Gate::allows('update', $file));

        if ($authorized->isEmpty()) {
            return response()->json(['message' => 'No selected files may be downloaded by this account.'], 403);
        }

        // Ensure the temp directory exists so ZipArchive::open does not fail
        // purely because the parent dir is missing.
        $tempDir = storage_path('app/temp');
        if (! is_dir($tempDir) && ! @mkdir($tempDir, 0775, true) && ! is_dir($tempDir)) {
            return response()->json(['message' => 'Unable to create temp directory for bulk download.'], 500);
        }

        $zip = new \ZipArchive;
        $zipPath = $tempDir.'/bulk-download-'.time().'-'.bin2hex(random_bytes(4)).'.zip';

        if ($zip->open($zipPath, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
            return response()->json(['message' => 'Unable to create zip archive.'], 500);
        }

        $added = 0;
        foreach ($authorized as $file) {
            $filePath = Storage::disk($file->disk)->path($file->path);
            if (file_exists($filePath)) {
                $zip->addFile($filePath, $file->original_name);
                $added++;
            }
        }
        $zip->close();

        if ($added === 0) {
            // No physical files on disk; remove the empty zip and surface a
            // clear error instead of downloading a 22-byte empty archive.
            @unlink($zipPath);

            return response()->json(['message' => 'Selected files are missing from storage.'], 404);
        }

        return response()->download($zipPath)->deleteFileAfterSend();
    }

    public function rename(RenameMediaFileRequest $request, MediaFile $mediaFile): JsonResponse
    {
        // AUD-19: owner-or-admin_it policy, matching update/trash/bulk paths.
        Gate::authorize('update', $mediaFile);

        $extension = pathinfo($mediaFile->original_name, PATHINFO_EXTENSION);
        $newFilename = $request->input('filename');

        if (! str_ends_with($newFilename, ".{$extension}")) {
            $newFilename = "{$newFilename}.{$extension}";
        }

        $mediaFile->update(['original_name' => $newFilename]);

        return response()->json([
            'message' => 'File renamed',
            'file' => $mediaFile->fresh()->load('uploader:id,name'),
        ]);
    }

    public function replace(ReplaceMediaFileRequest $request, MediaFile $mediaFile): JsonResponse
    {
        // AUD-19: owner-or-admin_it policy; replace destroys the original file.
        Gate::authorize('update', $mediaFile);

        $file = $request->file('file');
        $keepMetadata = $request->boolean('keep_metadata', true);

        $disk = $mediaFile->disk;
        $directory = 'media/'.date('Y/m');

        $updateData = [
            'size' => $file->getSize(),
            'mime_type' => $file->getMimeType(),
        ];

        if (! $keepMetadata) {
            $updateData['alt_text'] = null;
            $updateData['description'] = null;
        }

        // Wrap the swap in a transaction. Store the new file, commit the DB
        // update, and only then delete the original. If the update throws,
        // the transaction rolls back and the original file survives.
        // Use getOriginal('path') so the delete targets the persisted value,
        // not an in-memory attribute that may already be the new path.
        // See laravel-review-anti-slop-bugs.md pattern #2.
        DB::transaction(function () use ($mediaFile, $file, $disk, $directory, $updateData): void {
            $newPath = $file->store($directory, $disk);
            $oldPath = $mediaFile->getOriginal('path');

            $updateData['path'] = $newPath;
            $mediaFile->update($updateData);

            if ($oldPath && $oldPath !== $newPath) {
                Storage::disk($disk)->delete($oldPath);
            }
        });

        return response()->json([
            'message' => 'File replaced',
            'file' => $mediaFile->fresh()->load('uploader:id,name'),
        ]);
    }

    public function download(MediaFile $mediaFile): Response
    {
        // INTENTIONAL PRODUCT BEHAVIOR — do not narrow without a separate
        // product/security decision. Single-file download is open to any
        // authenticated admin user (the route sits under the admin API and
        // view() returns true). This is broader than bulk ZIP export
        // (bulkDownload), which enforces an owner-or-admin_it boundary via
        // the update policy. Bulk export aggregates many files and is the
        // higher-risk exfiltration path; single-file download is preserved
        // as a broader CMS capability. See MediaFileBulkAuthorizationTest.
        $filePath = Storage::disk($mediaFile->disk)->path($mediaFile->path);

        if (! is_file($filePath)) {
            return response()->json(['message' => 'File is missing from storage.'], Response::HTTP_NOT_FOUND);
        }

        return response()->download($filePath, $mediaFile->original_name);
    }

    public function bulkRename(BulkRenameRequest $request): JsonResponse
    {
        $files = MediaFile::whereIn('id', $request->input('ids'))->get();
        $mode = $request->input('mode');
        $replaceMaxLen = 255;
        $results = [];

        foreach ($files as $index => $file) {
            Gate::authorize('update', $file);
            $extension = pathinfo($file->original_name, PATHINFO_EXTENSION);
            $basename = pathinfo($file->original_name, PATHINFO_FILENAME);

            if ($mode === 'pattern') {
                $pattern = $request->input('pattern');
                $newName = str_replace(
                    ['{name}', '{counter}', '{date}'],
                    [$basename, str_pad($index + 1, 3, '0', STR_PAD_LEFT), date('Y-m-d')],
                    $pattern
                );
            } else {
                $find = $request->input('find');
                $replace = $request->input('replace');
                $newName = str_replace($find, $replace, $basename);
            }

            $newName = "{$newName}.{$extension}";

            // Sanitize — allow only word chars, dash, underscore, dot, space, and limited length
            if (! preg_match('/^[\w\-. ]+$/', $newName) || strlen($newName) > $replaceMaxLen) {
                throw new \InvalidArgumentException("Invalid filename generated for file {$file->id}");
            }

            $file->update(['original_name' => $newName]);

            $results[] = [
                'id' => $file->id,
                'old_name' => $file->getOriginal('original_name'),
                'new_name' => $newName,
            ];
        }

        return response()->json([
            'message' => 'Files renamed',
            'results' => $results,
        ]);
    }
}

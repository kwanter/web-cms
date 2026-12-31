<?php

declare(strict_types=1);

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
use App\Http\Resources\Api\V1\Admin\MediaFileStatsResource;
use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Models\Post;
use App\Services\Media\Actions\MediaReplaceAction;
use App\Services\Media\Actions\MediaTrashAction;
use App\Services\Media\Actions\MediaUploadAction;
use App\Services\Media\MediaFileService;
use App\Support\AllowedUploads;
use App\Support\Media\MediaUsageResolver;
use App\Support\Media\PdfPublicationAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\Response;

class MediaFileController extends Controller
{
    public function __construct(
        private readonly MediaFileService $service,
        private readonly MediaUsageResolver $usageResolver,
        private readonly MediaUploadAction $uploadAction,
        private readonly MediaReplaceAction $replaceAction,
        private readonly MediaTrashAction $trashAction,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $query = MediaFile::with('uploader:id,name');
        $this->service->applyFilters($request, $query);

        return MediaFileResource::collection($query->latest()->paginate(min($request->query('per_page', 24), 100)));
    }

    public function store(Request $request): JsonResponse
    {
        // Defense-in-depth: cross-check real MIME from content; SVG excluded (XSS via <script>).
        $request->validate([
            'file' => [
                'required',
                'file',
                'max:'.AllowedUploads::MAX_MEDIA_UPLOAD_KB,
                ...AllowedUploads::rules('library'),
            ],
            'alt_text' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:1000'],
            'sync_to_gallery' => ['nullable', 'boolean'],
            'gallery_title' => ['nullable', 'string', 'max:255'],
        ]);

        $result = $this->uploadAction->execute($request->file('file'), [
            'alt_text' => $request->input('alt_text'),
            'description' => $request->input('description'),
            'sync_to_gallery' => $request->boolean('sync_to_gallery'),
            'gallery_title' => $request->input('gallery_title'),
        ], $request->user()->id);

        return MediaFileResource::make($result)
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(MediaFile $mediaFile): MediaFileResource
    {
        return MediaFileResource::make($mediaFile->load('uploader:id,name'));
    }

    public function usage(MediaFile $mediaFile): JsonResponse
    {
        return response()->json($this->service->usageData($mediaFile));
    }

    public function update(UpdateMediaFileRequest $request, MediaFile $mediaFile): JsonResponse
    {
        Gate::authorize('update', $mediaFile);
        $mediaFile->update($request->validated());

        return MediaFileResource::make($mediaFile->load('uploader:id,name'))->response();
    }

    public function destroy(MediaFile $mediaFile): JsonResponse
    {
        $this->authorize('delete', $mediaFile);
        if (! $this->usageResolver->isSafeToDelete($mediaFile)) {
            return response()->json(['message' => 'Cannot delete a media file that is still referenced by posts or collections.', 'safe_to_delete' => false, 'total_references' => $this->usageResolver->totalReferences($mediaFile)], 422);
        }
        $this->service->destroy($mediaFile);

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }

    public function bulkDelete(Request $request): JsonResponse
    {
        $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer']]);
        $this->authorize('bulkDelete', MediaFile::class);
        $files = MediaFile::whereIn('id', $request->input('ids'))->get();
        // Defense-in-depth per-file check: protects cross-user files if bulkDelete
        // is ever relaxed. Must be `delete` not `restore`.
        foreach ($files as $file) {
            Gate::authorize('delete', $file);
        }
        $result = $this->service->bulkDelete($files);

        return response()->json(['deleted' => $result['deleted'], 'protected' => $result['protected']->pluck('id')->values()]);
    }

    public function bulkForceDelete(Request $request): JsonResponse
    {
        $request->validate(['ids' => ['required', 'array', 'min:1'], 'ids.*' => ['integer']]);
        Gate::authorize('bulkDelete', MediaFile::class);

        // No `exists` rule and no expiry predicate on purpose: ids already
        // hard-deleted by a gallery purge in the same request are ignored, and
        // legacy rows carry a NULL trash_expires_at.
        $files = MediaFile::onlyTrashed()->whereIn('id', $request->input('ids'))->get();

        $result = $this->service->forceDeleteTrashed($files);

        return response()->json(['deleted' => $result['deleted'], 'protected' => $result['protected']->pluck('id')->values()]);
    }

    public function stats(): MediaFileStatsResource
    {
        return MediaFileStatsResource::make(collect($this->service->stats()));
    }

    public function trash(MediaFile $mediaFile): JsonResponse
    {
        Gate::authorize('trash', $mediaFile);
        foreach ($mediaFile->galleryItems()->get() as $galleryItem) {
            Gate::authorize('trash', $galleryItem);
        }
        if ($this->usageResolver->isUsed($mediaFile)) {
            return response()->json(['message' => 'Cannot trash a media file that is still referenced by posts or collections.', 'safe_to_delete' => false, 'total_references' => $this->usageResolver->totalReferences($mediaFile)], 422);
        }

        return response()->json($this->trashAction->trash($mediaFile));
    }

    public function restore(MediaFile $mediaFile): JsonResponse
    {
        Gate::authorize('restore', $mediaFile);

        return response()->json($this->trashAction->restore($mediaFile));
    }

    public function bulkRestore(BulkRestoreRequest $request): JsonResponse
    {
        $files = MediaFile::onlyTrashed()->whereIn('id', $request->input('ids'))->get();
        foreach ($files as $file) {
            Gate::authorize('restore', $file);
        }

        return response()->json(['message' => 'Files restored', 'restored' => $this->service->bulkRestore($files)]);
    }

    public function getTrash(Request $request): AnonymousResourceCollection
    {
        $query = MediaFile::onlyTrashed()->with('uploader:id,name');
        $this->service->applyFilters($request, $query);

        return MediaFileResource::collection($query->latest('deleted_at')->paginate(min($request->query('per_page', 24), 100)));
    }

    public function emptyTrash(): JsonResponse
    {
        Gate::authorize('bulkDelete', MediaFile::class);
        $result = $this->service->emptyTrash();

        return response()->json(['deleted' => $result['deleted'], 'protected' => $result['protected']->pluck('id')->values()]);
    }

    public function bulkFavorite(BulkFavoriteRequest $request): JsonResponse
    {
        // Per-file auth: staff_humas limited to own uploads; admin_it cross-user.
        $authorized = $this->authorizedFiles($request);
        if ($authorized === null) {
            return response()->json(['message' => 'No selected files may be modified by this account.'], 403);
        }

        return response()->json(['message' => 'Favorites updated', 'updated' => $this->service->bulkFavorite($authorized, (bool) $request->input('is_favorite'))]);
    }

    public function bulkTrash(BulkTrashRequest $request): JsonResponse
    {
        // Per-file auth: same owner-or-admin_it boundary as bulkFavorite, plus
        // GalleryItemPolicy::trash when a file is linked to live gallery items.
        $authorized = $this->authorizedFiles($request);
        if ($authorized !== null) {
            $linkedItems = GalleryItem::query()
                ->whereIn('media_file_id', $authorized->pluck('id')->all())
                ->get()
                ->groupBy('media_file_id');
            $authorized = $authorized->filter(
                fn (MediaFile $file): bool => ($linkedItems->get($file->id) ?? collect())
                    ->every(fn (GalleryItem $item): bool => Gate::allows('trash', $item))
            );
        }
        if ($authorized === null || $authorized->isEmpty()) {
            return response()->json(['message' => 'No selected files may be modified by this account.'], 403);
        }
        $result = $this->service->bulkTrash($authorized);

        return response()->json(['message' => 'Files moved to trash', 'trashed' => $result['trashed'], 'protected' => $result['protected']->pluck('id')->values()]);
    }

    public function bulkDownload(Request $request): Response
    {
        $request->validate(['ids' => ['required', 'array', 'min:1', 'max:50'], 'ids.*' => ['integer', 'exists:media_files,id']]);
        $files = MediaFile::whereIn('id', $request->input('ids'))->get();
        if ($files->isEmpty()) {
            return response()->json(['message' => 'No files selected.'], 422);
        }
        // Per-file auth (owner-or-admin_it via update policy): stricter than
        // single-file download() — bulk export is the higher-risk exfiltration
        // path. See MediaFileBulkAuthorizationTest.
        $authorized = $files->filter(fn ($file) => Gate::allows('update', $file));
        if ($authorized->isEmpty()) {
            return response()->json(['message' => 'No selected files may be downloaded by this account.'], 403);
        }
        $result = $this->service->buildBulkZip($authorized);
        if (! $result['ok']) {
            return response()->json(['message' => $result['message']], $result['status']);
        }

        return response()->download($result['path'])->deleteFileAfterSend();
    }

    public function rename(RenameMediaFileRequest $request, MediaFile $mediaFile): JsonResponse
    {
        // AUD-19: owner-or-admin_it policy, matching update/trash/bulk paths.
        Gate::authorize('update', $mediaFile);

        return response()->json(['message' => 'File renamed', 'file' => $this->service->rename($mediaFile, $request->input('filename'))]);
    }

    public function replace(ReplaceMediaFileRequest $request, MediaFile $mediaFile): JsonResponse
    {
        // AUD-19: owner-or-admin_it policy; replace destroys the original file.
        Gate::authorize('update', $mediaFile);

        return response()->json(['message' => 'File replaced', 'file' => $this->replaceAction->execute($mediaFile, $request->file('file'), $request->boolean('keep_metadata', true))]);
    }

    public function resolvePdf(Request $request, PdfPublicationAccess $pdfAccess): JsonResponse
    {
        $segment = '[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*';
        $validated = $request->validate([
            'path' => ['required', 'string', 'max:255', 'regex:~^(?:attachments|media)/(?:'.$segment.'/)*'.$segment.'$~D'],
            'post_type' => ['required', 'string', 'in:post,page'],
            'post_id' => ['required', 'integer', 'min:1'],
        ]);

        $post = Post::query()
            ->whereKey($validated['post_id'])
            ->where('post_type', $validated['post_type'])
            ->firstOrFail();
        Gate::authorize('update', $post);

        $path = $validated['path'];
        if (! $pdfAccess->contentReferencesPath((string) $post->content, $path)) {
            return response()->json(['message' => 'PDF is not referenced by this content.'], Response::HTTP_NOT_FOUND);
        }

        $mediaFile = $this->service->pdfFileAtPath($path);
        if ($mediaFile === null) {
            return response()->json(['message' => 'PDF is missing from storage.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['id' => $mediaFile->id]);
    }

    public function download(MediaFile $mediaFile): Response
    {
        // INTENTIONAL PRODUCT BEHAVIOR: single-file download is open to any
        // authenticated admin (broader than bulkDownload). See MediaFileBulkAuthorizationTest.
        $filePath = $this->service->downloadPath($mediaFile);
        if ($filePath === null) {
            return response()->json(['message' => 'File is missing from storage.'], Response::HTTP_NOT_FOUND);
        }

        $response = response()->download($filePath, $mediaFile->original_name);
        if ($mediaFile->is_pdf) {
            $response->headers->set('Cache-Control', 'private, no-store');
        }

        return $response;
    }

    public function bulkRename(BulkRenameRequest $request): JsonResponse
    {
        $files = MediaFile::whereIn('id', $request->input('ids'))->get();
        foreach ($files as $file) {
            Gate::authorize('update', $file);
        }

        return response()->json(['message' => 'Files renamed', 'results' => $this->service->bulkRename($files, (string) $request->input('mode'), ['pattern' => $request->input('pattern'), 'find' => $request->input('find'), 'replace' => $request->input('replace')])]);
    }

    /** @return Collection<int, MediaFile>|null */
    private function authorizedFiles(Request $request): ?Collection
    {
        $authorized = MediaFile::whereIn('id', $request->input('ids'))->get()
            ->filter(fn ($file) => Gate::allows('update', $file));

        return $authorized->isEmpty() ? null : $authorized;
    }
}

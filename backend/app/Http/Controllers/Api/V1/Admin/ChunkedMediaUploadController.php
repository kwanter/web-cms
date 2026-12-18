<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\MediaFileResource;
use App\Models\MediaFile;
use App\Services\Media\Actions\MediaReplaceAction;
use App\Services\Media\Actions\MediaUploadAction;
use App\Services\Media\ChunkedUploadService;
use App\Support\AllowedUploads;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class ChunkedMediaUploadController extends Controller
{
    public function __construct(
        private readonly ChunkedUploadService $chunkedUploads,
        private readonly MediaUploadAction $uploadAction,
        private readonly MediaReplaceAction $replaceAction,
    ) {}

    public function init(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'filename' => ['required', 'string', 'max:255'],
            'size' => ['required', 'integer', 'min:1', 'max:'.AllowedUploads::MAX_MEDIA_UPLOAD_BYTES],
            'context' => ['required', 'string', 'in:library,gallery,gallery_batch,replace'],
            'replace_media_file_id' => ['nullable', 'integer', 'exists:media_files,id', 'required_if:context,replace'],
        ]);

        $replaceId = isset($validated['replace_media_file_id'])
            ? (int) $validated['replace_media_file_id']
            : null;

        if ($validated['context'] === 'replace' && $replaceId !== null) {
            $mediaFile = MediaFile::query()->findOrFail($replaceId);
            Gate::authorize('update', $mediaFile);
        }

        $session = $this->chunkedUploads->init(
            userId: (int) $request->user()->id,
            filename: (string) $validated['filename'],
            size: (int) $validated['size'],
            context: (string) $validated['context'],
            replaceMediaFileId: $replaceId,
        );

        return response()->json(['data' => $session], Response::HTTP_CREATED);
    }

    public function uploadChunk(Request $request, string $uploadId, int $chunkIndex): JsonResponse
    {
        $request->validate([
            'chunk' => ['required', 'file'],
        ]);

        $result = $this->chunkedUploads->storeChunk(
            uploadId: $uploadId,
            userId: (int) $request->user()->id,
            chunkIndex: $chunkIndex,
            chunk: $request->file('chunk'),
        );

        return response()->json(['data' => $result]);
    }

    public function complete(Request $request, string $uploadId): JsonResponse
    {
        $validated = $request->validate([
            'alt_text' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:1000'],
            'sync_to_gallery' => ['nullable', 'boolean'],
            'gallery_title' => ['nullable', 'string', 'max:255'],
            'keep_metadata' => ['nullable', 'boolean'],
        ]);

        $assembled = $this->chunkedUploads->assemble($uploadId, (int) $request->user()->id);
        $meta = $assembled['meta'];
        $context = (string) $meta['context'];
        $uploadedFile = $assembled['uploaded_file'];

        try {
            Validator::make(
                ['file' => $uploadedFile],
                ['file' => $this->chunkedUploads->validationRulesForContext($context)],
            )->validate();

            if ($context === 'replace') {
                $mediaFile = MediaFile::query()->findOrFail((int) $meta['replace_media_file_id']);
                Gate::authorize('update', $mediaFile);

                $replaced = $this->replaceAction->execute(
                    $mediaFile,
                    $uploadedFile,
                    (bool) ($validated['keep_metadata'] ?? true),
                );

                return response()->json([
                    'message' => 'File replaced',
                    'file' => $replaced,
                ]);
            }

            $mediaFile = $this->uploadAction->execute($uploadedFile, [
                'alt_text' => $validated['alt_text'] ?? null,
                'description' => $validated['description'] ?? null,
                'sync_to_gallery' => (bool) ($validated['sync_to_gallery'] ?? false),
                'gallery_title' => $validated['gallery_title'] ?? null,
            ], (int) $request->user()->id);

            return MediaFileResource::make($mediaFile)
                ->response()
                ->setStatusCode(Response::HTTP_CREATED);
        } catch (Throwable $e) {
            throw $e;
        } finally {
            $this->chunkedUploads->cleanup($uploadId);
        }
    }

    public function abort(Request $request, string $uploadId): JsonResponse
    {
        if (! $this->chunkedUploads->abort($uploadId, (int) $request->user()->id)) {
            return response()->json(['message' => 'Upload session not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(null, Response::HTTP_NO_CONTENT);
    }
}

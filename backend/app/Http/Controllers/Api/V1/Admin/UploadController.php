<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\MediaFileResource;
use App\Services\Media\Actions\MediaUploadAction;
use App\Support\AllowedUploads;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Symfony\Component\HttpFoundation\Response;

class UploadController extends Controller
{
    public function __construct(
        private readonly MediaUploadAction $uploadAction,
    ) {}

    /**
     * Upload an image for inline editor use (no post association needed).
     * Stores file to posts/editor/ and returns a URL the editor can use in <img src>.
     */
    public function uploadImage(Request $request): JsonResponse
    {
        $request->validate([
            'file' => [
                'required',
                'file',
                ...AllowedUploads::rules('image'),
                'max:51200',
            ],
        ]);

        /** @var UploadedFile $file */
        $file = $request->file('file');

        $mediaFile = $this->uploadAction->execute($file, [
            'alt_text' => pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME),
        ], $request->user()->id, 'posts/editor');

        return (new MediaFileResource($mediaFile->load('uploader:id,name')))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Upload a file attachment for inline editor use (PDF, DOCX, XLSX, ZIP, etc.).
     * Stores file to attachments/, records it in MediaFile (so the media
     * library sees it), and returns a URL the editor can use.
     */
    public function uploadAttachment(Request $request): JsonResponse
    {
        $request->validate([
            'file' => [
                'required',
                'file',
                ...AllowedUploads::rules('attachment'),
                'max:51200',
            ],
        ]);

        /** @var UploadedFile $file */
        $file = $request->file('file');

        $mediaFile = $this->uploadAction->execute($file, [], $request->user()->id, 'attachments');

        return response()->json([
            'data' => [
                'url' => '/storage/'.$mediaFile->path,
                'name' => $file->getClientOriginalName(),
                'size' => $file->getSize(),
                'mime_type' => $file->getMimeType(),
            ],
        ], Response::HTTP_CREATED);
    }
}

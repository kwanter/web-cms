<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\MediaFileResource;
use App\Services\Media\MediaFileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Symfony\Component\HttpFoundation\Response;

class UploadController extends Controller
{
    public function __construct(
        private readonly MediaFileService $mediaFileService,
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
                'mimes:jpg,jpeg,png,gif,webp',
                // Cross-check real MIME; SVG intentionally excluded (script risk).
                'mimetypes:image/jpeg,image/png,image/gif,image/webp',
                'max:51200',
            ],
        ]);

        /** @var UploadedFile $file */
        $file = $request->file('file');

        $mediaFile = $this->mediaFileService->store($file, [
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
                'mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,zip,rar,7z,txt,csv,jpg,jpeg,png,gif,webp,mp3,mp4,webm',
                // Cross-check real MIME from content; SVG intentionally excluded.
                'mimetypes:application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/zip,application/x-rar-compressed,application/x-7z-compressed,text/plain,text/csv,image/jpeg,image/png,image/gif,image/webp,audio/mpeg,video/mp4,video/webm',
                'max:51200',
            ],
        ]);

        /** @var UploadedFile $file */
        $file = $request->file('file');

        $mediaFile = $this->mediaFileService->store($file, [], $request->user()->id, 'attachments');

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

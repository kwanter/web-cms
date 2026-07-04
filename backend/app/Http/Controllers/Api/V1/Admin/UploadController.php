<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\MediaFileResource;
use App\Models\MediaFile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Symfony\Component\HttpFoundation\Response;

class UploadController extends Controller
{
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

        $disk = 'public';
        $directory = 'posts/editor';
        $path = $file->store($directory, $disk);

        $mediaFile = MediaFile::create([
            'filename' => basename($path),
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getMimeType(),
            'size' => $file->getSize(),
            'disk' => $disk,
            'path' => $path,
            'uploaded_by' => $request->user()->id,
            'alt_text' => pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME),
        ]);

        return (new MediaFileResource($mediaFile->load('uploader:id,name')))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Upload a file attachment for inline editor use (PDF, DOCX, XLSX, ZIP, etc.).
     * Stores file to attachments/ and returns a URL the editor can use.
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

        $disk = config('filesystems.default', 'public');
        $directory = 'attachments';
        $path = $file->store($directory, $disk);

        $url = "/storage/{$path}";

        return response()->json([
            'data' => [
                'url' => $url,
                'name' => $file->getClientOriginalName(),
                'size' => $file->getSize(),
                'mime_type' => $file->getMimeType(),
            ],
        ], Response::HTTP_CREATED);
    }
}

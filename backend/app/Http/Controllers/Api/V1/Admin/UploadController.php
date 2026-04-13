<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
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
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,gif,webp', 'max:51200'],
        ]);

        /** @var UploadedFile $file */
        $file = $request->file('file');

        $disk = config('filesystems.default', 'public');
        $directory = 'posts/editor';
        $path = $file->store($directory, $disk);

        $url = "/storage/{$path}";

        return response()->json([
            'data' => [
                'url' => $url,
                'alt' => pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME),
            ],
        ], Response::HTTP_CREATED);
    }
}

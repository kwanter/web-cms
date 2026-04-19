<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\UpdateMediaFileRequest;
use App\Http\Resources\Api\V1\Admin\MediaFileResource;
use App\Models\MediaFile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

class MediaFileController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = MediaFile::with('uploader:id,name');

        $type = $request->query('type');
        if ($type) {
            $query->where('mime_type', 'like', match ($type) {
                'image' => 'image/%',
                'video' => 'video/%',
                'pdf' => 'application/pdf',
                'document' => 'application/%',
                default => "%{$type}%",
            });
        }

        $search = $request->query('search');
        if ($search) {
            $query->where('original_name', 'like', "%{$search}%");
        }

        $perPage = min($request->query('per_page', 24), 100);
        $files = $query->latest()->paginate($perPage);

        return response()->json($files);
    }

    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'max:51200'],
        ]);

        /** @var UploadedFile $file */
        $file = $request->file('file');

        $disk = config('filesystems.default', 'local');
        $directory = 'media/' . date('Y/m');
        $path = $file->store($directory, $disk);

        $mediaFile = MediaFile::create([
            'filename' => basename($path),
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getMimeType(),
            'size' => $file->getSize(),
            'disk' => $disk,
            'path' => $path,
            'uploaded_by' => auth()->id(),
        ]);

        return response()->json($mediaFile->load('uploader:id,name'), Response::HTTP_CREATED);
    }

    public function show(MediaFile $mediaFile): JsonResponse
    {
        return response()->json($mediaFile->load('uploader:id,name'));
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

        $files = MediaFile::whereIn('id', $request->input('ids'))->get();

        DB::transaction(function () use ($files) {
            foreach ($files as $file) {
                if (Storage::disk($file->disk)->exists($file->path)) {
                    Storage::disk($file->disk)->delete($file->path);
                }
                $file->delete();
            }
        });

        return response()->json([
            'deleted' => $files->count(),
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

        return response()->json($stats);
    }
}

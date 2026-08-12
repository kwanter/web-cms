<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Post;
use App\Models\PostMedia;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;

/**
 * Single place for the PostMedia lifecycle: file uploads (single, batch, and
 * inline attachment) and orphan cleanup after content edits. Consolidates the
 * store → mime-sniff → sort_order → PostMedia::create flow previously
 * copy-pasted across PostController and PageController.
 */
class PostMediaService
{
    public function __construct(private PostMediaCleanupService $cleanup) {}

    /**
     * Store a single uploaded file as a PostMedia record.
     *
     * @param  array<string, mixed>  $meta  keys: title, caption, alt_text
     */
    public function storeMedia(Post $post, UploadedFile $file, string $directory, string $mediaType, array $meta = []): PostMedia
    {
        $disk = config('filesystems.default', 'public');
        $path = $file->store($directory, $disk);
        $maxSortOrder = $post->media()->max('sort_order') ?? 0;

        return PostMedia::query()->create([
            'post_id' => $post->id,
            'media_type' => $mediaType,
            'title' => $meta['title'] ?? $file->getClientOriginalName(),
            'original_name' => $file->getClientOriginalName(),
            'file_path' => $path,
            'disk' => $disk,
            'caption' => $meta['caption'] ?? null,
            'alt_text' => $meta['alt_text'] ?? null,
            'mime_type' => $file->getMimeType() ?: 'application/octet-stream',
            'size' => $file->getSize(),
            'sort_order' => $maxSortOrder + 1,
        ]);
    }

    /**
     * Store a batch of uploaded files as PostMedia records (media_type derived
     * from real MIME: video/* → video, else image).
     *
     * @param  array<int, UploadedFile>  $files
     * @param  array<string, mixed>  $meta  keys: title, titles (per-index), caption, alt_text
     * @return array<int, PostMedia>
     */
    public function storeMediaBatch(Post $post, array $files, string $directory, array $meta = []): array
    {
        $disk = config('filesystems.default', 'public');
        $maxSortOrder = $post->media()->max('sort_order') ?? 0;
        $items = [];

        foreach ($files as $index => $file) {
            /** @var UploadedFile $file */
            $mimeType = $file->getMimeType() ?: 'application/octet-stream';
            $mediaType = Str::startsWith($mimeType, 'video/') ? 'video' : 'image';
            $path = $file->store($directory, $disk);

            $items[] = PostMedia::query()->create([
                'post_id' => $post->id,
                'media_type' => $mediaType,
                'title' => $meta['titles'][$index] ?? $meta['title'] ?? $file->getClientOriginalName(),
                'original_name' => $file->getClientOriginalName(),
                'file_path' => $path,
                'disk' => $disk,
                'caption' => $meta['caption'] ?? null,
                'alt_text' => $meta['alt_text'] ?? null,
                'mime_type' => $mimeType,
                'size' => $file->getSize(),
                'sort_order' => $maxSortOrder + $index + 1,
            ]);
        }

        return $items;
    }

    /**
     * After a content edit, delete PostMedia records whose physical file is no
     * longer referenced by the content HTML. No-op when content did not change.
     */
    public function cleanupOrphanedContentMedia(Post $post, ?string $oldContent): void
    {
        if (! $post->wasChanged('content') || $oldContent === null) {
            return;
        }

        $filePaths = $this->cleanup->extractFilePathsFromContent((string) $post->content);
        foreach ($this->cleanup->findOrphansByFilePaths($post, $filePaths) as $media) {
            $this->cleanup->deleteMediaAndFile($media);
        }
    }
}

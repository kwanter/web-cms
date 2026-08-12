<?php

namespace App\Services;

use App\Models\Post;
use App\Models\PostMedia;
use Illuminate\Support\Facades\Storage;

class PostMediaCleanupService
{
    /**
     * After a content edit, delete PostMedia records whose physical file is no
     * longer referenced by the content HTML. No-op when content did not change.
     *
     * Callers must pass the pre-edit content. Uses wasChanged() (not isDirty()):
     * isDirty() is always false after update() because Eloquent clears dirty
     * state during the write.
     */
    public function cleanupOrphanedContentMedia(Post $post, ?string $oldContent): void
    {
        if (! $post->wasChanged('content') || $oldContent === null) {
            return;
        }

        $filePaths = $this->extractFilePathsFromContent((string) $post->content);
        foreach ($this->findOrphansByFilePaths($post, $filePaths) as $media) {
            $this->deleteMediaAndFile($media);
        }
    }

    /**
     * Extract all `/storage/...` URLs referenced in HTML content.
     *
     * @param  string  $html  Raw HTML content
     * @return array<string> Array of file paths (e.g. ["posts/1/media/photo.jpg", "attachments/manual.pdf"])
     */
    public function extractFilePathsFromContent(string $html): array
    {
        $urls = [];

        // Match <img src="/storage/..."> and <a href="/storage/...">
        // Capture the path after "/storage/"
        if (preg_match_all('/(?:src|href)=["\']\/storage\/([^"\']+)["\']/i', $html, $matches)) {
            $urls = array_map('urldecode', $matches[1]);
        }

        // Also match bare /storage/ paths that some embed helpers might insert
        // e.g. src="http://localhost/storage/posts/1/media/photo.jpg"
        if (preg_match_all('/(?:src|href)=["\'][^"\']*\/storage\/([^"\']+)["\']/i', $html, $matches)) {
            $urls = array_merge($urls, array_map('urldecode', $matches[1]));
        }

        return array_values(array_unique($urls));
    }

    /**
     * Given an array of storage file paths, return the subset that are NOT
     * linked by any PostMedia record — i.e. truly orphaned.
     *
     * @param  array  $filePaths  File paths from extractFilePathsFromContent()
     * @return array<PostMedia> PostMedia records that are orphans
     */
    public function findOrphansByFilePaths(Post $post, array $filePaths): array
    {
        return $post->media()
            ->whereNotIn('file_path', $filePaths)
            ->get()
            ->all();
    }

    /**
     * Delete a PostMedia record AND its physical file from storage.
     */
    public function deleteMediaAndFile(PostMedia $media): void
    {
        if ($media->file_path && $media->disk) {
            Storage::disk($media->disk)->delete($media->file_path);
        }
        $media->delete();
    }
}

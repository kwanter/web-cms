<?php

declare(strict_types=1);

namespace App\Observers;

use App\Models\Post;
use App\Models\PostPdfReference;
use App\Support\Media\PdfReferenceIndexer;
use Illuminate\Support\Facades\DB;

/**
 * Keeps post_pdf_references in sync with a post body.
 *
 * Rows are written for every saved post regardless of status, so scheduling a
 * future publish needs no second event: access control applies the published
 * scope at read time. Deleting a post removes its rows explicitly: the table has
 * no foreign key, because production posts.id predates this migration.
 */
final class PostPdfReferenceObserver
{
    public function saved(Post $post): void
    {
        if (! $post->wasRecentlyCreated && ! $post->wasChanged('content')) {
            return;
        }

        DB::transaction(function () use ($post): void {
            PostPdfReference::query()->where('post_id', $post->id)->delete();

            foreach (PdfReferenceIndexer::pathsFor($post->content) as $path) {
                PostPdfReference::query()->create([
                    'post_id' => $post->id,
                    'path' => $path,
                ]);
            }
        });
    }

    public function deleted(Post $post): void
    {
        PostPdfReference::query()->where('post_id', $post->id)->delete();
    }
}

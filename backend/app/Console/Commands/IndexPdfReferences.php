<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\Post;
use App\Models\PostPdfReference;
use App\Support\Media\PdfReferenceIndexer;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Backfills post_pdf_references from existing post bodies.
 *
 * Idempotent: each post's rows are replaced inside a transaction, so rerunning
 * it never duplicates a path and never leaves a half-indexed post.
 */
class IndexPdfReferences extends Command
{
    protected $signature = 'media:index-pdf-references';

    protected $description = 'Rebuild the post PDF reference index from post content.';

    public function handle(): int
    {
        $indexed = 0;

        Post::query()
            ->select(['id', 'content'])
            ->chunkById(200, function ($posts) use (&$indexed): void {
                foreach ($posts as $post) {
                    DB::transaction(function () use ($post): void {
                        PostPdfReference::query()->where('post_id', $post->id)->delete();

                        foreach (PdfReferenceIndexer::pathsFor($post->content) as $path) {
                            PostPdfReference::query()->create([
                                'post_id' => $post->id,
                                'path' => $path,
                            ]);
                        }
                    });

                    $indexed++;
                }
            });

        $this->info("Indexed PDF references for {$indexed} post(s).");

        return self::SUCCESS;
    }
}

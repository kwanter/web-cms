<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Media\PdfReferenceIndexer;
use Illuminate\Console\Command;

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
        $indexed = PdfReferenceIndexer::rebuildAll();

        $this->info("Indexed PDF references for {$indexed} post(s).");

        return self::SUCCESS;
    }
}

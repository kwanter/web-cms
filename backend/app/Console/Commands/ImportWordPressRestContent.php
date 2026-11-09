<?php

namespace App\Console\Commands;

use App\Enums\ImportRunStatus;
use App\Support\Imports\WordPressRestImporter;
use Illuminate\Console\Command;

class ImportWordPressRestContent extends Command
{
    protected $signature = 'wordpress:import-rest
        {baseUrl=https://www.pn-tanahgrogot.go.id : WordPress site base URL}
        {--dry-run : Fetch and count without writing posts/media}
        {--limit= : Maximum number of posts to process}
        {--page=1 : Starting WordPress REST page}
        {--force : Re-import unchanged posts}
        {--no-media : Do not download/rewrite media}
        {--no-pages : Skip WordPress pages, only import posts}
        {--only-type= : Limit to one type: post or page}
        {--sleep-ms=200 : Delay between pages in milliseconds}';

    protected $description = 'Import WordPress posts, pages, and media from a live WordPress REST API.';

    public function handle(WordPressRestImporter $importer): int
    {
        if (! config('services.wordpress.import_enabled')) {
            $this->error('WordPress import is disabled (WORDPRESS_IMPORT_ENABLED=false).');

            return self::FAILURE;
        }
        $run = $importer->import((string) $this->argument('baseUrl'), [
            'dry_run' => (bool) $this->option('dry-run'),
            'limit' => $this->option('limit') !== null ? (int) $this->option('limit') : null,
            'page' => (int) $this->option('page'),
            'force' => (bool) $this->option('force'),
            'no_media' => (bool) $this->option('no-media'),
            'with_pages' => ! (bool) $this->option('no-pages'),
            'only_type' => (string) ($this->option('only-type') ?? ''),
            'sleep_ms' => (int) $this->option('sleep-ms'),
        ]);

        $this->info("WordPress REST import completed with status {$run->status->value}.");
        $this->line("Imported: {$run->imported_count}, skipped: {$run->skipped_count}, failed: {$run->failed_count}");

        return in_array($run->status, [ImportRunStatus::Success, ImportRunStatus::Partial], true) ? self::SUCCESS : self::FAILURE;
    }
}

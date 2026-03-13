<?php

namespace App\Console\Commands;

use App\Support\Imports\WordPressImporter;
use Illuminate\Console\Command;

class ImportWordPressContent extends Command
{
    protected $signature = 'wordpress:import {source : Absolute file path or URL to a WordPress XML export}';

    protected $description = 'Import posts, pages, menus, and media mappings from a WordPress export.';

    public function handle(WordPressImporter $importer): int
    {
        $run = $importer->import((string) $this->argument('source'));

        $this->info("WordPress import completed with status {$run->status}.");
        $this->line("Imported: {$run->imported_count}, skipped: {$run->skipped_count}, failed: {$run->failed_count}");

        return $run->status === 'success' ? self::SUCCESS : self::FAILURE;
    }
}

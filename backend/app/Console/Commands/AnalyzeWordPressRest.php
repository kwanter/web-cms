<?php

namespace App\Console\Commands;

use App\Support\Imports\WordPressRestImporter;
use Illuminate\Console\Command;

class AnalyzeWordPressRest extends Command
{
    protected $signature = 'wordpress:analyze-rest {baseUrl=https://www.pn-tanahgrogot.go.id : WordPress site base URL}';

    protected $description = 'Analyze a live WordPress REST API before importing posts and media.';

    public function handle(WordPressRestImporter $importer): int
    {
        $analysis = $importer->analyze((string) $this->argument('baseUrl'));

        $this->info('WordPress REST analysis');
        $this->line('Base URL: '.$analysis['base_url']);
        $this->line('Posts: '.$analysis['total_posts'].' across '.$analysis['total_post_pages'].' pages');
        $this->line('Media: '.$analysis['total_media']);

        $this->newLine();
        $this->line('Categories:');
        $this->table(['ID', 'Slug', 'Name', 'Count', 'Mapped To'], $analysis['categories']);

        $this->newLine();
        $this->line('Sample posts:');
        $this->table(['ID', 'Slug', 'Title', 'Embedded Media', 'Featured Media'], $analysis['sample_posts']);

        return self::SUCCESS;
    }
}

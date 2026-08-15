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
        if (! config('services.wordpress.import_enabled')) {
            $this->error('WordPress import is disabled (WORDPRESS_IMPORT_ENABLED=false).');

            return self::FAILURE;
        }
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
        $this->table(
            ['ID', 'Slug', 'Title', 'Embedded Media', 'Featured Media'],
            collect($analysis['sample_posts'])->map(fn (array $post): array => [
                'id' => $post['id'] ?? null,
                'slug' => $post['slug'] ?? '',
                'title' => $post['title'] ?? '',
                'embedded_media_count' => $post['embedded_media_count'] ?? 0,
                'has_featured_media' => $post['has_featured_media'] ?? false,
            ])->all()
        );

        return self::SUCCESS;
    }
}

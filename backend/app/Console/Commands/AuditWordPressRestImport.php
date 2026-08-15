<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Imports\ImportAudit;
use Illuminate\Console\Command;

class AuditWordPressRestImport extends Command
{
    protected $signature = 'wordpress:audit-rest-import
        {baseUrl=https://www.pn-tanahgrogot.go.id : WordPress site base URL whose uploads remain in scope}
        {--manual-followup-url=* : Source-site upload URL to classify as manual follow-up (repeatable)}
        {--show-manual-followup : Include manual follow-up classification in the rendered report}';

    protected $description = 'Read-only audit of imported WordPress REST posts. Reports any remaining source-site /wp-content/uploads/ image URLs, external-host images, non-image upload URLs, and missing MediaFile / media-url mappings. Rehearsal sequence: (1) wordpress:import-rest <base> --only-type=post --no-pages --limit=10 --dry-run, (2) wordpress:import-rest <base> --only-type=post --no-pages --limit=10 --sleep-ms=300, (3) wordpress:audit-rest-import <base>, (4) spot-check public listing and detail pages.';

    public function handle(): int
    {
        if (! config('services.wordpress.import_enabled')) {
            $this->error('WordPress import is disabled (WORDPRESS_IMPORT_ENABLED=false).');

            return self::FAILURE;
        }

        $baseUrl = (string) $this->argument('baseUrl');
        $manualFollowup = (array) $this->option('manual-followup-url');
        $showManualFollowup = (bool) $this->option('show-manual-followup');

        $audit = new ImportAudit($baseUrl, $manualFollowup);
        $report = $audit->run();

        $this->info('WordPress REST import audit');
        $this->line('Source host: '.$report['source_host']);
        $this->line('Imported posts scanned: '.$report['posts_scanned']);
        $this->line('Posts with unresolved in-scope URLs: '.$report['posts_with_unresolved']);
        $this->newLine();

        $this->renderTable('Unresolved in-scope source-site image URLs', ['Post ID', 'Slug', 'Title', 'URL'], $report['unresolved']);
        $this->renderTable('External-host image URLs (not failure)', ['Post ID', 'Slug', 'Title', 'URL'], $report['external_host']);
        $this->renderTable('Non-image source-site uploads (not failure)', ['Post ID', 'Slug', 'Title', 'URL'], $report['non_image_uploads']);

        if ($showManualFollowup || $report['manual_followup'] !== []) {
            $this->renderTable('Manual follow-up URLs', ['Post ID', 'Slug', 'Title', 'URL'], $report['manual_followup']);
        }

        $this->renderTable('Localized images with missing MediaFile row', ['Post ID', 'Slug', 'Title', 'Media ID', 'File Path'], $report['missing_media_files']);
        $this->renderTable('Localized images with missing wordpress-rest:media-url mapping', ['Post ID', 'Slug', 'Title', 'Media ID', 'Canonical URL', 'Original URL'], $report['missing_media_url_mappings']);

        if ($report['has_unresolved']) {
            $this->error('Audit failed: unresolved in-scope source-site image URLs remain in imported posts.');

            return self::FAILURE;
        }

        $this->info('Audit passed: no unresolved in-scope source-site image URLs remain in imported posts.');

        return self::SUCCESS;
    }

    /**
     * @param  list<string>  $headers
     * @param  list<array<string, mixed>>  $rows
     */
    private function renderTable(string $title, array $headers, array $rows): void
    {
        $this->newLine();
        $this->line($title.': '.count($rows));
        if ($rows === []) {
            return;
        }
        $tableRows = array_map(function (array $row) use ($headers): array {
            $values = [];
            foreach ($headers as $header) {
                $values[] = (string) ($row[strtolower(str_replace(' ', '_', $header))] ?? '');
            }

            return $values;
        }, $rows);

        $this->table($headers, $tableRows);
    }
}

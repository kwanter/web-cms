<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Media\PdfMigrationService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * Inventory legacy PDF bytes. Mutation is opt-in and operator-gated.
 *
 * T00/T14 host evidence and a separately approved migration window remain
 * prerequisites for production use; this command does not connect to hosts.
 */
final class MigrateLegacyPdfs extends Command
{
    protected $signature = 'media:migrate-legacy-pdfs
        {--dry-run : Inventory only (the default); do not write files or a journal}
        {--apply : Copy verified PDFs to private storage and remove public copies}
        {--deny-gate-verified : Operator attests the T00 storage-wide denial is active and proven}
        {--operator-approved : Operator attests this specific migration is approved}
        {--web-root=* : Additional physical web roots or aliases found during T00 inventory}
        {--include-path=* : Limit this run to these relative path prefixes (rehearsal scoping)}';

    protected $description = 'Inventory legacy PDF files and optionally migrate them to private storage';

    public function handle(PdfMigrationService $migration): int
    {
        $apply = (bool) $this->option('apply');
        if ($apply && (bool) $this->option('dry-run')) {
            $this->error('--apply and --dry-run cannot be used together.');

            return self::FAILURE;
        }

        if ($apply && (! $this->option('deny-gate-verified') || ! $this->option('operator-approved'))) {
            $this->error('--apply requires both --deny-gate-verified and --operator-approved.');

            return self::FAILURE;
        }

        try {
            $inventory = $migration->inventory(
                Storage::disk('public')->path(''),
                Storage::disk('local')->path(''),
                array_values(array_filter($this->option('web-root'), 'is_string')),
                array_values(array_filter($this->option('include-path'), 'is_string')),
            );
            $result = $apply ? $migration->apply($inventory) : $inventory;
            $result['mode'] = $apply ? 'apply' : 'dry-run';
            foreach (explode("\n", (string) json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)) as $line) {
                $this->line($line);
            }

            if ($apply) {
                return ($result['ok'] ?? false) ? self::SUCCESS : self::FAILURE;
            }

            return ($result['blockers'] ?? []) === [] ? self::SUCCESS : self::FAILURE;
        } catch (Throwable $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }
    }
}

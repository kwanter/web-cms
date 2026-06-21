<?php

namespace App\Jobs;

use App\Support\Imports\WordPressRestImporter;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Cache;

class ImportWordPressMedia implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $timeout = 1800;

    public int $tries = 1;

    public function __construct(
        public string $baseUrl,
        public ?int $limit = null,
        public bool $force = false,
    ) {
        $this->onQueue('imports');
    }

    public function handle(WordPressRestImporter $importer): void
    {
        $lock = Cache::lock('wordpress-media-import', 1800);

        if (! $lock->get()) {
            throw new \RuntimeException('Another WordPress media import is already running.');
        }

        try {
            $importer->import($this->baseUrl, [
                'dry_run' => false,
                'limit' => $this->limit,
                'force' => $this->force,
                'no_media' => false,
                'with_pages' => true,
                'sleep_ms' => 300,
            ]);
        } finally {
            $lock->release();
        }
    }
}

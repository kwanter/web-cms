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

    public int $tries = 3;

    /**
     * Default to posts-only media import. The ticket 03 contract restricts the
     * media queue path to WordPress posts (onlyType='post', withPages=false).
     * Page support stays available through CLI paths, not this queue job.
     */
    public function __construct(
        public string $baseUrl,
        public ?int $page = 1,
        public ?int $limit = null,
        public bool $force = false,
        public string $onlyType = 'post',
        public bool $withPages = false,
    ) {
        $this->onQueue('imports');
    }

    public function handle(WordPressRestImporter $importer): void
    {
        if ($this->onlyType !== 'post' || $this->withPages) {
            throw new \RuntimeException('WordPress media queue imports are limited to posts in this phase.');
        }

        $lock = Cache::lock('wordpress-media-import', 1800);

        if (! $lock->get()) {
            // Lock contention is retryable, not terminal: release with a delay
            // instead of permanently failing the job (tries=3).
            if ($this->attempts() >= $this->tries) {
                throw new \RuntimeException('Another WordPress media import is already running.');
            }
            $this->release(300);

            return;
        }

        try {
            $importer->import($this->baseUrl, [
                'dry_run' => false,
                'page' => $this->page,
                'limit' => $this->limit,
                'force' => $this->force,
                'no_media' => false,
                'with_pages' => $this->withPages,
                'only_type' => $this->onlyType,
                'sleep_ms' => 300,
            ]);
        } finally {
            $lock->release();
        }
    }
}

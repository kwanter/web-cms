<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\Media\ChunkedUploadService;
use Illuminate\Console\Command;

class CleanupChunkedUploadsCommand extends Command
{
    protected $signature = 'media:cleanup-chunked-uploads';

    protected $description = 'Purge expired temporary chunked upload staging directories';

    public function handle(ChunkedUploadService $chunkedUploads): int
    {
        $purged = $chunkedUploads->purgeExpired();

        $this->info("Purged {$purged} expired chunked upload session(s).");

        return self::SUCCESS;
    }
}

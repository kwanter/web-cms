<?php

namespace App\Console\Commands;

use App\Models\Post;
use Illuminate\Console\Command;

class CleanupTempDrafts extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'posts:cleanup-temp';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Delete expired temporary draft posts';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $deleted = Post::query()
            ->where('is_temporary', true)
            ->where('temp_expires_at', '<', now())
            ->delete();

        if ($deleted > 0) {
            $this->info("Deleted {$deleted} expired temporary draft(s).");
        } else {
            $this->info('No expired temporary drafts found.');
        }

        return self::SUCCESS;
    }
}

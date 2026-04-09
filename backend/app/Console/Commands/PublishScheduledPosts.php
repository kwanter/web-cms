<?php

namespace App\Console\Commands;

use App\Models\Post;
use Illuminate\Console\Command;

class PublishScheduledPosts extends Command
{
    protected $signature = 'posts:publish-scheduled';

    protected $description = 'Promote scheduled posts/pages to published status when their published_at time arrives.';

    public function handle(): int
    {
        $duePosts = Post::query()
            ->where('status', 'scheduled')
            ->where('published_at', '<=', now())
            ->get();

        foreach ($duePosts as $post) {
            $post->status = 'published';
            $post->save(); // triggers PostObserver (cache bust + audit)
        }

        $this->info("Published {$duePosts->count()} scheduled posts.");

        return self::SUCCESS;
    }
}

<?php

use App\Models\Setting;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * The public YouTube RSS endpoint (youtube.com/feeds/videos.xml) has been
     * flapping global 404s since early 2026. The sync falls back to it, but
     * the reliable source is the YouTube Data API — which needs a key. The
     * key must stay private: the public chrome/homepage payload exposes only
     * is_public settings.
     */
    public function up(): void
    {
        Setting::query()->firstOrCreate(
            ['key' => 'youtube_api_key'],
            [
                'group' => 'integrations',
                'value' => '',
                'is_public' => false,
            ],
        );
    }

    public function down(): void
    {
        // no-op — removing the row would only re-hide the field; keeping it
        // (empty) is harmless.
    }
};

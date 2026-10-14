<?php

use App\Models\Setting;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * Settings for the SIPP web's own JSON API (api/v1/jadwal-sidang), which
     * becomes the primary sync source when a key is configured; the HTML
     * scrape stays as the fallback. The URL is public; the key never is —
     * is_public=false keeps it out of the chrome/homepage payloads.
     */
    public function up(): void
    {
        Setting::query()->firstOrCreate(
            ['key' => 'sipp_api_url'],
            [
                'group' => 'integrations',
                'value' => 'https://sipp.pn-tanahgrogot.go.id/api/v1/jadwal-sidang',
                'is_public' => true,
            ],
        );

        Setting::query()->firstOrCreate(
            ['key' => 'sipp_api_key'],
            [
                'group' => 'integrations',
                'value' => '',
                'is_public' => false,
            ],
        );
    }

    public function down(): void
    {
        // no-op — removing the URL row would change admin form visibility for
        // no benefit; an empty key keeps the HTML-scrape fallback in charge.
    }
};

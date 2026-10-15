<?php

use App\Models\Setting;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * Separate on/off switches for the two SIPP in-app fetches. They exist so
     * an operator can hand the job to the office-LAN push runner (the hosting
     * cannot reach SIPP): with both off, the scheduled commands and the manual
     * sync buttons stop trying, while the push-import endpoints keep
     * accepting the runner's data.
     */
    public function up(): void
    {
        foreach (['sipp_schedule_sync_enabled', 'sipp_statistics_sync_enabled'] as $key) {
            Setting::query()->firstOrCreate(
                ['key' => $key],
                [
                    'group' => 'integrations',
                    'value' => 'true',
                    'is_public' => false,
                ],
            );
        }
    }

    public function down(): void
    {
        // no-op — an absent row means "enabled", so removing them changes
        // nothing functionally.
    }
};

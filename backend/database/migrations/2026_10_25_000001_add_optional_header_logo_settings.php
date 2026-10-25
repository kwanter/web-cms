<?php

use App\Models\Setting;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['wbk_logo', 'wbbm_logo'] as $key) {
            Setting::query()->firstOrCreate(
                ['key' => $key],
                ['group' => 'general', 'value' => '', 'is_public' => true],
            );
        }
    }

    public function down(): void
    {
        // Preserve operator-supplied assets when rolling back application code.
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['homepage_slider_autoplay' => 'false', 'homepage_slider_interval_ms' => '6000'] as $key => $value) {
            DB::table('settings')->insertOrIgnore([
                'group' => 'homepage_slider',
                'key' => $key,
                'value' => $value,
                'is_public' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        DB::table('settings')->whereIn('key', [
            'homepage_slider_autoplay', 'homepage_slider_interval_ms',
        ])->delete();
    }
};

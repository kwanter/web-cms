<?php

use App\Models\Setting;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * hero_image was only created by the Filament site-settings form when a
     * value happened to be saved, so most databases (including production)
     * never had the row. The admin settings form renders existing rows only,
     * which left the form without a hero image field and pinned the public
     * homepage hero to the static fallback asset. Seed both hero settings
     * idempotently: firstOrCreate never overwrites customized values.
     */
    public function up(): void
    {
        Setting::query()->firstOrCreate(
            ['key' => 'hero_title'],
            [
                'group' => 'general',
                'value' => 'Melayani Transparan, Akuntabel, dan Responsif',
                'is_public' => true,
            ],
        );

        Setting::query()->firstOrCreate(
            ['key' => 'hero_image'],
            [
                'group' => 'general',
                'value' => '/assets/hero-cleaner.jpg',
                'is_public' => true,
            ],
        );
    }

    public function down(): void
    {
        // no-op — see DefaultDataSeeder
    }
};

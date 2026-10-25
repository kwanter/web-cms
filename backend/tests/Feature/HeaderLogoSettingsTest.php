<?php

namespace Tests\Feature;

use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class HeaderLogoSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_optional_header_logos_are_initialized_empty_and_public(): void
    {
        foreach (['wbk_logo', 'wbbm_logo'] as $key) {
            $this->assertDatabaseHas('settings', [
                'key' => $key,
                'group' => 'general',
                'value' => '',
                'is_public' => true,
            ]);
        }
    }

    public function test_header_logo_migration_preserves_supplied_assets_when_rerun(): void
    {
        Setting::query()->updateOrCreate(['key' => 'wbk_logo'], [
            'group' => 'general', 'value' => '/storage/wbk.png', 'is_public' => true,
        ]);

        $migration = require database_path('migrations/2026_10_25_000001_add_optional_header_logo_settings.php');
        $migration->up();

        $this->assertDatabaseHas('settings', ['key' => 'wbk_logo', 'value' => '/storage/wbk.png']);
        $this->assertSame(1, Setting::query()->where('key', 'wbk_logo')->count());
        $this->assertSame(1, Setting::query()->where('key', 'wbbm_logo')->count());
    }
}

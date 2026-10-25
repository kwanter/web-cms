<?php

namespace Tests\Feature;

use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CourtHoursSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_court_hours_are_empty_public_settings_separate_from_ptsp(): void
    {
        foreach (['court_work_hours_mon_thu', 'court_break_hours_mon_thu', 'court_work_hours_fri', 'court_break_hours_fri'] as $key) {
            $this->assertDatabaseHas('settings', ['key' => $key, 'value' => '', 'group' => 'contact', 'is_public' => true]);
        }
    }

    public function test_rerunning_initialization_preserves_court_and_ptsp_values(): void
    {
        Setting::query()->updateOrCreate(['key' => 'court_work_hours_fri'], ['value' => '07.30 - 16.30 WITA', 'group' => 'contact', 'is_public' => true]);
        Setting::query()->updateOrCreate(['key' => 'service_hours_fri'], ['value' => '08.00 - 16.00 WITA', 'group' => 'general', 'is_public' => true]);
        $migration = require database_path('migrations/2026_10_25_000003_add_court_hours_settings.php');
        $migration->up();
        $this->assertSame('07.30 - 16.30 WITA', Setting::value('court_work_hours_fri'));
        $this->assertSame('08.00 - 16.00 WITA', Setting::value('service_hours_fri'));
    }
}

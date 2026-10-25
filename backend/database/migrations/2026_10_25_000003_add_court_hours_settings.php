<?php

use App\Models\Setting;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['court_work_hours_mon_thu', 'court_break_hours_mon_thu', 'court_work_hours_fri', 'court_break_hours_fri'] as $key) {
            Setting::query()->firstOrCreate(['key' => $key], [
                'group' => 'contact',
                'value' => '',
                'is_public' => true,
            ]);
        }
    }

    public function down(): void
    {
        // Preserve operator-configured schedules during application rollback.
    }
};

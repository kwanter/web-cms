<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('settings')
            ->where('key', 'ketua_greeting_image')
            ->where('value', '/assets/hero-cleaner.jpg')
            ->update([
                'value' => '',
                'updated_at' => now(),
            ]);
    }

    public function down(): void
    {
        DB::table('settings')
            ->where('key', 'ketua_greeting_image')
            ->where('value', '')
            ->update([
                'value' => '/assets/hero-cleaner.jpg',
                'updated_at' => now(),
            ]);
    }
};

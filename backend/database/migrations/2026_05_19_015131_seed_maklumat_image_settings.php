<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $settings = [
            'maklumat_publik_image' => '/assets/quick-maklumat.jpg',
            'maklumat_informasi_image' => '/assets/quick-informasi-perkara.jpg',
        ];

        foreach ($settings as $key => $value) {
            DB::table('settings')->updateOrInsert(
                ['key' => $key],
                [
                    'group' => 'general',
                    'value' => $value,
                    'is_public' => true,
                    'updated_at' => now(),
                    'created_at' => now(),
                ]
            );
        }
    }

    public function down(): void
    {
        DB::table('settings')
            ->whereIn('key', ['maklumat_publik_image', 'maklumat_informasi_image'])
            ->delete();
    }
};

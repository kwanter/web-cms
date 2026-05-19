<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $settings = [
            'ketua_greeting_enabled' => 'true',
            'ketua_greeting_title' => 'Pengantar Ketua',
            'ketua_greeting_subtitle' => 'Pengadilan Negeri Tanah Grogot',
            'ketua_greeting_excerpt' => 'Selamat datang di situs resmi Pengadilan Negeri Tanah Grogot. Melalui kanal ini kami berkomitmen menghadirkan informasi layanan peradilan yang terbuka, akuntabel, dan mudah diakses masyarakat.',
            'ketua_greeting_name' => 'Ketua Pengadilan Negeri Tanah Grogot',
            'ketua_greeting_role' => 'Ketua Pengadilan Negeri Tanah Grogot',
            'ketua_greeting_image' => '',
            'ketua_greeting_href' => '/halaman/pengantar-ketua',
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
            ->whereIn('key', [
                'ketua_greeting_enabled',
                'ketua_greeting_title',
                'ketua_greeting_subtitle',
                'ketua_greeting_excerpt',
                'ketua_greeting_name',
                'ketua_greeting_role',
                'ketua_greeting_image',
                'ketua_greeting_href',
            ])
            ->delete();
    }
};

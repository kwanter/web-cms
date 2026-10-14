<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Setting;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

/**
 * Default site settings previously embedded in migrations (A2): maklumat
 * image settings, ketua greeting settings, and accessibility/TTS settings.
 * Idempotent (updateOrCreate). Seeded in every test DB (base TestCase) and by
 * DefaultDataSeeder / DatabaseSeeder.
 */
class DefaultSettingsSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        $settings = [
            ['group' => 'general', 'key' => 'hero_title', 'value' => 'Melayani Transparan, Akuntabel, dan Responsif'],
            ['group' => 'general', 'key' => 'hero_image', 'value' => '/assets/hero-cleaner.jpg'],
            ['group' => 'general', 'key' => 'maklumat_publik_image', 'value' => '/assets/quick-maklumat.jpg'],
            ['group' => 'general', 'key' => 'maklumat_informasi_image', 'value' => '/assets/quick-informasi-perkara.jpg'],
            ['group' => 'general', 'key' => 'ketua_greeting_enabled', 'value' => 'true'],
            ['group' => 'general', 'key' => 'ketua_greeting_title', 'value' => 'Pengantar Ketua'],
            ['group' => 'general', 'key' => 'ketua_greeting_subtitle', 'value' => 'Pengadilan Negeri Tanah Grogot'],
            ['group' => 'general', 'key' => 'ketua_greeting_excerpt', 'value' => 'Selamat datang di situs resmi Pengadilan Negeri Tanah Grogot. Melalui kanal ini kami berkomitmen menghadirkan informasi layanan peradilan yang terbuka, akuntabel, dan mudah diakses masyarakat.'],
            ['group' => 'general', 'key' => 'ketua_greeting_name', 'value' => 'Ketua Pengadilan Negeri Tanah Grogot'],
            ['group' => 'general', 'key' => 'ketua_greeting_role', 'value' => 'Ketua Pengadilan Negeri Tanah Grogot'],
            // Normalized value (was '/assets/hero-cleaner.jpg' pre-2026-05-19).
            ['group' => 'general', 'key' => 'ketua_greeting_image', 'value' => ''],
            ['group' => 'general', 'key' => 'ketua_greeting_href', 'value' => '/halaman/pengantar-ketua'],
            ['group' => 'accessibility', 'key' => 'accessibility_enabled', 'value' => true],
            ['group' => 'accessibility', 'key' => 'accessibility_default_font_scale', 'value' => '1'],
            ['group' => 'accessibility', 'key' => 'accessibility_default_contrast', 'value' => 'normal'],
            ['group' => 'accessibility', 'key' => 'accessibility_default_motion', 'value' => 'system'],
            ['group' => 'accessibility', 'key' => 'accessibility_show_skip_links', 'value' => true],
            ['group' => 'accessibility', 'key' => 'accessibility_show_reading_guide', 'value' => true],
            ['group' => 'accessibility', 'key' => 'accessibility_show_focus_mode', 'value' => true],
            ['group' => 'accessibility', 'key' => 'accessibility_show_dyslexia_font', 'value' => true],
            ['group' => 'text_to_speech', 'key' => 'tts_enabled', 'value' => true],
            ['group' => 'text_to_speech', 'key' => 'tts_provider', 'value' => 'browser'],
            ['group' => 'text_to_speech', 'key' => 'tts_default_voice', 'value' => ''],
            ['group' => 'text_to_speech', 'key' => 'tts_default_rate', 'value' => '1'],
            ['group' => 'text_to_speech', 'key' => 'tts_default_pitch', 'value' => '1'],
            ['group' => 'text_to_speech', 'key' => 'tts_hover_enabled', 'value' => false],
            ['group' => 'text_to_speech', 'key' => 'tts_hover_delay_ms', 'value' => '700'],
            ['group' => 'text_to_speech', 'key' => 'tts_selection_enabled', 'value' => true],
            ['group' => 'text_to_speech', 'key' => 'tts_max_chars', 'value' => '300'],
            ['group' => 'text_to_speech', 'key' => 'tts_ignore_selectors', 'value' => ['.accessibility-widget', 'input', 'textarea', 'select', 'button', '[data-no-tts]']],
        ];

        foreach ($settings as $setting) {
            Setting::query()->updateOrCreate(
                ['key' => $setting['key']],
                [
                    'group' => $setting['group'],
                    'value' => is_array($setting['value']) || is_bool($setting['value'])
                        ? json_encode($setting['value'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
                        : $setting['value'],
                    'is_public' => true,
                ],
            );
        }
    }
}

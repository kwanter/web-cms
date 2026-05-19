<?php

declare(strict_types=1);

use App\Models\Setting;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        $settings = [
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

    public function down(): void
    {
        Setting::query()
            ->whereIn('key', [
                'accessibility_enabled',
                'accessibility_default_font_scale',
                'accessibility_default_contrast',
                'accessibility_default_motion',
                'accessibility_show_skip_links',
                'accessibility_show_reading_guide',
                'accessibility_show_focus_mode',
                'accessibility_show_dyslexia_font',
                'tts_enabled',
                'tts_provider',
                'tts_default_voice',
                'tts_default_rate',
                'tts_default_pitch',
                'tts_hover_enabled',
                'tts_hover_delay_ms',
                'tts_selection_enabled',
                'tts_max_chars',
                'tts_ignore_selectors',
            ])
            ->delete();
    }
};

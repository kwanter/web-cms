<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SettingUrlValidationTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_settings_rejects_javascript_and_data_urls_in_public_links(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);

        foreach (['social_links', 'footer_links', 'footer_aph_links', 'footer_layanan_links', 'sidebar_links'] as $key) {
            Setting::query()->updateOrCreate(['key' => $key], [
                'group' => 'footer',
                'value' => json_encode(['Valid' => 'https://example.test']),
                'is_public' => true,
            ]);

            $this->actingAs($admin, 'sanctum')
                ->putJson('/api/v1/admin/settings', [
                    'settings' => [
                        ['key' => $key, 'value' => ['Bad' => 'javascript:alert(1)']],
                    ],
                ])
                ->assertStatus(422)
                ->assertJsonValidationErrors([$key]);
        }

        Setting::query()->updateOrCreate(['key' => 'survey_form_url'], [
            'group' => 'general',
            'value' => 'https://forms.gle/example',
            'is_public' => true,
        ]);

        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/settings', [
                'settings' => [
                    ['key' => 'survey_form_url', 'value' => 'data:text/html,<script>alert(1)</script>'],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['survey_form_url']);
    }

    public function test_admin_settings_accepts_https_and_relative_paths_in_public_links(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);

        Setting::query()->updateOrCreate(['key' => 'footer_links'], [
            'group' => 'footer',
            'value' => json_encode([]),
            'is_public' => true,
        ]);
        Setting::query()->updateOrCreate(['key' => 'survey_form_url'], [
            'group' => 'general',
            'value' => '',
            'is_public' => true,
        ]);

        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/settings', [
                'settings' => [
                    ['key' => 'footer_links', 'value' => ['Profil' => '/halaman/profil', 'MA' => 'https://mahkamahagung.go.id']],
                    ['key' => 'survey_form_url', 'value' => 'https://forms.gle/survey'],
                ],
            ])
            ->assertOk();
    }
}

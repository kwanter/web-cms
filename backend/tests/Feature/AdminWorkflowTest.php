<?php

namespace Tests\Feature;

use App\Filament\Pages\SiteSettings;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class AdminWorkflowTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    public function test_admin_can_save_grouped_settings_and_homepage_uses_sidebar_panel_values(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
        ]);

        $this->actingAs($admin);

        Livewire::test(SiteSettings::class)
            ->fillForm([
                'site_title' => 'Pengadilan Negeri Tanah Grogot',
                'formal_title' => 'Mahkamah Agung Republik Indonesia',
                'office_hours_text' => 'Senin - Jumat, 08.00 - 16.00 WITA',
                'sidebar_notes' => 'Gunakan kanal WhatsApp untuk informasi cepat.',
                'footer_map_embed' => '<iframe></iframe>',
                'accessibility_defaults' => ['contrast' => 'high'],
                'rss_sources' => ['Mahkamah Agung' => 'https://1.1.1.1/feed.xml'],
            ])
            ->call('save');

        $this->assertDatabaseHas('settings', [
            'key' => 'office_hours_text',
            'group' => 'sidebar',
        ]);

        $this->assertSame('high', Setting::value('accessibility_defaults')['contrast']);

        $homepage = $this->signedGetJson('/api/v1/public/homepage')
            ->assertOk()
            ->json();

        $this->assertSame('Jam Pelayanan', $homepage['sidebar']['office_panels'][0]['title']);
        $this->assertSame('Senin - Jumat, 08.00 - 16.00 WITA', $homepage['sidebar']['office_panels'][0]['description']);
    }

    public function test_sidebar_innovation_requires_banner_asset(): void
    {
        // Applications API is admin_it-only; use admin for the banner rule check.
        $admin = User::factory()->create([
            'role' => 'admin_it',
            'password' => 'password',
        ]);

        // Business rule ported from the retired Filament Applications form:
        // sidebar / inovasi_internal entries require a banner asset.
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/applications', [
                'name' => 'Inovasi Pelayanan',
                'slug' => 'inovasi-pelayanan',
                'url_link' => 'https://1.1.1.1/inovasi',
                'category' => 'inovasi_internal',
                'location' => 'sidebar',
                'sort_order' => 1,
                'is_active' => true,
                'description' => 'Layanan internal dengan banner wajib.',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['banner']);

        // Homepage/layanan entries do not require a banner.
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/admin/applications', [
                'name' => 'Layanan Umum',
                'slug' => 'layanan-umum',
                'url_link' => 'https://1.1.1.1/layanan',
                'category' => 'layanan',
                'location' => 'homepage',
                'is_active' => true,
            ])
            ->assertCreated();
    }
}

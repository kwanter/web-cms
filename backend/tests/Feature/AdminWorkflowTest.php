<?php

namespace Tests\Feature;

use App\Filament\Pages\SiteSettings;
use App\Filament\Resources\Applications\Pages\CreateApplication;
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
                'rss_sources' => ['Mahkamah Agung' => 'https://example.test/feed.xml'],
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
        $staff = User::factory()->create([
            'role' => 'staff_humas',
            'password' => 'password',
        ]);

        $this->actingAs($staff);

        Livewire::test(CreateApplication::class)
            ->fillForm([
                'name' => 'Inovasi Pelayanan',
                'slug' => 'inovasi-pelayanan',
                'url_link' => 'https://example.test/inovasi',
                'category' => 'inovasi_internal',
                'location' => 'sidebar',
                'sort_order' => 1,
                'is_active' => true,
                'description' => 'Layanan internal dengan banner wajib.',
            ])
            ->call('create')
            ->assertHasFormErrors([
                'banner_path' => 'required',
            ]);
    }
}

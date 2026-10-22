<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\PersonnelProfile;
use App\Models\User;
use App\Services\HomepageService;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PersonnelProfileCrudTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    private function admin(): void
    {
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum');
    }

    private function payload(array $overrides = []): array
    {
        return array_replace([
            'name' => 'Pegawai Teladan', 'category' => 'role_model',
            'position' => 'Panitera', 'period' => '2026',
            'photo' => UploadedFile::fake()->image('profile.jpg'),
        ], $overrides);
    }

    public function test_admin_can_create_read_update_and_delete_a_profile(): void
    {
        $this->admin();
        $created = $this->postJson('/api/v1/admin/personnel-profiles', $this->payload())
            ->assertCreated()->assertJsonPath('data.is_active', false)
            ->assertJsonStructure(['data' => ['id', 'category', 'name', 'position', 'period', 'photo_url', 'sort_order', 'is_active', 'created_at', 'updated_at']]);
        $created->assertJsonMissingPath('data.photo_path')->assertJsonMissingPath('data.active_role_model');
        $id = $created->json('data.id');
        $profile = PersonnelProfile::findOrFail($id);
        Storage::disk('public')->assertExists($profile->photo_path);
        $this->assertStringContainsString('/storage/personnel-profiles/', $created->json('data.photo_url'));
        $this->getJson("/api/v1/admin/personnel-profiles/$id")->assertOk()->assertJsonPath('data.name', 'Pegawai Teladan');
        $this->putJson("/api/v1/admin/personnel-profiles/$id", ['name' => 'Nama Baru', 'is_active' => true])
            ->assertOk()->assertJsonPath('data.name', 'Nama Baru')->assertJsonPath('data.is_active', true);
        $this->deleteJson("/api/v1/admin/personnel-profiles/$id")->assertNoContent();
        Storage::disk('public')->assertMissing($profile->photo_path);
        $this->getJson("/api/v1/admin/personnel-profiles/$id")->assertNotFound();
    }

    public function test_anonymous_and_staff_cannot_manage_profiles(): void
    {
        $this->getJson('/api/v1/admin/personnel-profiles')->assertUnauthorized();
        $this->admin();
        $id = $this->postJson('/api/v1/admin/personnel-profiles', $this->payload())->assertCreated()->json('data.id');
        $this->actingAs(User::factory()->create(['role' => 'staff_humas']), 'sanctum');
        $this->getJson('/api/v1/admin/personnel-profiles')->assertForbidden();
        $this->postJson('/api/v1/admin/personnel-profiles', $this->payload())->assertForbidden();
        $this->putJson("/api/v1/admin/personnel-profiles/$id", ['name' => 'Denied'])->assertForbidden();
        $this->patchJson("/api/v1/admin/personnel-profiles/$id", ['name' => 'Denied'])->assertForbidden();
        $this->deleteJson("/api/v1/admin/personnel-profiles/$id")->assertForbidden();
        $this->assertDatabaseHas('personnel_profiles', ['id' => $id, 'name' => 'Pegawai Teladan']);
    }

    public function test_required_fields_category_order_and_photo_are_validated(): void
    {
        $this->admin();
        $this->postJson('/api/v1/admin/personnel-profiles', [])->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'position', 'period', 'category', 'photo']);
        $this->postJson('/api/v1/admin/personnel-profiles', $this->payload([
            'category' => 'other', 'sort_order' => -1,
            'photo' => UploadedFile::fake()->create('payload.svg', 1, 'image/svg+xml'),
        ]))->assertUnprocessable()->assertJsonValidationErrors(['category', 'photo', 'sort_order']);
        $this->postJson('/api/v1/admin/personnel-profiles', $this->payload([
            'photo' => UploadedFile::fake()->createWithContent('spoofed.jpg', '<svg><script>alert(1)</script></svg>')->mimeType('image/svg+xml'),
        ]))->assertUnprocessable()->assertJsonValidationErrors('photo');
        $this->assertCount(0, Storage::disk('public')->allFiles());
    }

    public function test_photo_path_is_not_mass_assignable(): void
    {
        $profile = new PersonnelProfile;
        $profile->fill(['photo_path' => 'media/shared.jpg']);

        $this->assertNull($profile->photo_path);
    }

    public function test_second_active_role_model_is_rejected_without_leaking_a_photo(): void
    {
        $this->admin();
        $this->postJson('/api/v1/admin/personnel-profiles', $this->payload(['is_active' => true]))->assertCreated();
        $this->postJson('/api/v1/admin/personnel-profiles', $this->payload(['is_active' => true, 'period' => '2027']))
            ->assertUnprocessable()->assertJsonValidationErrors('is_active');
        $this->assertDatabaseCount('personnel_profiles', 1);
        $this->assertCount(1, Storage::disk('public')->allFiles());
    }

    public function test_activation_and_category_changes_cannot_replace_existing_role_model(): void
    {
        $this->admin();
        $active = $this->postJson('/api/v1/admin/personnel-profiles', $this->payload(['is_active' => true]))->json('data.id');
        $agent = $this->postJson('/api/v1/admin/personnel-profiles', $this->payload(['category' => 'change_agent', 'is_active' => true]))->json('data.id');
        $this->putJson("/api/v1/admin/personnel-profiles/$agent", ['category' => 'role_model'])
            ->assertUnprocessable()->assertJsonValidationErrors('is_active');
        $draft = $this->postJson('/api/v1/admin/personnel-profiles', $this->payload())->json('data.id');
        $this->putJson("/api/v1/admin/personnel-profiles/$draft", ['is_active' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('is_active');
        $this->putJson("/api/v1/admin/personnel-profiles/$active", ['is_active' => false])->assertOk();
        $this->putJson("/api/v1/admin/personnel-profiles/$draft", ['is_active' => true])->assertOk();
        $this->assertDatabaseHas('personnel_profiles', ['id' => $active, 'is_active' => false]);
    }

    public function test_database_itself_rejects_duplicate_active_role_models(): void
    {
        $data = ['category' => 'role_model', 'name' => 'A', 'position' => 'P', 'period' => '2026', 'photo_path' => 'personnel-profiles/a.jpg', 'is_active' => true];
        (new PersonnelProfile)->forceFill($data)->save();
        $this->expectException(UniqueConstraintViolationException::class);
        (new PersonnelProfile)->forceFill($data)->save();
    }

    public function test_multiple_active_agents_and_filtered_paginated_list(): void
    {
        $this->admin();
        foreach (['Agen Satu', 'Agen Dua'] as $name) {
            $this->postJson('/api/v1/admin/personnel-profiles', $this->payload(['category' => 'change_agent', 'name' => $name, 'is_active' => true]))->assertCreated();
        }
        $this->postJson('/api/v1/admin/personnel-profiles', $this->payload())->assertCreated();
        $this->getJson('/api/v1/admin/personnel-profiles?category=change_agent&is_active=1&search=Dua')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Agen Dua')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/admin/personnel-profiles?is_active=0')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_photo_replacement_keeps_old_file_on_failure_then_cleans_it_on_success(): void
    {
        $this->admin();
        $id = $this->postJson('/api/v1/admin/personnel-profiles', $this->payload())->json('data.id');
        $old = PersonnelProfile::findOrFail($id)->photo_path;
        $this->postJson("/api/v1/admin/personnel-profiles/$id", ['_method' => 'PUT', 'name' => '', 'photo' => UploadedFile::fake()->image('new.jpg')])->assertUnprocessable();
        Storage::disk('public')->assertExists($old);
        $this->postJson("/api/v1/admin/personnel-profiles/$id", ['_method' => 'PUT', 'photo' => UploadedFile::fake()->image('new.jpg')])->assertOk();
        Storage::disk('public')->assertMissing($old);
        Storage::disk('public')->assertExists(PersonnelProfile::findOrFail($id)->photo_path);
    }

    public function test_replacing_or_deleting_a_profile_never_deletes_a_shared_media_file(): void
    {
        $this->admin();
        $sharedPath = 'media/shared.jpg';
        Storage::disk('public')->put($sharedPath, 'shared file');

        $profile = (new PersonnelProfile)->forceFill([
            'category' => 'change_agent',
            'name' => 'Agen',
            'position' => 'Staf',
            'period' => '2026',
            'photo_path' => $sharedPath,
            'sort_order' => 0,
            'is_active' => false,
        ]);
        $profile->save();

        $this->postJson("/api/v1/admin/personnel-profiles/{$profile->id}", [
            '_method' => 'PUT',
            'photo' => UploadedFile::fake()->image('replacement.jpg'),
        ])->assertOk();
        Storage::disk('public')->assertExists($sharedPath);

        $profile->forceFill(['photo_path' => $sharedPath])->saveQuietly();
        $this->deleteJson("/api/v1/admin/personnel-profiles/{$profile->id}")->assertNoContent();
        Storage::disk('public')->assertExists($sharedPath);
    }

    public function test_homepage_contract_excludes_inactive_profiles_and_invalidates_cached_data(): void
    {
        $this->admin();
        $service = app(HomepageService::class);
        Cache::put('chrome:payload', 'stale');
        Cache::put('public:cache:version', 0);
        $this->assertSame([], $service->make()['sidebar']['personnel_profiles']);
        $role = $this->postJson('/api/v1/admin/personnel-profiles', $this->payload(['is_active' => true, 'sort_order' => 2]))->json('data.id');
        $this->assertFalse(Cache::has('chrome:payload'));
        $this->assertSame(1, Cache::get('public:cache:version'));
        $this->assertDatabaseHas('audit_logs', [
            'action_type' => 'create',
            'module' => 'personnel_profiles',
            'record_type' => PersonnelProfile::class,
            'record_id' => $role,
        ]);
        $agent = $this->postJson('/api/v1/admin/personnel-profiles', $this->payload(['category' => 'change_agent', 'is_active' => true, 'sort_order' => 1]))->json('data.id');
        $this->postJson('/api/v1/admin/personnel-profiles', $this->payload())->assertCreated();
        $rows = $service->make()['sidebar']['personnel_profiles'];
        $this->assertSame([$agent, $role], array_column($rows, 'id'));
        $this->assertSame(['id', 'category', 'name', 'position', 'period', 'photo_url', 'href'], array_keys($rows[0]));
        $this->assertSame('/halaman/profil-agen-perubahan', $rows[0]['href']);
        $this->assertSame('/halaman/profil-role-model', $rows[1]['href']);
        $this->putJson("/api/v1/admin/personnel-profiles/$role", ['is_active' => false])->assertOk();
        $this->assertCount(1, $service->make()['sidebar']['personnel_profiles']);
        $this->deleteJson("/api/v1/admin/personnel-profiles/$agent")->assertNoContent();
        $this->assertSame([], $service->make()['sidebar']['personnel_profiles']);
    }
}

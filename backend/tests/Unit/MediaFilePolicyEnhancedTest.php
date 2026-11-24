<?php

namespace Tests\Unit;

use App\Models\MediaFile;
use App\Models\User;
use App\Policies\MediaFilePolicy;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MediaFilePolicyEnhancedTest extends TestCase
{
    use RefreshDatabase;

    private MediaFilePolicy $policy;

    protected function setUp(): void
    {
        parent::setUp();
        $this->policy = new MediaFilePolicy;
    }

    public function test_users_can_update_their_own_files(): void
    {
        $user = User::factory()->staff()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $user->id]);

        $this->assertTrue($this->policy->update($user, $file));
    }

    public function test_admin_can_update_any_file(): void
    {
        $admin = User::factory()->admin()->create();
        $otherUser = User::factory()->staff()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $otherUser->id]);

        $this->assertTrue($this->policy->update($admin, $file));
    }

    public function test_staff_cannot_update_others_files(): void
    {
        $user = User::factory()->staff()->create();
        $otherUser = User::factory()->staff()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $otherUser->id]);

        $this->assertFalse($this->policy->update($user, $file));
    }

    public function test_users_can_trash_files(): void
    {
        $user = User::factory()->staff()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $user->id]);

        $this->assertTrue($this->policy->trash($user, $file));
    }

    public function test_admin_can_trash_any_file(): void
    {
        $admin = User::factory()->admin()->create();
        $otherUser = User::factory()->staff()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $otherUser->id]);

        $this->assertTrue($this->policy->trash($admin, $file));
    }

    public function test_staff_cannot_trash_others_files(): void
    {
        $user = User::factory()->staff()->create();
        $otherUser = User::factory()->staff()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $otherUser->id]);

        $this->assertFalse($this->policy->trash($user, $file));
    }

    public function test_users_can_restore_files(): void
    {
        $user = User::factory()->staff()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $user->id]);

        $this->assertTrue($this->policy->restore($user, $file));
    }

    public function test_admin_can_restore_any_file(): void
    {
        $admin = User::factory()->admin()->create();
        $otherUser = User::factory()->staff()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $otherUser->id]);

        $this->assertTrue($this->policy->restore($admin, $file));
    }

    public function test_only_admin_can_permanently_delete_files(): void
    {
        $admin = User::factory()->admin()->create();
        $user = User::factory()->staff()->create();
        $file = MediaFile::factory()->create(['uploaded_by' => $user->id]);

        $this->assertTrue($this->policy->forceDelete($admin, $file));
        $this->assertFalse($this->policy->forceDelete($user, $file));
    }

    public function test_only_admin_can_bulk_delete_files(): void
    {
        $admin = User::factory()->admin()->create();
        $user = User::factory()->staff()->create();

        $this->assertTrue($this->policy->bulkDelete($admin));
        $this->assertFalse($this->policy->bulkDelete($user));
    }
}

<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuditLogPruneCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_prunes_old_rows_and_keeps_recent(): void
    {
        $old = new AuditLog(['action_type' => 'login', 'module' => 'auth']);
        $old->created_at = now()->subDays(181);
        $old->save();

        $recent = new AuditLog(['action_type' => 'login', 'module' => 'auth']);
        $recent->created_at = now()->subDays(10);
        $recent->save();

        $this->artisan('ops:prune-audit-logs')->assertSuccessful();

        $this->assertDatabaseMissing('audit_logs', ['id' => $old->id]);
        $this->assertDatabaseHas('audit_logs', ['id' => $recent->id]);
    }

    public function test_rejects_non_positive_retention(): void
    {
        $this->artisan('ops:prune-audit-logs', ['--days' => 0])->assertFailed();
    }
}

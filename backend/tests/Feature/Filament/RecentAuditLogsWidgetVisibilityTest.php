<?php

namespace Tests\Feature\Filament;

use App\Filament\Widgets\RecentAuditLogsWidget;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RecentAuditLogsWidgetVisibilityTest extends TestCase
{
    use RefreshDatabase;

    public function test_widget_is_admin_it_only(): void
    {
        $this->assertFalse(RecentAuditLogsWidget::canView(), 'guest must not view the audit widget');

        $staff = User::factory()->create(['role' => 'staff_humas', 'is_active' => true]);
        $this->actingAs($staff);
        $this->assertFalse(RecentAuditLogsWidget::canView(), 'staff_humas must not view the audit widget');

        $admin = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);
        $this->actingAs($admin);
        $this->assertTrue(RecentAuditLogsWidget::canView(), 'admin_it must view the audit widget');
    }
}

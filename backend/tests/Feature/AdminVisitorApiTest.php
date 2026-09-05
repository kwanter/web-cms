<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\VisitorEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminVisitorApiTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->create([
            'role' => 'admin_it',
            'is_active' => true,
        ]);
    }

    public function test_staff_humas_can_view_visitor_overview(): void
    {
        // routes/api.php opens visitors reads to any authenticated admin
        // (both roles can view); pin that against future role-tightening.
        $staff = User::factory()->create([
            'role' => 'staff_humas',
            'is_active' => true,
        ]);

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/admin/visitors/overview')
            ->assertOk();
    }

    public function test_overview_returns_all_five_periods(): void
    {
        VisitorEvent::query()->create([
            'session_hash' => 'hash-a',
            'path' => '/',
            'visited_at' => now(),
        ]);

        VisitorEvent::query()->create([
            'session_hash' => 'hash-b',
            'path' => '/berita',
            'visited_at' => now(),
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')
            ->getJson('/api/v1/admin/visitors/overview');

        $response->assertOk()
            ->assertJsonStructure([
                'total', 'today', 'week', 'month', 'year',
            ]);

        $data = $response->json();
        $this->assertSame(2, $data['total']);
        $this->assertSame(2, $data['today']);
        $this->assertSame(2, $data['week']);
        $this->assertSame(2, $data['month']);
        $this->assertSame(2, $data['year']);
    }

    public function test_range_query_returns_unique_and_total_visits(): void
    {
        $today = now()->toDateString();

        VisitorEvent::query()->create([
            'session_hash' => 'hash-x',
            'path' => '/',
            'visited_at' => now(),
        ]);

        VisitorEvent::query()->create([
            'session_hash' => 'hash-x',
            'path' => '/berita',
            'visited_at' => now(),
        ]);

        VisitorEvent::query()->create([
            'session_hash' => 'hash-y',
            'path' => '/',
            'visited_at' => now(),
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')
            ->getJson("/api/v1/admin/visitors?from={$today}&to={$today}");

        $response->assertOk()
            ->assertJsonPath('unique_visitors', 2)
            ->assertJsonPath('total_visits', 3);
    }

    public function test_range_requires_from_and_to(): void
    {
        $this->actingAs($this->admin, 'sanctum')
            ->getJson('/api/v1/admin/visitors')
            ->assertStatus(422);
    }

    public function test_breakdown_monthly_returns_grouped_data(): void
    {
        $year = now()->year;

        VisitorEvent::query()->create([
            'session_hash' => 'hash-1',
            'path' => '/',
            'visited_at' => now(),
        ]);

        VisitorEvent::query()->create([
            'session_hash' => 'hash-2',
            'path' => '/',
            'visited_at' => now(),
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')
            ->getJson("/api/v1/admin/visitors/breakdown?group=monthly&year={$year}");

        $response->assertOk()
            ->assertJsonStructure([
                'group', 'year', 'month', 'data',
            ]);

        $data = $response->json('data');
        $this->assertNotEmpty($data);
    }

    public function test_breakdown_daily_with_month(): void
    {
        $year = now()->year;
        $month = now()->month;

        VisitorEvent::query()->create([
            'session_hash' => 'hash-1',
            'path' => '/',
            'visited_at' => now(),
        ]);

        $response = $this->actingAs($this->admin, 'sanctum')
            ->getJson("/api/v1/admin/visitors/breakdown?group=daily&year={$year}&month={$month}");

        $response->assertOk();
        $data = $response->json('data');
        $this->assertNotEmpty($data);
    }

    public function test_unauthenticated_request_is_rejected(): void
    {
        $this->getJson('/api/v1/admin/visitors/overview')
            ->assertUnauthorized();
    }
}

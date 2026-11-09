<?php

declare(strict_types=1);

namespace Tests\Unit\Models;

use App\Enums\IntegrationRunStatus;
use App\Models\IntegrationRun;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class IntegrationRunLatestForScopeTest extends TestCase
{
    use RefreshDatabase;

    public function test_latest_for_picks_highest_id_when_started_at_ties(): void
    {
        $sharedTimestamp = now()->subSecond();

        $older = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => 'https://1.1.1.1/sipp',
            'status' => 'success',
            'started_at' => $sharedTimestamp,
            'finished_at' => $sharedTimestamp,
        ]);

        $newer = IntegrationRun::query()->create([
            'integration_name' => 'sipp',
            'source' => 'https://1.1.1.1/sipp',
            'status' => 'failed',
            'started_at' => $sharedTimestamp,
            'finished_at' => $sharedTimestamp,
        ]);

        $this->assertSame($newer->id, $older->id + 1, 'Sanity: higher id was inserted second.');

        $latest = IntegrationRun::latestFor('sipp')->first();

        $this->assertNotNull($latest, 'latestFor must return a row.');
        $this->assertTrue(
            $latest->is($newer),
            'latestFor must return the higher id when started_at ties on second precision.',
        );
        $this->assertSame(IntegrationRunStatus::Failed, $latest->status, 'Sanity: returned row carries the newer row status.');
    }
}

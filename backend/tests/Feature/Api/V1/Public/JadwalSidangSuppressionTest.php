<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Public;

use App\Models\SippSchedule;
use App\Services\Integrations\Sipp\SippApiRowMapper;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class JadwalSidangSuppressionTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    public function test_public_sipp_endpoints_omit_raw_payload_and_mapper_scrubs_suppressed_parties(): void
    {
        $row = SippApiRowMapper::toRow([
            'no_perkara' => '99/Pid.B/2026/PN Tgt',
            'tanggal' => now()->addDays(2)->toDateString(),
            'jam_mulai' => '09:30:00',
            'agenda' => 'Sidang Tertutup',
            'ruangan' => 'Cakra',
            'pihak_dipublikasikan' => false,
            'pihak_label' => 'Terdakwa',
            'pihak' => 'SUPPRESSED_DEFENDANT',
        ], 'https://1.1.1.1/api/v1/jadwal-sidang');

        SippSchedule::query()->create($row);

        $this->assertArrayNotHasKey('pihak', $row['raw_payload']);
        $this->assertArrayNotHasKey('pihak_label', $row['raw_payload']);

        $scheduleResponse = $this->signedGetJson('/api/v1/public/jadwal-sidang');
        $scheduleResponse->assertOk();
        $scheduleItem = $scheduleResponse->json('data.0');
        $this->assertNull($scheduleItem['parties_summary']);
        $this->assertArrayNotHasKey('raw_payload', $scheduleItem);

        $homepageResponse = $this->signedGetJson('/api/v1/public/homepage');
        $homepageResponse->assertOk();
        $homepageItem = $homepageResponse->json('integrations.sipp_items.0');
        $this->assertNull($homepageItem['parties_summary']);
        $this->assertArrayNotHasKey('raw_payload', $homepageItem);
    }
}

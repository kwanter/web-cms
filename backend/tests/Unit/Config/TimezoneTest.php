<?php

namespace Tests\Unit\Config;

use Illuminate\Support\Carbon;
use Tests\TestCase;

class TimezoneTest extends TestCase
{
    public function test_app_timezone_is_wita(): void
    {
        // Tanah Grogot is in East Kalimantan → Asia/Makassar (WITA, UTC+8).
        // Scheduled publishes, backups, and visitor rollups must run in local time.
        $this->assertSame('Asia/Makassar', config('app.timezone'));
    }

    public function test_app_timezone_serializes_as_plus_08_00(): void
    {
        // Guards the consequence, not just the string: a swap to another
        // UTC+8 IANA zone (e.g. Asia/Brunei) would keep the value config-correct
        // but silently change serialization intent. WITA is +08:00, DST-free.
        $this->assertSame('+08:00', Carbon::parse('2026-05-16 12:00:00')->format('P'));
    }
}

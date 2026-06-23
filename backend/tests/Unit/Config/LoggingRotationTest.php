<?php

namespace Tests\Unit\Config;

use Tests\TestCase;

class LoggingRotationTest extends TestCase
{
    public function test_default_log_channel_rotates_daily(): void
    {
        // Shared hosting (cPanel) has disk quotas. An unbounded single-file
        // log (laravel.log) can fill the quota during error storms, taking
        // the site down with no SSH to truncate. The config default must be
        // a rotating channel so a bare install (no LOG_CHANNEL set) is safe.
        //
        // We match the config source (not the env-overridden runtime value)
        // because env() resolves at require time and tests run with
        // LOG_CHANNEL=stack from .env, masking the default. The regex tolerates
        // single/double quotes and whitespace so cosmetic refactors don't
        // produce a spurious red.
        $source = (string) file_get_contents(config_path('logging.php'));
        $this->assertMatchesRegularExpression(
            "/env\\s*\\(\\s*['\"]LOG_CHANNEL['\"]\\s*,\\s*['\"]daily['\"]\\s*\\)/",
            $source,
            'logging.default must fall back to daily when LOG_CHANNEL is unset',
        );
    }

    public function test_daily_channel_retention_is_fourteen_days(): void
    {
        // 14 days is the chosen retention for cPanel shared hosting: long
        // enough to debug post-deploy issues, short enough to bound disk use
        // under quota. The value is the contract.
        //
        // env() returns strings when set (e.g. LOG_DAILY_DAYS=14 in .env) but
        // the config default is an int (14). Cast to int so the assertion
        // holds in both environments — the safety property is the numeric
        // value, not the type.
        $daily = config('logging.channels.daily');
        $this->assertIsArray($daily);
        $this->assertSame('daily', $daily['driver']);
        $this->assertSame(14, (int) $daily['days']);
    }
}

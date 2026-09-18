<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\UpdaterConfig;
use Illuminate\Console\Command;

/**
 * TICKET-12: self-updater configuration gate.
 *
 * Run before config:cache / deployment to catch a bricked updater config —
 * UPDATER_ENABLED=true with no working install path or missing signing/nonce
 * keys — before it surfaces as a failed-closed install attempt in production.
 * Prints the resolved config (no secret values, only presence/validity) and
 * exits non-zero on any problem.
 *
 * The same validation runs automatically in AppServiceProvider::boot() for
 * production web requests; this command lets operators check ahead of a deploy.
 */
class UpdaterDoctorCommand extends Command
{
    protected $signature = 'updater:doctor';

    protected $description = 'Validate the self-updater configuration (enabled path, signing key, nonce key)';

    public function handle(): int
    {
        $this->line('Resolved updater config:');
        $this->table(
            ['Key', 'Value'],
            [
                ['UPDATER_ENABLED', UpdaterConfig::enabled() ? 'true' : 'false'],
                ['UPDATER_V2_ENABLED', UpdaterConfig::v2Enabled() ? 'true' : 'false'],
                ['UPDATER_LEGACY_ENABLED', UpdaterConfig::legacyEnabled() ? 'true' : 'false'],
                ['release signing key', $this->secretStatus(UpdaterConfig::signingPublicKey(), UpdaterConfig::signingKeyIsValid())],
                ['nonce session HMAC key', $this->secretStatus(UpdaterConfig::nonceHmacKey(), UpdaterConfig::nonceHmacKey() !== '')],
                ['nonce cache store', UpdaterConfig::nonceCacheStore() ?: '(unset)'],
                ['github repo', UpdaterConfig::githubRepo() ?: '(unset)'],
                ['APP_ENV', (string) app()->environment()],
            ],
        );

        if (! UpdaterConfig::enabled()) {
            $this->info('Updater is disabled; nothing to validate.');

            return self::SUCCESS;
        }

        $errors = UpdaterConfig::validate(isProduction: app()->environment('production'));

        if ($errors === []) {
            $this->info('Updater configuration is coherent.');

            return self::SUCCESS;
        }

        foreach ($errors as $error) {
            $this->error($error);
        }

        return self::FAILURE;
    }

    /**
     * Report a secret's presence/validity without ever printing its value.
     */
    private function secretStatus(string $value, bool $valid): string
    {
        if ($value === '') {
            return '(unset)';
        }

        return $valid ? 'set (valid)' : 'set (INVALID format)';
    }
}

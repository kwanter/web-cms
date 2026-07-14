<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\ApiSignature\ApiCredentials;
use Illuminate\Console\Command;

/**
 * Production configuration gate for API credentials.
 * Run before config:cache / deployment. Missing, malformed, or identical
 * values exit non-zero. Never logs either secret.
 */
class ValidateApiCredentialsCommand extends Command
{
    protected $signature = 'api:validate-credentials
                            {--require-build : Require API_BUILD_SHARED_SECRET even outside production}';

    protected $description = 'Validate API_SHARED_SECRET and API_BUILD_SHARED_SECRET (64-hex, distinct)';

    public function handle(): int
    {
        $runtime = config('app.api_shared_secret');
        $build = config('app.api_build_shared_secret');
        $requireBuild = $this->option('require-build')
            || app()->environment('production');

        $errors = ApiCredentials::validatePair($runtime, $build, $requireBuild);

        if ($errors === []) {
            $this->info('API credentials are valid.');

            return self::SUCCESS;
        }

        foreach ($errors as $error) {
            $this->error($error);
        }

        return self::FAILURE;
    }
}

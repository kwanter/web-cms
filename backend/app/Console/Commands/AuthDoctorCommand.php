<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\AuthOriginConfig;
use Illuminate\Console\Command;

/**
 * Validate public identity and CMS authentication-origin alignment.
 *
 * Run before config:cache / deployment to catch misaligned FRONTEND_URL,
 * CMS_FRONTEND_URL, Sanctum stateful domains, or session-cookie settings before
 * they surface as silent 401/419 auth failures. Prints resolved values (no
 * secrets) and exits non-zero on any misalignment.
 *
 * The same validation runs automatically in AppServiceProvider::boot() for
 * production web requests; this command lets operators check ahead of a deploy.
 */
class AuthDoctorCommand extends Command
{
    protected $signature = 'auth:doctor';

    protected $description = 'Validate public and CMS auth-origin alignment';

    public function handle(): int
    {
        $this->line('Resolved cross-origin auth config:');
        $this->table(
            ['Key', 'Value'],
            [
                ['FRONTEND_URL', AuthOriginConfig::frontendUrl() ?? '(unset)'],
                ['public frontend host', AuthOriginConfig::frontendHost() ?? '(unset)'],
                ['CMS_FRONTEND_URL', AuthOriginConfig::cmsFrontendUrl() ?? '(unset)'],
                ['CMS frontend host', AuthOriginConfig::cmsFrontendHost() ?? '(unset)'],
                ['CMS_API_URL', is_string($cmsApi = config('services.cms_api_url')) && trim($cmsApi) !== '' ? trim($cmsApi) : '(unset)'],
                ['CMS API host', AuthOriginConfig::cmsApiHost() ?? '(unset)'],
                ['CORS allowed origins', implode(', ', AuthOriginConfig::allowedOrigins()) ?: '(empty)'],
                ['SANCTUM_STATEFUL_DOMAINS', implode(', ', AuthOriginConfig::statefulDomains()) ?: '(empty)'],
                ['SESSION_COOKIE', AuthOriginConfig::sessionCookie()],
                ['SESSION_DOMAIN', AuthOriginConfig::sessionDomain() ?? '(host-only)'],
                ['APP_ENV', (string) app()->environment()],
            ],
        );

        // Require https only when validating a production environment; local
        // dev legitimately runs the frontend over http://localhost.
        $errors = AuthOriginConfig::validate(requireHttps: app()->environment('production'));

        if ($errors === []) {
            $this->info('Cross-origin auth configuration is aligned.');

            return self::SUCCESS;
        }

        foreach ($errors as $error) {
            $this->error($error);
        }

        return self::FAILURE;
    }
}

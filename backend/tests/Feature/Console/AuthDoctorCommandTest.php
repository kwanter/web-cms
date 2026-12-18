<?php

declare(strict_types=1);

namespace Tests\Feature\Console;

use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

class AuthDoctorCommandTest extends TestCase
{
    private const PUBLIC_FRONTEND = 'https://pn-tanahgrogot.go.id';

    private const CMS_FRONTEND = 'https://admin.pn-tanahgrogot.go.id';

    public function test_auth_doctor_reports_public_and_cms_origins_separately(): void
    {
        config([
            'cors.frontend_url' => self::PUBLIC_FRONTEND,
            'cors.cms_frontend_url' => self::CMS_FRONTEND,
            'services.cms_api_url' => 'https://admin-api.pn-tanahgrogot.go.id',
            'sanctum.stateful' => ['admin.pn-tanahgrogot.go.id', 'admin-api.pn-tanahgrogot.go.id'],
            'session.cookie' => 'web-cms-admin-session',
            'session.domain' => null,
        ]);

        $exitCode = Artisan::call('auth:doctor');
        $output = Artisan::output();

        $this->assertSame(0, $exitCode);
        $this->assertStringContainsString('FRONTEND_URL', $output);
        $this->assertStringContainsString(self::PUBLIC_FRONTEND, $output);
        $this->assertStringContainsString('CMS_FRONTEND_URL', $output);
        $this->assertStringContainsString(self::CMS_FRONTEND, $output);
        $this->assertStringContainsString('CMS_API_URL', $output);
        $this->assertStringContainsString('admin-api.pn-tanahgrogot.go.id', $output);
        $this->assertStringContainsString('(host-only)', $output);
        $this->assertStringContainsString('Cross-origin auth configuration is aligned.', $output);
    }

    public function test_auth_doctor_fails_when_cms_origin_is_missing(): void
    {
        config([
            'cors.frontend_url' => self::PUBLIC_FRONTEND,
            'cors.cms_frontend_url' => null,
            'services.cms_api_url' => null,
            'sanctum.stateful' => ['pn-tanahgrogot.go.id'],
            'session.cookie' => 'web-cms-admin-session',
            'session.domain' => '.admin.pn-tanahgrogot.go.id',
        ]);

        $exitCode = Artisan::call('auth:doctor');
        $output = Artisan::output();

        $this->assertSame(1, $exitCode);
        $this->assertStringContainsString('CMS_FRONTEND_URL', $output);
    }
}

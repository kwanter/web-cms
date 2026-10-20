<?php

declare(strict_types=1);

namespace Tests\Unit\Config;

use Tests\TestCase;

class AuthOriginDefaultConfigTest extends TestCase
{
    public function test_defaults_do_not_enable_public_session_or_stateful_hosts(): void
    {
        $names = ['SESSION_COOKIE', 'SESSION_DOMAIN', 'SANCTUM_STATEFUL_DOMAINS'];
        $previous = [];

        foreach ($names as $name) {
            $previous[$name] = [
                'process' => getenv($name),
                'env_exists' => array_key_exists($name, $_ENV),
                'env' => $_ENV[$name] ?? null,
                'server_exists' => array_key_exists($name, $_SERVER),
                'server' => $_SERVER[$name] ?? null,
            ];
            putenv($name);
            unset($_ENV[$name], $_SERVER[$name]);
        }

        try {
            $session = require base_path('config/session.php');
            $sanctum = require base_path('config/sanctum.php');
        } finally {
            foreach ($previous as $name => $values) {
                if ($values['process'] === false) {
                    putenv($name);
                } else {
                    putenv($name.'='.$values['process']);
                }

                if ($values['env_exists']) {
                    $_ENV[$name] = $values['env'];
                } else {
                    unset($_ENV[$name]);
                }

                if ($values['server_exists']) {
                    $_SERVER[$name] = $values['server'];
                } else {
                    unset($_SERVER[$name]);
                }
            }
        }

        $this->assertSame('web-cms-admin-session', $session['cookie']);
        $this->assertNull($session['domain']);
        $this->assertSame(
            ['localhost', 'localhost:3000', '127.0.0.1', '127.0.0.1:8000', '::1'],
            $sanctum['stateful'],
        );
    }
}

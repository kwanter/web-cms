<?php

declare(strict_types=1);

namespace Tests\Unit\Support\Content;

use App\Support\Content\IframeAllowlist;
use Tests\TestCase;

final class IframeAllowlistTest extends TestCase
{
    public function test_production_excludes_loopback_hosts(): void
    {
        $regex = IframeAllowlist::regexp(
            allowLoopback: false,
            appUrl: 'https://api.pn-tanahgrogot.go.id',
        );

        $this->assertDoesNotMatchRegularExpression($regex, 'http://127.0.0.1:8080/storage/x');
        $this->assertDoesNotMatchRegularExpression($regex, 'http://localhost:8000/storage/x');
        $this->assertMatchesRegularExpression($regex, 'https://www.youtube.com/embed/abc');
        $this->assertMatchesRegularExpression($regex, 'https://api.pn-tanahgrogot.go.id/storage/doc.pdf');
    }

    public function test_local_and_testing_allow_loopback_hosts(): void
    {
        $regex = IframeAllowlist::regexp(allowLoopback: true, appUrl: 'http://localhost');

        $this->assertMatchesRegularExpression($regex, 'http://127.0.0.1:8080/storage/x');
        $this->assertMatchesRegularExpression($regex, 'http://localhost:8000/storage/x');
        $this->assertMatchesRegularExpression($regex, 'https://www.youtube.com/embed/abc');
    }
}

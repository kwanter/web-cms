<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\FrontendStageValidator;
use App\Services\Updater\V2\LivenessProbe;
use App\Services\Updater\V2\StartVerifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Feature\Updater\V2\Concerns\HasV2FrontendSandbox;
use Tests\TestCase;

/**
 * Production served-runtime proof: Node UID+GID, nested parent traversal,
 * symlink-parent rejection, no optional bypass, non-empty homepage marker,
 * and direct HTTP 2xx for homepage + asset.
 */
class ProductionRuntimeProofTest extends TestCase
{
    use HasV2FrontendSandbox, RefreshDatabase;

    private FrontendStageValidator $validator;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSandbox('prod');
        $this->validator = new FrontendStageValidator($this->paths);
    }

    protected function tearDown(): void
    {
        $this->tearDownSandbox();
        parent::tearDown();
    }

    public function test_mismatched_node_uid_rejects_ownership(): void
    {
        config(['updater.v2.node_uid' => 99999, 'updater.v2.node_gid' => 99999]);
        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('uid');
        $this->validator->assertNodeOwnership($this->liveFrontend.'/.next/server/app');
    }

    public function test_nested_parent_traversal_rejects_inaccessible_intermediate(): void
    {
        // Build a real frontend-root → .next → server → app chain where an
        // intermediate parent is inaccessible to the configured Node identity.
        $root = $this->sandbox.'/frontend-tree';
        $next = $root.'/.next';
        $server = $next.'/server';
        $app = $server.'/app';
        @mkdir($app, 0755, true);

        // Seal the intermediate `.next` directory: 0700 owned by the process,
        // then configure a DIFFERENT Node identity so neither uid nor gid matches
        // → effective bits = other = 0. The intermediate parent is inaccessible.
        @chmod($next, 0700);
        config(['updater.v2.node_uid' => 99998, 'updater.v2.node_gid' => 99998]);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('traversable');
        $this->validator->assertNodeTraversalChain($app, $root);
    }

    public function test_route_cache_outside_frontend_root_is_rejected(): void
    {
        $root = $this->sandbox.'/frontend-tree';
        $outside = $this->sandbox.'/outside/app';
        @mkdir($root, 0755, true);
        @mkdir($outside, 0755, true);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('not under the frontend root');
        $this->validator->assertNodeTraversalChain($outside, $root);
    }

    public function test_symlink_parent_rejected(): void
    {
        $real = $this->sandbox.'/realdir';
        $link = $this->sandbox.'/linkdir';
        @mkdir($real, 0755, true);
        @symlink($real, $link);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('symlink');
        $this->validator->assertNodeTraversalChain($link, $link);
    }

    public function test_skip_remote_rejected_outside_testing(): void
    {
        app()->detectEnvironment(fn () => 'production');
        config(['updater.v2.verify_skip_remote' => true, 'updater.v2.liveness_url' => 'http://node.test/b']);

        try {
            $this->expectException(ControlPlaneException::class);
            $this->expectExceptionMessage('verify_skip_remote');
            (new StartVerifier(new LivenessProbe, $this->validator))->verify($this->liveFrontend, 'live-build-aaa');
        } finally {
            app()->detectEnvironment(fn () => 'testing');
        }
    }

    public function test_empty_marker_rejected_outside_testing(): void
    {
        app()->detectEnvironment(fn () => 'production');
        config([
            'updater.v2.verify_skip_remote' => false,
            'updater.v2.liveness_url' => 'http://node.test/b',
            'updater.v2.verify_homepage_content_marker' => '',
        ]);

        try {
            $this->expectException(ControlPlaneException::class);
            $this->expectExceptionMessage('CONTENT_MARKER');
            (new StartVerifier(new LivenessProbe, $this->validator))->verify($this->liveFrontend, 'live-build-aaa');
        } finally {
            app()->detectEnvironment(fn () => 'testing');
        }
    }

    /**
     * @return array<string, array{0: int, 1: string}>
     */
    public static function homepageFailures(): array
    {
        return [
            'redirect 302' => [302, 'HTTP 302'],
            'unauthorized 401' => [401, 'HTTP 401'],
            'not found 404' => [404, 'HTTP 404'],
        ];
    }

    #[DataProvider('homepageFailures')]
    public function test_homepage_non_2xx_fails(int $status, string $message): void
    {
        $this->verifySkipFalse();
        Http::fake([
            'http://node.test/b' => Http::response('live-build-aaa', 200),
            'http://site.test/' => Http::response('no', $status),
        ]);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage($message);
        (new StartVerifier(new LivenessProbe, $this->validator))->verify($this->liveFrontend, 'live-build-aaa');
    }

    public function test_homepage_marker_mismatch_fails(): void
    {
        $this->verifySkipFalse();
        Http::fake([
            'http://node.test/b' => Http::response('live-build-aaa', 200),
            'http://site.test/' => Http::response('<html>wrong</html>', 200),
            'http://site.test/favicon.ico' => Http::response('x', 200),
        ]);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('content marker');
        (new StartVerifier(new LivenessProbe, $this->validator))->verify($this->liveFrontend, 'live-build-aaa');
    }

    public function test_asset_redirect_and_404_fail(): void
    {
        $this->verifySkipFalse();
        Http::fake([
            'http://node.test/b' => Http::response('live-build-aaa', 200),
            'http://site.test/' => Http::response('<html>CMS-OK</html>', 200),
            'http://site.test/favicon.ico' => Http::response('missing', 404),
        ]);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('Static asset verification HTTP 404');
        (new StartVerifier(new LivenessProbe, $this->validator))->verify($this->liveFrontend, 'live-build-aaa');
    }

    public function test_served_build_mismatch_fails(): void
    {
        $this->verifySkipFalse();
        Http::fake([
            'http://node.test/b' => Http::response('different-build', 200),
        ]);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('Served build ID');
        (new StartVerifier(new LivenessProbe, $this->validator))->verify($this->liveFrontend, 'live-build-aaa');
    }

    private function verifySkipFalse(): void
    {
        config([
            'updater.v2.verify_skip_remote' => false,
            'updater.v2.liveness_url' => 'http://node.test/b',
            'updater.smoke_base_url' => 'http://site.test',
            'updater.v2.verify_homepage_path' => '/',
            'updater.v2.verify_homepage_content_marker' => 'CMS-OK',
            'updater.v2.verify_static_asset_path' => '/favicon.ico',
            'updater.v2.node_uid' => null,
            'updater.v2.node_gid' => null,
        ]);
    }
}

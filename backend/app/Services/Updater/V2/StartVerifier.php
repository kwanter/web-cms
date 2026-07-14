<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use Illuminate\Support\Facades\Http;

/**
 * Concrete post-start verification for two-phase frontend cutover.
 *
 * Success requires all of:
 * - expected served build ID from the liveness URL,
 * - homepage direct HTTP 2xx with a non-empty configured content marker,
 * - required static asset direct HTTP 2xx (redirect/401/404 fail),
 * - a writable Full Route Cache probe under `.next/server/app` owned by Node.
 *
 * `verify_skip_remote` is legal only in the testing environment; outside it the
 * marker must be non-empty and remote proof is mandatory.
 */
final class StartVerifier
{
    public function __construct(
        private readonly LivenessProbe $liveness = new LivenessProbe,
        private readonly FrontendStageValidator $stageValidator = new FrontendStageValidator,
    ) {}

    /**
     * @return array{build_id: string, homepage_ok: bool, asset_ok: bool, route_cache_ok: bool, served_build_verified: bool}
     *
     * @throws ControlPlaneException
     */
    public function verify(string $liveFrontendDir, string $expectedBuildId): array
    {
        if ($expectedBuildId === '') {
            throw new ControlPlaneException('Start verification requires an expected build ID.');
        }

        $diskBuild = $this->stageValidator->readBuildId($liveFrontendDir);
        if (! hash_equals($expectedBuildId, $diskBuild)) {
            throw new ControlPlaneException("Live tree BUILD_ID is {$diskBuild}; expected {$expectedBuildId}.");
        }

        $skipRemote = $this->allowSkipRemote();
        $livenessUrl = (string) config('updater.v2.liveness_url', '');

        if (! $skipRemote) {
            $marker = (string) config('updater.v2.verify_homepage_content_marker', '');
            if ($marker === '') {
                throw new ControlPlaneException('UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER must be configured (non-empty) outside the testing environment.');
            }
            if ($livenessUrl === '') {
                throw new ControlPlaneException('Start verification requires UPDATER_V2_LIVENESS_URL for served-runtime proof.');
            }

            $served = $this->liveness->probe($expectedBuildId);
            if (! $served['reachable'] || $served['build_id'] === null) {
                throw new ControlPlaneException('Start verification could not read a served build ID from the liveness URL.');
            }
            if (! hash_equals($expectedBuildId, (string) $served['build_id'])) {
                throw new ControlPlaneException('Served build ID does not match expected post-cutover build.');
            }
        }

        $homepageOk = $skipRemote ? true : $this->assertHomepage();
        $assetOk = $skipRemote ? true : $this->assertStaticAsset();
        $routeCacheOk = $this->assertRouteCacheWritable($liveFrontendDir);

        return [
            'build_id' => $expectedBuildId,
            'homepage_ok' => $homepageOk,
            'asset_ok' => $assetOk,
            'route_cache_ok' => $routeCacheOk,
            'served_build_verified' => ! $skipRemote,
        ];
    }

    private function allowSkipRemote(): bool
    {
        $configured = (bool) config('updater.v2.verify_skip_remote', false);
        if (! $configured) {
            return false;
        }
        if (! app()->environment('testing')) {
            throw new ControlPlaneException(
                "updater.v2.verify_skip_remote is only legal when app()->environment('testing'); production cannot bypass served-runtime proof.",
            );
        }

        return true;
    }

    private function assertHomepage(): bool
    {
        $base = rtrim((string) config('updater.smoke_base_url', config('app.url')), '/');
        if ($base === '') {
            throw new ControlPlaneException('Homepage verification requires updater.smoke_base_url.');
        }

        $path = (string) (config('updater.v2.verify_homepage_path') ?? '/');
        $url = $path === '/' ? $base.'/' : $base.'/'.ltrim($path, '/');
        $timeout = (int) config('updater.v2.liveness_timeout_seconds', 5);

        try {
            $response = Http::timeout($timeout)->withOptions(['allow_redirects' => false])->get($url);
        } catch (\Throwable $e) {
            throw new ControlPlaneException('Homepage verification failed: '.$e->getMessage(), 0, $e);
        }

        $status = $response->status();
        if ($status < 200 || $status >= 300) {
            throw new ControlPlaneException("Homepage verification HTTP {$status} for {$url} (require direct 2xx)");
        }

        $body = (string) $response->body();
        $marker = (string) config('updater.v2.verify_homepage_content_marker', '');
        if ($marker === '' || ! str_contains($body, $marker)) {
            throw new ControlPlaneException('Homepage verification content marker missing: '.$marker);
        }

        return true;
    }

    private function assertStaticAsset(): bool
    {
        $base = rtrim((string) config('updater.smoke_base_url', config('app.url')), '/');
        if ($base === '') {
            throw new ControlPlaneException('Static asset verification requires updater.smoke_base_url.');
        }

        $asset = (string) (config('updater.v2.verify_static_asset_path') ?? '/favicon.ico');
        $url = $base.'/'.ltrim($asset, '/');
        $timeout = (int) config('updater.v2.liveness_timeout_seconds', 5);

        try {
            $response = Http::timeout($timeout)->withOptions(['allow_redirects' => false])->get($url);
        } catch (\Throwable $e) {
            throw new ControlPlaneException('Static asset verification failed: '.$e->getMessage(), 0, $e);
        }

        $status = $response->status();
        if ($status < 200 || $status >= 300) {
            throw new ControlPlaneException("Static asset verification HTTP {$status} for {$url} (require direct 2xx)");
        }

        return true;
    }

    private function assertRouteCacheWritable(string $liveFrontendDir): bool
    {
        $relative = (string) config('updater.v2.frontend_route_cache_path', '.next/server/app');
        $path = rtrim($liveFrontendDir, '/').'/'.ltrim($relative, '/');

        if (! is_dir($path) && ! @mkdir($path, 0755, true) && ! is_dir($path)) {
            throw new ControlPlaneException('Full Route Cache path missing and not creatable: '.$relative);
        }

        $this->stageValidator->assertNodeOwnership($path);
        $this->stageValidator->assertNodeTraversalChain($path, rtrim($liveFrontendDir, '/'));

        $probe = $path.'/.updater-v2-write-probe-'.bin2hex(random_bytes(4));
        if (@file_put_contents($probe, 'ok') === false) {
            throw new ControlPlaneException('Full Route Cache path is not writable by Node identity: '.$relative);
        }
        @unlink($probe);

        return true;
    }
}

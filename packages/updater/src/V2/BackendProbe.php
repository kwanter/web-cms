<?php

declare(strict_types=1);

namespace WebCms\Updater\V2;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\Http;
use WebCms\Updater\Contracts\RequestSigner;

final class BackendProbe
{
    public function __construct(private readonly RequestSigner $signer) {}

    /**
     * @return array{legacy_read: bool, build_v1_read: bool, skipped: bool}
     */
    public function probe(): array
    {
        if ((bool) config('updater.v2.backend_probe_skip_remote', false)) {
            if (! app()->environment('testing')) {
                throw new ControlPlaneException('Backend probe bypass is allowed only in testing.');
            }

            return ['legacy_read' => true, 'build_v1_read' => true, 'skipped' => true];
        }

        $url = trim((string) config('updater.v2.backend_probe_url', ''));
        if ($url === '') {
            throw new ControlPlaneException('UPDATER_V2_BACKEND_PROBE_URL is required for combined cutover.');
        }

        $runtimeSecret = (string) config('app.api_shared_secret', '');
        $buildSecret = (string) config('app.api_build_shared_secret', '');
        if ($runtimeSecret === '' || $buildSecret === '') {
            throw new ControlPlaneException('Backend probes require runtime and build-v1 API secrets.');
        }

        $timestamp = Date::now()->getTimestamp();
        $path = $this->path($url);
        $rawQuery = $this->rawQuery($url);

        $legacy = $this->request()->withHeaders(
            $this->signer->headers(RequestSigner::SCHEME_LEGACY, 'GET', $path, $rawQuery, '', $timestamp, $runtimeSecret),
        )->get($url);
        if (! $legacy->successful()) {
            throw new ControlPlaneException('Legacy signed backend read probe failed.');
        }

        $build = $this->request()->withHeaders(
            $this->signer->headers($this->signer->keyId(), 'GET', $path, $rawQuery, '', $timestamp, $buildSecret),
        )->get($url);
        if (! $build->successful()) {
            throw new ControlPlaneException('build-v1 signed backend read probe failed.');
        }

        return ['legacy_read' => true, 'build_v1_read' => true, 'skipped' => false];
    }

    private function request(): PendingRequest
    {
        return Http::acceptJson()->timeout(
            (int) config('updater.v2.backend_probe_timeout_seconds', 5),
        );
    }

    private function rawQuery(string $url): string
    {
        $parts = parse_url($url);

        return is_array($parts) ? (string) ($parts['query'] ?? '') : '';
    }

    private function path(string $url): string
    {
        $path = parse_url($url, PHP_URL_PATH);

        return '/'.ltrim(is_string($path) ? $path : '', '/');
    }
}

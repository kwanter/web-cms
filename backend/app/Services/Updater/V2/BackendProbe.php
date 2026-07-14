<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use App\Http\Middleware\ValidateApiSignature;
use App\Support\ApiSignature\CanonicalQuery;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\Http;

final class BackendProbe
{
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
        $legacy = $this->request()->withHeaders(
            $this->legacyHeaders($url, $timestamp, $runtimeSecret),
        )->get($url);
        if (! $legacy->successful()) {
            throw new ControlPlaneException('Legacy signed backend read probe failed.');
        }

        $build = $this->request()->withHeaders(
            $this->buildHeaders($url, $timestamp, $buildSecret),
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

    /** @return array<string, string> */
    private function legacyHeaders(string $url, int $timestamp, string $secret): array
    {
        $path = $this->path($url);
        $signature = hash_hmac('sha256', implode('.', [
            (string) $timestamp,
            'GET',
            $path,
            hash('sha256', ''),
        ]), $secret);

        return [
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
        ];
    }

    /** @return array<string, string> */
    private function buildHeaders(string $url, int $timestamp, string $secret): array
    {
        $parts = parse_url($url);
        $query = CanonicalQuery::canonicalize(is_array($parts) ? (string) ($parts['query'] ?? '') : '');
        $signature = hash_hmac('sha256', implode('.', [
            (string) $timestamp,
            ValidateApiSignature::KEY_ID_BUILD_V1,
            'GET',
            $this->path($url),
            $query,
            hash('sha256', ''),
        ]), $secret);

        return [
            'X-API-Key-Id' => ValidateApiSignature::KEY_ID_BUILD_V1,
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
        ];
    }

    private function path(string $url): string
    {
        $path = parse_url($url, PHP_URL_PATH);

        return '/'.ltrim(is_string($path) ? $path : '', '/');
    }
}
